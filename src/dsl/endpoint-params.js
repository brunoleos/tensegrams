// O bloco de uma ponta (spec pontas-de-aresta), igual na config (`endpoints:`),
// no nó (`endpoints:`) e na aresta (`start:` e `end:`):
//
//   snap     em que ponto toca: shape (o padrão da forma), any (qualquer lugar),
//            um tipo ou uma lista de tipos (midpoint, outerVertex, innerVertex),
//            { count, from } (igualmente espaçados) ou { angles: [...] }
//   angle    quanto pode se afastar da perpendicular do contorno, em graus
//   stub     comprimento do trecho reto junto ao nó, em que cabe a seta
//   neck     a linha que sempre aparece atrás da ponta, por menor que o toco fique
//   spacing  distância entre pontas vizinhas no mesmo lado; 0 = no mesmo ponto
//   style    o desenho da ponta
//
// `stub`, `neck` e `spacing` são comprimentos (P8): citam `arrow`, o tamanho da seta
// daquela aresta, ou `line`. Só têm valor na hora de rotear, quando se sabe a
// espessura e a escala; aqui viram uma árvore conferida (expr.js), que
// `lengthOf` calcula.

import { toTree, evaluate, dimensionOf } from './expr.js';
import { LINE } from './line.js';
import { didYouMean } from './diagnostics.js';
import { EDGE_STYLE_PRESETS, MAX_POINTS } from './attr-set.js';

export const SNAP_KINDS = ['midpoint', 'outerVertex', 'innerVertex'];
export const END_PARAMS = ['snap', 'angle', 'stub', 'neck', 'spacing', 'style'];
const FULL = 360;   // graus de uma volta


const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

// O tamanho da seta de uma aresta, na escala dela.
export const arrowOf = (e, { edge }) => edge.arrow * (e.thickness ?? edge.thickness);

// O número de um comprimento de ponta, dado o tamanho da seta, a escala e o desenho da ponta.
export const lengthOf = (tree, arrow, scale = 1, head = arrow) => Math.max(0, evaluate(tree, (name) => ({ arrow, head, line: LINE * scale })[name]));

// Os comprimentos de uma ponta da aresta `e`, na escala `k`; `p`, os parâmetros dela. `head` é
// a largura do que se desenha ali: a seta ou, sem ela, a própria linha. `beside` é o
// `spacing` da linha, longe das pontas. `body`: o corpo da ponta (routing/end-body.js). `fold`: a que
// distância do nó a linha pode dobrar, com o arco da dobra fora do corpo.
export function endLengths(p, e, config, k = 1) {
  const arrow = arrowOf(e, config) * k, thick = arrow / config.edge.arrow, drawn = p.style === 'none' ? 0 : arrow, head = drawn || thick;
  const [stub, neck, spacing] = [p.stub, p.neck, p.spacing].map((t) => lengthOf(t, arrow, k, head));
  const long = drawn + neck, round = (e.radius ?? config.router.radius) * k;
  return { arrow, head, stub, spacing, fold: Math.min(long + round, Math.max(stub, long)), beside: lengthOf(p.spacing, arrow, k, thick), body: { long, wide: Math.max(head, spacing) } };
}

export function readLength(raw) {
  const t = toTree(raw);
  if (!t || t.auto) throw new Error('precisa de um comprimento');
  const d = dimensionOf(t, (name, prop) => {
    if (['arrow', 'head', 'line'].includes(name) && !prop) return 1;
    throw new Error(`"${prop ? `${name}.${prop}` : name}" não existe aqui (só arrow, head e line)`);
  });
  if (d !== null && d !== 1) {
    throw new Error(d === 0 ? 'comprimento sem referência: um número solto seria um pixel; escreva em arrow ou line (ex. 2 * arrow)'
      : 'a conta não dá um comprimento; multiplique um número por arrow ou line');
  }
  if (evaluate(t, () => 1) < 0) throw new Error('precisa ser zero ou positivo');
  return t;
}

const isAngle = (a) => isNumber(a) && a >= 0 && a < FULL;

// → 'shape' | 'any' | [tipos] | { angles: [graus] }
function readSnap(raw, warn) {
  if (raw === 'shape' || raw === 'any') return raw;
  if (isMap(raw)) {
    const extra = Object.keys(raw).filter((k) => !['count', 'from', 'angles'].includes(k));
    if (extra.length) throw new Error(`"${extra[0]}" não existe em snap (count, from ou angles)`);
    if ('angles' in raw) {
      if ('count' in raw || 'from' in raw) throw new Error('use { count, from } ou { angles }, não os dois');
      const list = Array.isArray(raw.angles) ? raw.angles : [];
      const ok = list.filter(isAngle);
      for (const a of list) if (!isAngle(a)) warn(`snap: ângulo ${a} ignorado (graus, de 0 a 359)`);
      if (!ok.length) throw new Error('angles deve ser uma lista de graus, de 0 a 359');
      return { angles: [...new Set(ok)] };
    }
    const from = raw.from ?? 0;
    if (!Number.isInteger(raw.count) || raw.count < 1 || raw.count > MAX_POINTS) throw new Error(`count deve ser um inteiro de 1 a ${MAX_POINTS}`);
    if (!isAngle(from)) throw new Error('from deve ser um ângulo em graus, de 0 a 359');
    return { angles: Array.from({ length: raw.count }, (_, i) => (from + (FULL * i) / raw.count) % FULL) };
  }
  const kinds = Array.isArray(raw) ? raw : [raw];
  const bad = kinds.find((k) => !SNAP_KINDS.includes(k));
  if (!kinds.length || bad !== undefined) {
    throw new Error(`"${bad ?? raw}" não vale (shape, any, ${SNAP_KINDS.join(', ')}, uma lista deles, { count, from } ou { angles })${didYouMean(bad, [...SNAP_KINDS, 'shape', 'any'])}`);
  }
  return [...new Set(kinds)];
}

// Valor de um parâmetro, pronto para uso; lança com a explicação se não vale.
export function readEndParam(key, raw, warn = () => {}) {
  switch (key) {
    case 'snap': return readSnap(raw, warn);
    case 'angle':
      if (!isNumber(raw) || raw < 0 || raw > FULL / 4) throw new Error(`"${raw}" não vale (graus, de 0 a 90)`);
      return raw;
    case 'style':
      if (!EDGE_STYLE_PRESETS.includes(raw)) throw new Error(`"${raw}" não existe (${EDGE_STYLE_PRESETS.join(', ')})${didYouMean(raw, EDGE_STYLE_PRESETS)}`);
      return raw;
    default: return readLength(raw);
  }
}

// Lê um bloco inteiro da descrição. Com `sides`, aceita `start:` e `end:` lá
// dentro (o bloco do nó). Chave ou valor inválido avisa e fica de fora.
export function readEndBlock(raw, warn, { sides = false } = {}) {
  const out = {};
  if (!isMap(raw)) { warn(`deve ser um mapa ({ ${END_PARAMS.join(', ')} })`); return out; }
  for (const [k, v] of Object.entries(raw)) {
    if (sides && (k === 'start' || k === 'end')) out[k] = readEndBlock(v, (m) => warn(`${k}: ${m}`));
    else if (!END_PARAMS.includes(k)) warn(`chave desconhecida "${k}"${didYouMean(k, END_PARAMS)}`);
    else {
      try { out[k] = readEndParam(k, v, warn); } catch (e) { warn(`${k}: ${e.message}`); }
    }
  }
  return out;
}

// Os parâmetros de uma ponta, do geral para o específico: config, nó, aresta.
export function endParams(config, node, edgeEnd, which) {
  const flat = ({ start, end, ...common } = {}) => ({ ...common, ...(which === 'start' ? start : end) });
  return { ...flat(config), ...flat(node), ...edgeEnd };
}
