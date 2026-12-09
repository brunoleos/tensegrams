// Regiões na DSL (docs/ESPECIFICACAO.md, seção 6): bloco `regions:` no topo
// (nome → região) e, no nó, `region:` (nome, lista de nomes ou região anônima
// inline) e `order:` (posição numa região ordenável).
//
//   regions:
//     nivel1:   { shape: line, y: 0, k: rigid, order: x, draw: true }
//     proibida: { shape: rect, x: 0, y: 200, w: 300, h: 100, effect: repel, targets: all }
//     orbita:   { shape: ring, x: 0, y: 0, r: [200, 260], anchor: hub }
//   ceo:  { region: nivel1, order: 1 }
//   fixo: { region: { shape: point, x: 0, y: 0, k: rigid } }
//
// Coordenadas são do CENTRO do nó, no mundo (ou relativas à âncora).

import { DEFAULT_REACH, DEFAULT_K } from '../layout/regions.js';
import { didYouMean } from './diagnostics.js';

export const REGION_KEYS = new Set([
  'shape', 'x', 'y', 'r', 'w', 'h', 'from', 'to', 'band',
  'effect', 'k', 'reach', 'anchor', 'targets', 'order', 'draw', 'label',
]);
const SHAPES = ['point', 'line', 'segment', 'circle', 'ring', 'rect', 'frame'];

const num = (v) => (v === null || v === undefined || v === '' || typeof v === 'boolean' ? NaN : Number(v));
const pair = (v) => (Array.isArray(v) && v.length === 2 ? [num(v[0]), num(v[1])] : null);

// Região normalizada:
// { name, line, label, zone, effect, k (número | 'rigid'), reach,
//   anchor (null | { node } | { layer }), targets (null | 'all' | { layers }),
//   order (null | 'x' | 'y'), draw }
export function parseRegion(name, attrs, line, ir) {
  const warn = (msg) => ir.warnings.push({ line, msg: `região "${name}": ${msg}` });
  if (!attrs || typeof attrs !== 'object' || Array.isArray(attrs)) {
    warn('deve ser um mapa (shape, …)');
    return null;
  }
  for (const k of Object.keys(attrs)) {
    if (!REGION_KEYS.has(k)) warn(`chave desconhecida "${k}"${didYouMean(k, [...REGION_KEYS])}`);
  }
  const zone = parseZone(attrs, warn);
  if (!zone) return null;

  const effect = attrs.effect == null ? 'attract' : String(attrs.effect);
  if (effect !== 'attract' && effect !== 'repel') {
    warn(`effect "${attrs.effect}" inválido (attract | repel)`);
    return null;
  }
  let k = DEFAULT_K;
  if (attrs.k === 'rigid') k = 'rigid';
  else if (attrs.k != null) {
    k = num(attrs.k);
    if (!Number.isFinite(k) || k < 0) { warn(`k "${attrs.k}" inválido (número ≥ 0 ou rigid)`); k = DEFAULT_K; }
  }
  let reach = DEFAULT_REACH;
  if (attrs.reach != null) {
    reach = num(attrs.reach);
    if (!Number.isFinite(reach) || reach < 0) { warn(`reach "${attrs.reach}" inválido (px ≥ 0)`); reach = DEFAULT_REACH; }
  }

  let anchor = null;
  if (typeof attrs.anchor === 'string') anchor = { node: attrs.anchor };
  else if (attrs.anchor && typeof attrs.anchor === 'object' && typeof attrs.anchor.layer === 'string') anchor = { layer: attrs.anchor.layer };
  else if (attrs.anchor != null) warn('anchor deve ser um id de nó ou { layer: camada }');

  let targets = null;
  if (attrs.targets === 'all') targets = 'all';
  else if (Array.isArray(attrs.targets)) targets = { layers: attrs.targets.map(String) };
  else if (typeof attrs.targets === 'string') targets = { layers: [attrs.targets] };
  else if (attrs.targets != null) warn('targets deve ser all ou uma lista de camadas de visão');

  let order = null;
  if (attrs.order != null) {
    order = String(attrs.order);
    if (order !== 'x' && order !== 'y') { warn(`order "${attrs.order}" inválido (x | y)`); order = null; }
  }

  return {
    name, line, label: attrs.label == null ? null : String(attrs.label),
    zone, effect, k, reach, anchor, targets, order, draw: attrs.draw === true,
  };
}

function parseZone(a, warn) {
  const type = a.shape == null ? null : String(a.shape);
  if (!SHAPES.includes(type)) {
    warn(`shape "${a.shape}" inválido (${SHAPES.join(' | ')})`);
    return null;
  }
  const x = num(a.x), y = num(a.y);
  const need = (ok, what) => { if (!ok) warn(`${type} precisa de ${what}`); return ok; };
  switch (type) {
    case 'point':
      return need(Number.isFinite(x) && Number.isFinite(y), 'x e y') ? { type, x, y } : null;
    case 'line':
    case 'segment': {
      const f = pair(a.from), t = pair(a.to);
      if (f && t && f.every(Number.isFinite) && t.every(Number.isFinite)) {
        return { type, ax: f[0], ay: f[1], bx: t[0], by: t[1] };
      }
      if (type === 'line' && Number.isFinite(y) && !Number.isFinite(x)) return { type, ax: 0, ay: y, bx: 1, by: y };
      if (type === 'line' && Number.isFinite(x) && !Number.isFinite(y)) return { type, ax: x, ay: 0, bx: x, by: 1 };
      need(false, type === 'line' ? 'y (horizontal), x (vertical) ou from/to' : 'from e to');
      return null;
    }
    case 'circle': {
      const r = num(a.r);
      return need(Number.isFinite(x) && Number.isFinite(y) && r >= 0, 'x, y e r') ? { type, x, y, r } : null;
    }
    case 'ring': {
      const r = pair(a.r);
      const ok = Number.isFinite(x) && Number.isFinite(y) && r && r[0] >= 0 && r[1] >= r[0];
      return need(ok, 'x, y e r: [interno, externo]') ? { type, x, y, r0: r[0], r1: r[1] } : null;
    }
    case 'rect':
    case 'frame': {
      const w = num(a.w), h = num(a.h);
      const ok = [x, y, w, h].every(Number.isFinite) && w >= 0 && h >= 0;
      if (!need(ok, 'x, y, w e h (canto de cima à esquerda)')) return null;
      if (type === 'rect') return { type, x, y, w, h };
      const band = num(a.band);
      return need(band > 0, 'band (largura da faixa, px)') ? { type, x, y, w, h, band } : null;
    }
  }
  return null;
}

// `region:` do nó: nome, lista de nomes, região anônima (mapa) ou lista
// mista. Regiões anônimas entram em ir.regions como `<id>#<i>`.
export function parseNodeRegions(v, line, ir, node) {
  const out = [];
  const items = Array.isArray(v) ? v : [v];
  items.forEach((it, i) => {
    if (typeof it === 'string') out.push(it);
    else if (it && typeof it === 'object') {
      const name = `${node.id}#${i}`;
      const r = parseRegion(name, it, line, ir);
      if (r) { ir.regions.set(name, r); out.push(name); }
    } else ir.warnings.push({ line, msg: `region em "${node.id}": item inválido (nome ou mapa)` });
  });
  return out;
}

// Depois de todos os nós e regiões: confere nomes, e deriva o `pinned` (canto
// de cima à esquerda) dos nós numa região rígida de ATRAIR em forma de ponto,
// sem âncora — o antigo `pin`. Vale a última declarada (R7), com aviso.
export function resolveNodeRegions(ir) {
  const ids = new Set(ir.nodes.map((n) => n.id));
  for (const r of ir.regions.values()) {
    if (r.anchor && r.anchor.node && !ids.has(r.anchor.node)) {
      ir.warnings.push({ line: r.line, msg: `região "${r.name}": anchor "${r.anchor.node}" não é um nó${didYouMean(r.anchor.node, [...ids])}` });
      r.anchor = null;
    }
  }
  for (const n of ir.nodes) {
    // Container com filhos: a força age no grupo; regra rígida e ordem ainda não.
    if (n.hasChildren) {
      for (const name of n.regions) {
        const r = ir.regions.get(name);
        if (r && r.k === 'rigid') ir.warnings.push({ line: n._line || 0, msg: `"${n.id}" é container: região rígida "${name}" ainda não vale para containers (use k numérico)` });
      }
      if (n.order != null) ir.warnings.push({ line: n._line || 0, msg: `"${n.id}" é container: order ainda não vale para containers` });
    }
    n.regions = n.regions.filter((name) => {
      if (ir.regions.has(name)) return true;
      ir.warnings.push({ line: n._line || 0, msg: `region desconhecida em "${n.id}": ${name}${didYouMean(name, [...ir.regions.keys()])}` });
      return false;
    });
    const pins = n.regions.map((name) => ir.regions.get(name))
      .filter((r) => r.k === 'rigid' && r.effect === 'attract' && r.zone.type === 'point' && !r.anchor);
    if (pins.length > 1) {
      ir.warnings.push({ line: n._line || 0, msg: `"${n.id}" está em ${pins.length} pontos rígidos; vale o último (${pins[pins.length - 1].name})` });
    }
    const p = pins[pins.length - 1];
    if (p) n.pinned = { x: p.zone.x - n.width / 2, y: p.zone.y - n.height / 2 };
  }
}

// Atributos que viraram região (corte seco, 2026-12-09): aviso com a migração.
export const MIGRATED_NODE_ATTRS = {
  pin: 'pin saiu: use region: { shape: point, x, y, k: rigid } (x, y do CENTRO do nó)',
  constraint: 'constraint saiu: use uma região rígida, ex. region: { shape: line, y: 300, k: rigid } (axis-y), { shape: rect, x, y, w, h, k: rigid }, { shape: circle, x, y, r, k: rigid }',
  attractTo: 'attractTo saiu: use region: { shape: point, x: 0, y: 0, anchor: { layer: camada } } (atrai ao centro da camada)',
  repelFrom: 'repelFrom saiu: use region: { shape: circle, x: 0, y: 0, r: 0, effect: repel, reach: 200, anchor: { layer: camada } }',
};
