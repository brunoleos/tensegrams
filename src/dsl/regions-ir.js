// Regiões na DSL (docs/ESPECIFICACAO.md, seção 6): bloco `regions:` no topo
// (nome → região) e, no nó, `region:` (nome, lista de nomes ou região anônima
// inline) e `order:` (posição numa região ordenável).
//
//   regions:
//     nivel1:   { shape: line, y: 0, anchor: members, k: rigid, order: x, draw: true }
//     nivel2:   { shape: line, y: 150, anchor: { region: nivel1 }, k: rigid }
//     proibida: { shape: rect, y: -300, w: 300, h: 100, anchor: ceo, effect: repel, targets: all }
//     orbita:   { shape: ring, r: [200, 260], anchor: hub }
//   ceo:  { region: nivel1, order: 1 }
//   lado: { region: { shape: point, x: 200, anchor: ceo, k: rigid } }
//
// NÃO HÁ COORDENADA ABSOLUTA (ESPECIFICACAO P7): toda região tem âncora e
// `x`, `y`, `from`, `to` são deslocamentos a partir dela (padrão 0), medidos
// até o CENTRO do nó. Âncoras: um nó ou container (id, ou { node: id }),
// { layer: camada } (centro dos nós da camada de visão), { region: nome }
// (o ponto de referência de outra região), `members` (centro dos próprios
// membros: a região flutua com eles). Não há âncora na cena nem no mundo:
// `anchor: scene` saiu (corte seco), porque o centro da cena não é um
// elemento e deslocamentos a partir dele são coordenadas disfarçadas.
// Sem `anchor`, a região avisa e flutua com os membros.

import { DEFAULT_REACH, DEFAULT_K } from '../layout/regions.js';
import { didYouMean } from './diagnostics.js';

export const REGION_KEYS = new Set([
  'shape', 'x', 'y', 'r', 'w', 'h', 'from', 'to', 'band', 'points',
  'effect', 'k', 'reach', 'anchor', 'targets', 'order', 'draw', 'label',
]);
const SHAPES = ['point', 'line', 'segment', 'circle', 'ring', 'rect', 'frame', 'polygon'];

const num = (v) => (v === null || v === undefined || v === '' || typeof v === 'boolean' ? NaN : Number(v));
const pair = (v) => (Array.isArray(v) && v.length === 2 ? [num(v[0]), num(v[1])] : null);

// Região normalizada:
// { name, line, label, zone, effect, k (número | 'rigid'), reach,
//   anchor ({ node } | { layer } | { region } | { members: true }),
//   targets (null | 'all' | { layers }),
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
    if (!Number.isFinite(reach) || reach < 0) { warn(`reach "${attrs.reach}" inválido (número ≥ 0, em unidades)`); reach = DEFAULT_REACH; }
  }

  let anchor = null;
  const A = attrs.anchor;
  if (A === 'members') anchor = { members: true };
  else if (A === 'scene') {
    warn('anchor: scene saiu: toda posição é relativa a outro elemento (P7), e o centro da cena não é um elemento; ancore num nó ou container, em { layer: camada }, em { region: nome } ou nos membros (members). A região é ignorada. Um nó chamado scene: { node: scene }');
    return null;
  }
  else if (typeof A === 'string' || typeof A === 'number') anchor = { node: String(A) };
  else if (A && typeof A === 'object' && typeof A.layer === 'string') anchor = { layer: A.layer };
  else if (A && typeof A === 'object' && typeof A.region === 'string') anchor = { region: A.region };
  else if (A && typeof A === 'object' && A.node != null) anchor = { node: String(A.node) };
  else if (A != null) warn('anchor deve ser um id de nó, members, { layer: camada } ou { region: nome }');
  if (!anchor) {
    if (A == null) warn('sem anchor: não há posição absoluta; a região flutua com os membros (declare anchor: members, um nó, { layer } ou { region })');
    anchor = { members: true };
  }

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

  // Região de atrair apoiada nos próprios membros, fora do centro deles: os
  // membros correm atrás de um alvo que foge junto. Avisa.
  if (anchor.members && effect === 'attract') {
    const [rx, ry] = zoneRef(zone);
    if (rx !== 0 || ry !== 0) warn('anchor: members com deslocamento: a região se afasta dos próprios membros a cada passo; use deslocamento 0 ou outra âncora');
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
  // Deslocamentos a partir da âncora; ausentes valem 0.
  const off = (v, key) => {
    if (v == null) return 0;
    const n = num(v);
    if (!Number.isFinite(n)) { warn(`${key} "${v}" inválido (número)`); return 0; }
    return n;
  };
  const need = (ok, what) => { if (!ok) warn(`${type} precisa de ${what}`); return ok; };
  if (type === 'line' || type === 'segment') return parseLine(type, a, need);
  if (type === 'polygon') return parsePolygon(a, need);
  const x = off(a.x, 'x'), y = off(a.y, 'y');
  switch (type) {
    case 'point':
      return { type, x, y };
    case 'circle': {
      const r = num(a.r);
      return need(r >= 0, 'r') ? { type, x, y, r } : null;
    }
    case 'ring': {
      const r = pair(a.r);
      const ok = r && r[0] >= 0 && r[1] >= r[0];
      return need(ok, 'r: [interno, externo]') ? { type, x, y, r0: r[0], r1: r[1] } : null;
    }
    case 'rect':
    case 'frame': {
      // x, y: deslocamento do CENTRO do retângulo a partir da âncora. Por
      // dentro a zona guarda o canto de cima à esquerda.
      const w = num(a.w), h = num(a.h);
      const ok = Number.isFinite(w) && Number.isFinite(h) && w >= 0 && h >= 0;
      if (!need(ok, 'w e h')) return null;
      const z = { type, x: x - w / 2, y: y - h / 2, w, h };
      if (type === 'rect') return z;
      const band = num(a.band);
      return need(band > 0, 'band (largura da faixa)') ? { ...z, band } : null;
    }
  }
  return null;
}

// Reta: `y: n` (horizontal, a n da âncora), `x: n` (vertical) ou from/to
// (dois pontos, deslocamentos a partir da âncora). Segmento: from e to.
function parseLine(type, a, need) {
  const f = pair(a.from), t = pair(a.to);
  if (f && t && f.every(Number.isFinite) && t.every(Number.isFinite)) {
    return { type, ax: f[0], ay: f[1], bx: t[0], by: t[1] };
  }
  const x = num(a.x), y = num(a.y);
  if (type === 'line' && Number.isFinite(y) && !Number.isFinite(x)) return { type, ax: 0, ay: y, bx: 1, by: y };
  if (type === 'line' && Number.isFinite(x) && !Number.isFinite(y)) return { type, ax: x, ay: 0, bx: x, by: 1 };
  need(false, type === 'line' ? 'y (horizontal), x (vertical) ou from/to' : 'from e to');
  return null;
}

// Polígono (R4, contorno livre): `points: [[x, y], …]`, ao menos 3
// vértices, deslocamentos a partir da âncora. Simples ou não: dentro é o
// que a regra par-ímpar diz (um contorno que se cruza tem buracos).
function parsePolygon(a, need) {
  const pts = Array.isArray(a.points) ? a.points.map(pair) : null;
  const ok = pts && pts.length >= 3 && pts.every((p) => p && p.every(Number.isFinite));
  return need(ok, 'points: [[x, y], …] com ao menos 3 vértices') ? { type: 'polygon', points: pts } : null;
}

// Ponto de referência de uma zona (relativo à própria âncora): é onde uma
// região ancorada nesta (`anchor: { region }`) se apoia.
export function zoneRef(z) {
  switch (z.type) {
    case 'line': case 'segment': return [z.ax, z.ay];
    case 'rect': case 'frame': return [z.x + z.w / 2, z.y + z.h / 2];
    case 'polygon': {
      // média dos vértices
      let sx = 0, sy = 0;
      for (const [x, y] of z.points) { sx += x; sy += y; }
      return [sx / z.points.length, sy / z.points.length];
    }
    default: return [z.x, z.y];
  }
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

// Depois de todos os nós e regiões: confere âncoras (nó e região existem;
// cadeia de âncoras em região sem ciclo) e os nomes citados pelos nós.
export function resolveNodeRegions(ir) {
  const ids = new Set(ir.nodes.map((n) => n.id));
  for (const r of ir.regions.values()) {
    if (r.anchor.node && !ids.has(r.anchor.node)) {
      ir.warnings.push({ line: r.line, msg: `região "${r.name}": anchor "${r.anchor.node}" não é um nó${didYouMean(r.anchor.node, [...ids])}; a região flutua com os membros` });
      r.anchor = { members: true };
    }
    if (r.anchor.region && !ir.regions.has(r.anchor.region)) {
      ir.warnings.push({ line: r.line, msg: `região "${r.name}": anchor { region: ${r.anchor.region} } não existe${didYouMean(r.anchor.region, [...ir.regions.keys()])}; a região flutua com os membros` });
      r.anchor = { members: true };
    }
  }
  // Ciclo de âncoras (A em B, B em A): quem fecha o ciclo flutua com os membros.
  for (const r of ir.regions.values()) {
    const seen = new Set([r.name]);
    let cur = r;
    while (cur.anchor.region) {
      const next = ir.regions.get(cur.anchor.region);
      if (seen.has(next.name)) {
        ir.warnings.push({ line: r.line, msg: `região "${r.name}": ciclo de âncoras (${[...seen, next.name].join(' → ')}); "${cur.name}" flutua com os membros` });
        cur.anchor = { members: true };
        break;
      }
      seen.add(next.name);
      cur = next;
    }
  }
  for (const n of ir.nodes) {
    n.regions = n.regions.filter((name) => {
      if (ir.regions.has(name)) return true;
      ir.warnings.push({ line: n._line || 0, msg: `region desconhecida em "${n.id}": ${name}${didYouMean(name, [...ir.regions.keys()])}` });
      return false;
    });
  }
}

// Atributos que viraram região (corte seco, 2026-12-09): aviso com a migração.
export const MIGRATED_NODE_ATTRS = {
  pin: 'pin saiu: não há posição absoluta. Fixe em relação a outro nó: region: { shape: point, x, y, anchor: outro, k: rigid }',
  constraint: 'constraint saiu: use uma região rígida com âncora, ex. region: { shape: line, y: 0, anchor: members, k: rigid } (alinhar), { shape: rect, w, h, anchor: nó, k: rigid }, { shape: circle, r, anchor: nó, k: rigid }',
  attractTo: 'attractTo saiu: use region: { shape: point, anchor: { layer: camada } } (atrai ao centro da camada)',
  repelFrom: 'repelFrom saiu: use region: { shape: circle, r: 0, effect: repel, reach: 200, anchor: { layer: camada } }',
};
