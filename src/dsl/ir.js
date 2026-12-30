// Parsed YAML doc → GraphIR.
//
// The new schema declares:
//   - `options:` global config (title)
//   - `connections:` list of [a, b] / [a, b, N] pairs (declares the
//     existence of edges AND, implicitly, of the nodes they mention)
//   - `<id>:` blocks add config to a node (label, parent, layers, …)
//   - `? [a, b]:` (or `? [a, b, N]:`) blocks add config to an edge
//
// Edges are UNDIRECTED. `source`/`target` in the IR are positional —
// they only determine which endpoint is `start:` and which is `end:`.
//
// Downstream code (layout, router, renderer) consumes the same IR
// shape as before; only the front-end (YAML parser + this builder)
// changed.

import { canonicalEdgeKey } from './parser.js';
import {
  OPTION_KEYS,
  NODE_ATTRS,
  EDGE_ATTRS,
  ON_HIDDEN_VALUES,
} from './attr-set.js';
import { didYouMean } from './diagnostics.js';
import { readEndBlock } from './endpoint-params.js';
import { MODES } from './config-schema.js';
import { snapFor } from '../shapes/snap-points.js';
import { parseRegion, parseNodeRegions, resolveNodeRegions } from './regions-ir.js';
import { resolveMeasures } from './measures.js';
import { CONTAINER_PADDING } from './text-metrics.js';
import { SHAPES, SIDES_RANGE } from '../shapes/outline.js';

const DEFAULT_NODE_SIZE = { width: 140, height: 48 };
const DEFAULT_CONTAINER_PADDING = CONTAINER_PADDING;

export function buildIR(parsed) {
  const ir = {
    nodes: [],
    edges: [],
    layers: [],
    meta: {
      title: '',
      direction: 'LR',
    },
    errors: [...(parsed.errors || [])],
    warnings: [...(parsed.warnings || [])],
    regions: new Map(),         // nome → região normalizada (dsl/regions-ir.js)
  };

  // --- medidas (P8): vars, expressões e tamanho dos nós. Troca, em `parsed`,
  // cada expressão pelo número; daqui para baixo só há números. ---
  const measures = resolveMeasures(parsed, ir);
  ir.vars = measures.vars;

  // --- regions (antes dos nós: o nó pode citar regiões por nome) ---
  for (const [name, def] of parsed.regions || []) {
    const r = parseRegion(name, def.attrs, def.line, ir);
    if (r) ir.regions.set(name, r);
  }

  // --- options ---
  for (const [k, v] of Object.entries(parsed.options || {})) {
    if (!OPTION_KEYS.has(k)) {
      ir.warnings.push({ line: 0, msg: `options.${k} desconhecido${didYouMean(k, [...OPTION_KEYS])}` });
      continue;
    }
    if (k === 'title') ir.meta.title = String(v ?? '');
  }

  // --- node materialization ---
  //
  // 1. Walk explicit definitions in declaration order.
  // 2. For each connection, auto-declare endpoints we haven't seen yet
  //    (their attrs default to empty).
  const nodeIndex = new Map(); // id → node object (in declaration order)

  function ensureNode(id, lineHint, explicitContainer = false) {
    let n = nodeIndex.get(id);
    if (n) {
      if (explicitContainer) n._isContainerSyntax = true;
      return n;
    }
    n = makeNode(id, id, lineHint, ir);
    if (explicitContainer) n._isContainerSyntax = true;
    nodeIndex.set(id, n);
    ir.nodes.push(n);
    return n;
  }

  for (const [id, def] of parsed.nodes) {
    ensureNode(id, def.line);
    applyNodeAttrs(nodeIndex.get(id), def.attrs, def.line, ir);
  }

  // --- edge materialization ---
  //
  // Each entry in `connections` becomes an edge. Decoration blocks
  // attach attrs to the edge with the matching canonical key. Edges
  // without a discriminator that appear more than once in `connections`
  // are a hard error (paralelas precisam de discriminador).
  const edgeByCanonical = new Map();
  const seenWithoutKey = new Set(); // canonical (no discriminator) → seen

  for (const c of parsed.connections) {
    ensureNode(c.a, c.line);
    ensureNode(c.b, c.line);

    const canonical = canonicalEdgeKey(c.a, c.b, c.key);

    if (edgeByCanonical.has(canonical)) {
      ir.errors.push({
        line: c.line,
        msg: c.key == null
          ? `aresta duplicada [${c.a}, ${c.b}] — paralelas precisam de discriminador [${c.a}, ${c.b}, N]`
          : `aresta duplicada [${c.a}, ${c.b}, ${c.key}]`,
      });
      continue;
    }

    // Reject mixing [a, b] (no key) with [a, b, N] (with key) — they're
    // incompatible declarations of "is there one or many".
    const base = canonicalEdgeKey(c.a, c.b);
    if (c.key == null) {
      // a base edge.  Conflicts if a discriminated one already exists.
      const existingDiscriminated = [...edgeByCanonical.keys()]
        .some(k => k.startsWith(base + '|') && k !== base);
      if (existingDiscriminated) {
        ir.errors.push({
          line: c.line,
          msg: `[${c.a}, ${c.b}] sem discriminador conflita com paralelas já declaradas`,
        });
        continue;
      }
      seenWithoutKey.add(base);
    } else {
      // a discriminated edge.  Conflicts if a base one already exists.
      if (seenWithoutKey.has(base)) {
        ir.errors.push({
          line: c.line,
          msg: `[${c.a}, ${c.b}, ${c.key}] conflita com [${c.a}, ${c.b}] já declarada — escolha uma forma`,
        });
        continue;
      }
    }

    const edge = makeEdge(c.a, c.b, c.key, canonical, c.line);
    edgeByCanonical.set(canonical, edge);
    ir.edges.push(edge);
  }

  // Apply decorations. Orphans (no matching connection) → warning.
  for (const [canonical, deco] of parsed.edges) {
    const edge = edgeByCanonical.get(canonical);
    if (!edge) {
      const label = deco.key != null
        ? `[${deco.pair[0]}, ${deco.pair[1]}, ${deco.key}]`
        : `[${deco.pair[0]}, ${deco.pair[1]}]`;
      ir.warnings.push({
        line: deco.line,
        msg: `decoração ${label} sem aresta correspondente em "connections" — ignorada`,
      });
      continue;
    }
    applyEdgeAttrs(edge, deco.attrs, deco.line, ir);
  }

  // --- parent resolution + container intent ---
  // Tamanho de cada nó (dsl/measures.js): declarado, por expressão ou
  // automático pelo texto.
  for (const n of ir.nodes) {
    const sz = measures.sizes.get(n.id);
    if (sz) { n.width = sz.width; n.height = sz.height; if (sz.fromContent) n.fromContent = sz.fromContent; }
  }

  resolveParents(ir.nodes, ir);
  finalizeContainerFlags(ir.nodes, ir);
  checkSnaps(ir);

  // --- layer set ---
  const layerSet = new Set();
  for (const n of ir.nodes) for (const l of n.layers) layerSet.add(l);
  for (const e of ir.edges) for (const l of e.layers) layerSet.add(l);
  ir.layers = Array.from(layerSet);

  // Regiões: âncoras e nomes conferidos.
  resolveNodeRegions(ir);
  for (const n of ir.nodes) delete n._line;

  return ir;
}

// ---------- node helpers ----------

function makeNode(id, label, line, ir) {
  return {
    id,
    label,
    parent: null,
    _line: line,
    _isContainerSyntax: false,
    _parentRaw: null,           // raw parent string from attrs; resolved later
    layers: [],
    overlap: new Set(),         // camadas de sobreposição (spec sobreposicao)
    weight: null,               // peso na separação, 0..1; null = padrão da config (spec sobreposicao)
    width: DEFAULT_NODE_SIZE.width,
    height: DEFAULT_NODE_SIZE.height,
    regions: [],                // nomes em ir.regions
    order: null,                // posição numa região ordenável
    padding: undefined,
  };
}

function applyNodeAttrs(node, attrs, line, ir) {
  for (const [k, v] of Object.entries(attrs)) {
    if (!NODE_ATTRS.has(k)) {
      ir.warnings.push({
        line,
        msg: `atributo desconhecido em "${node.id}": ${k}${didYouMean(k, [...NODE_ATTRS])}`,
      });
      continue;
    }
    switch (k) {
      case 'label':       node.label = readText(v, line, ir, `label em "${node.id}"`) ?? node.id; break;
      case 'detail':      node.detail = readText(v, line, ir, `detail em "${node.id}"`); break;
      case 'parent':      node._parentRaw = v == null ? null : String(v); break;
      case 'viewLayers':  node.layers = parseLayerList(v, line, ir, node.id); break;
      case 'overlap':     node.overlap = new Set(parseLayerList(v, line, ir, node.id, 'overlap')); break;
      case 'weight':      node.weight = parseWeight(v, line, ir, node.id); break;
      case 'size':        break; // resolvido em dsl/measures.js (número, expressão ou auto)
      case 'padding':     if (v != null && typeof v !== 'boolean' && Number(v) >= 0) node.padding = Number(v);
                          else ir.warnings.push({ line, msg: `padding em "${node.id}" deve ser um número ≥ 0` });
                          break;
      case 'border':      if (v != null && typeof v !== 'boolean' && Number(v) >= 0) node.border = Number(v);
                          else ir.warnings.push({ line, msg: `border em "${node.id}" deve ser um número ≥ 0` });
                          break;
      case 'region':      node.regions.push(...parseNodeRegions(v, line, ir, node)); break;
      case 'order':       { const o = Number(v);
                            if (v == null || typeof v === 'boolean' || !Number.isFinite(o)) {
                              ir.warnings.push({ line, msg: `order em "${node.id}" deve ser um número` });
                            } else node.order = o;
                          } break;
      case 'endpoints':   node.endpoints = readEndBlock(v, (msg) => ir.warnings.push({ line, msg: `endpoints em "${node.id}": ${msg}` }), { sides: true }); break;
      // Forma desenhada (spec nos; src/shapes/outline.js).
      case 'shape':       if (v != null && SHAPES.includes(String(v))) node.shape = String(v);
                          else ir.warnings.push({ line, msg: `shape em "${node.id}" deve ser ${SHAPES.join(' | ')}` });
                          break;
      case 'sides':       { const n = Number(v);
                            if (v == null || typeof v === 'boolean' || !Number.isInteger(n) || n < SIDES_RANGE[0] || n > SIDES_RANGE[1]) {
                              ir.warnings.push({ line, msg: `sides em "${node.id}" deve ser um inteiro de ${SIDES_RANGE[0]} a ${SIDES_RANGE[1]}` });
                            } else node.sides = n;
                          } break;
    }
  }
}

function resolveParents(nodes, ir) {
  const byId = new Map(nodes.map(n => [n.id, n]));
  for (const n of nodes) {
    if (n._parentRaw == null) { delete n._parentRaw; continue; }
    const target = byId.get(n._parentRaw);
    if (!target) {
      ir.warnings.push({ line: n._line || 0, msg: `parent desconhecido em "${n.id}": ${n._parentRaw}` });
      delete n._parentRaw;
      continue;
    }
    // Cycle check: walk up from target; if we hit `n`, it's a cycle.
    let cur = target;
    let cycle = false;
    const visited = new Set([n.id]);
    while (cur) {
      if (visited.has(cur.id)) { cycle = true; break; }
      visited.add(cur.id);
      cur = cur._parentRaw ? byId.get(cur._parentRaw) : null;
    }
    if (cycle) {
      ir.warnings.push({ line: n._line || 0, msg: `ciclo em parent envolvendo "${n.id}" — ignorado` });
      n.parent = null;
    } else {
      n.parent = target.id;
      target._hasChildIntent = true; // node referenced as parent → container
    }
    delete n._parentRaw;
  }
}

function finalizeContainerFlags(nodes, ir) {
  for (const n of nodes) {
    n.hasChildren = n._isContainerSyntax === true || n._hasChildIntent === true;
    // Container é sempre retângulo: a forma vale para nó sem filhos.
    if (n.hasChildren && n.shape && n.shape !== 'rect') {
      ir.warnings.push({ line: n._line || 0, msg: `shape em "${n.id}": container é sempre retângulo; a forma vale para nó sem filhos` });
      n.shape = null;
    }
    delete n._isContainerSyntax;
    delete n._hasChildIntent;
    if (n.hasChildren && n.padding == null) n.padding = DEFAULT_CONTAINER_PADDING;
  }
}

// Um tipo de contato que a forma do nó não tem: vale o padrão dela, com aviso
// quando foi escrito para aquele nó ou aquela ponta (na config, não).
function checkSnaps(ir) {
  const byId = new Map(ir.nodes.map((n) => [n.id, n]));
  const check = (snap, node, where, line) => {
    const shape = (!node.hasChildren && node.shape) || 'rect';
    if (snap !== undefined && snapFor(shape, snap).missing) ir.warnings.push({ line, msg: `snap em ${where}: ${shape} não tem ${[].concat(snap).join(' nem ')}; vale o padrão da forma` });
  };
  for (const n of ir.nodes) for (const box of [n.endpoints, n.endpoints?.start, n.endpoints?.end]) if (box) check(box.snap, n, `"${n.id}"`, n._line);
  for (const e of ir.edges) {
    check(e.ends.start.snap, byId.get(e.source), `start de ${edgeName(e)}`, e._line);
    check(e.ends.end.snap, byId.get(e.target), `end de ${edgeName(e)}`, e._line);
  }
}

// ---------- edge helpers ----------

function makeEdge(a, b, key, canonical, line) {
  // Edge id is derived from the canonical pair + discriminator. Stable
  // across renders even when the user shuffles connections order.
  const id = key == null ? `e:${canonical}` : `e:${canonical}`;
  return {
    id,
    canonical,
    source: a,                  // POSITIONAL — a ponta `start:` fica aqui
    target: b,                  // POSITIONAL — a ponta `end:` fica aqui
    parallelKey: key == null ? null : String(key),
    label: '',
    layers: [],
    overlap: new Set(),         // nós sobre os quais a aresta pode passar (spec desvio-de-nos)
    onHidden: 'omit',
    ends: { start: {}, end: {} }, // o que esta aresta diz de cada ponta (dsl/endpoint-params.js)
    _line: line,
  };
}

function applyEdgeAttrs(edge, attrs, line, ir) {
  for (const [k, v] of Object.entries(attrs)) {
    if (!EDGE_ATTRS.has(k)) {
      ir.warnings.push({
        line,
        msg: `atributo desconhecido em aresta [${edge.source}, ${edge.target}]: ${k}${didYouMean(k, [...EDGE_ATTRS])}`,
      });
      continue;
    }
    switch (k) {
      case 'label':       edge.label = readText(v, line, ir, `label em ${edgeName(edge)}`) ?? ''; break;
      case 'viewLayers':  edge.layers = parseLayerList(v, line, ir, edgeName(edge)); break;
      case 'overlap':     edge.overlap = new Set(parseLayerList(v, line, ir, edgeName(edge), 'overlap')); break;
      case 'onHidden':    if (ON_HIDDEN_VALUES.has(v)) edge.onHidden = v;
                          else ir.warnings.push({ line, msg: `onHidden em ${edgeName(edge)}: "${v}" não existe (${[...ON_HIDDEN_VALUES].join(' | ')})${didYouMean(v, [...ON_HIDDEN_VALUES])}; vale omit` });
                          break;
      case 'start':
      case 'end':         edge.ends[k] = readEndBlock(v, (msg) => ir.warnings.push({ line, msg: `${k} em ${edgeName(edge)}: ${msg}` })); break;
      case 'mode':        if (MODES.includes(v)) edge.mode = v;
                          else ir.warnings.push({ line, msg: `mode em ${edgeName(edge)}: "${v}" não existe (${MODES.join(' | ')})${didYouMean(v, MODES)}; vale o da config` });
                          break;
      case 'radius':      if (Number.isFinite(v) && v >= 0) edge.radius = v;
                          else ir.warnings.push({ line, msg: `radius em ${edgeName(edge)} deve ser um comprimento, zero ou positivo` });
                          break;
      case 'thickness':   if (v != null && typeof v !== 'boolean' && Number(v) > 0) edge.thickness = Number(v);
                          else ir.warnings.push({ line, msg: `thickness em ${edgeName(edge)} deve ser um número > 0` });
                          break;
    }
  }
}

function edgeName(edge) {
  return edge.parallelKey != null
    ? `[${edge.source}, ${edge.target}, ${edge.parallelKey}]`
    : `[${edge.source}, ${edge.target}]`;
}

// ---------- value parsers ----------

// Um texto; número e lógico valem como se leem. Lista ou mapa avisa e não vale.
function readText(v, line, ir, where) {
  if (v == null) return undefined;
  if (typeof v !== 'object') return String(v);
  ir.warnings.push({ line, msg: `${where} deve ser um texto` });
  return undefined;
}

function applyPair(v, set) {
  if (Array.isArray(v) && v.length === 2) {
    set([Number(v[0]), Number(v[1])]);
    return;
  }
  // Tolerate the YAML object form { x: …, y: … } / { w: …, h: … }
  if (v && typeof v === 'object') {
    const keys = Object.keys(v);
    if (keys.length === 2) {
      const a = Number(v[keys[0]]), b = Number(v[keys[1]]);
      set([a, b]);
    }
  }
}

function parseLayerList(v, line, ir, owner, attrName = 'viewLayers') {
  if (v == null) return [];
  if (Array.isArray(v)) {
    const bad = v.filter((s) => typeof s !== 'string' || !s);
    if (bad.length) ir.warnings.push({ line, msg: `${attrName} em ${owner}: ${bad.map((s) => JSON.stringify(s)).join(', ')} não é nome de camada; ignorado` });
    return v.filter((s) => typeof s === 'string' && s);
  }
  if (typeof v === 'string') return v.split(',').map(s => s.trim()).filter(Boolean);
  ir.warnings.push({ line, msg: `${attrName} em ${owner} deve ser uma lista de camadas` });
  return [];
}

// Peso de nó (spec sobreposicao): número em [0, 1]; fora disso é grampeado, com aviso.
function parseWeight(v, line, ir, owner) {
  const num = Number(v);
  if (v == null || typeof v === 'boolean' || !Number.isFinite(num)) {
    ir.warnings.push({ line, msg: `weight em ${owner}: "${v}" não é número; usado o padrão` });
    return null;
  }
  const w = Math.min(1, Math.max(0, num));
  if (w !== num) ir.warnings.push({ line, msg: `weight em ${owner}: ${num} fora de [0, 1]; usado ${w}` });
  return w;
}
