// O corpo de uma ponta (spec pontas-de-aresta; autor, 2027-01-01): o retângulo que contém o
// desenho dela e o pedaço de linha que entra nele (`neck`). De largura, tem o que uma ponta
// guarda da vizinha (`spacing`), ou o desenho, se for mais largo. Sem desenho, sobra
// só a linha. Cada ponta tem o seu, qualquer que seja o da outra ponta da aresta.
//
// Como o texto, é um corpo: ninguém o cobre, e a linha das outras arestas vai por fora
// (`aroundEnds`). A ponta procura no seu nó um contato livre (ends.js); quando nenhum serve,
// quem está em cima dela se afasta (layout/room.js).

import { shareOverlap } from '../layout/collision.js';
import { along, dot, sub, unit } from './polyline.js';
import { endLengths, endParams } from '../dsl/endpoint-params.js';
import { NEAR } from '../rounding.js';

// Os comprimentos das duas pontas da aresta `e`, [início, fim], na escala dela.
export const lengthsOf = (e, nodes, config) => [['start', e.source], ['end', e.target]].map(([which, id]) =>
  endLengths(endParams(config.endpoints, nodes.get(id)?.endpoints, e.ends?.[which], which), e, config));

// Os quatro cantos do corpo que toca o nó em `p` e sai na direção `d`.
export function bodyAt(p, d, { long, wide }) {
  const side = { x: -d.y, y: d.x }, far = along(p, d, long);
  return [along(p, side, wide / 2), along(far, side, wide / 2), along(far, side, -wide / 2), along(p, side, -wide / 2)];
}

// Os corpos das duas pontas de uma linha desenhada. `turn`: o corpo mais o lugar do arco, se a
// linha dobra antes de chegar ao outro nó; é o que não pode cair sobre um nó.
export function bodiesOn(line, { A, B }) {
  return [[A, line], [B, [...line].reverse()]].map(([E, [p, ...rest]]) => {
    const q = rest.find((w) => Math.hypot(w.x - p.x, w.y - p.y) > NEAR), d = q && unit(sub(q, p));
    const at = d && bodyAt(p, d, E.body);
    return d ? { E, d, at, box: boxOf(at), turn: line.length > 2 ? bodyAt(p, d, { long: E.fold, wide: E.body.wide }) : at } : null;
  }).filter(Boolean);
}

// A distância que uma linha guarda do corpo de uma ponta alheia: metade da que guarda de outra
// linha.
export const lineGap = (A, B) => (A.beside + B.beside) / 2 / 2;

// Os corpos que a linha de uma aresta contorna: os das pontas das outras. → [{ rect, pad }]
export function aroundEnds({ e, A, B }, bodies) {
  const pad = lineGap(A, B);
  return bodies.filter(({ E }) => E !== A && E !== B && !shareOverlap(e.overlap, E.e.overlap)).map(({ E, box }) => ({ rect: box, pad, of: E.id }));
}

export const cornersOf = (r) => [{ x: r.x, y: r.y }, { x: r.x + r.width, y: r.y }, { x: r.x + r.width, y: r.y + r.height }, { x: r.x, y: r.y + r.height }];

// De onde a onde o polígono vai, na direção `u`.
export function spanOf(poly, u) {
  let lo = Infinity, hi = -Infinity;
  for (const p of poly) { const v = dot(p, u); if (v < lo) lo = v; if (v > hi) hi = v; }
  return [lo, hi];
}

// A caixa reta em volta de um polígono, e se duas delas se encontram: a conta barata, antes da outra.
export function boxOf(poly) {
  const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
export const nearby = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// Dois retângulos, retos ou inclinados, entram um no outro mais que `least`? (Encostar pode.)
export function overlaps(P, Q, least = NEAR) {
  for (const R of [P, Q]) for (let i = 0; i < 2; i++) {
    const u = unit(sub(R[i + 1], R[i]));
    if (!u) return false;
    const [a, b] = spanOf(P, u), [c, d] = spanOf(Q, u);
    if (Math.min(b, d) - Math.max(a, c) <= least) return false;
  }
  return true;
}
