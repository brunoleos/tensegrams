// Pontos de contato de cada forma (spec pontas-de-aresta): onde uma aresta pode
// tocar o nó.
//
//   midpoint     o meio de cada lado
//   outerVertex  cada vértice saliente
//   innerVertex  cada vértice reentrante (o vale da estrela)
//
// Uma forma nova entra aqui com o seu padrão, e tem os pontos que o contorno
// dela tiver.

import { rayAt } from './outline.js';
import { EPS, NEAR } from '../rounding.js';

const CROSS = { angles: [0, 90, 180, 270] };
const DEFAULT_SNAP = {
  rect: ['midpoint'],
  circle: CROSS,
  diamond: ['outerVertex'],
  polygon: ['midpoint', 'outerVertex'],
  star: ['outerVertex'],
};
const KINDS = { rect: ['midpoint', 'outerVertex'], circle: [], diamond: ['midpoint', 'outerVertex'], polygon: ['midpoint', 'outerVertex'], star: ['midpoint', 'outerVertex', 'innerVertex'] };

// O `snap` que vale para a forma: `shape` é o padrão dela, e o tipo que ela não
// tem sai da lista. `missing` diz que não sobrou nenhum, e vale o padrão.
export function snapFor(shape, snap) {
  const own = DEFAULT_SNAP[shape || 'rect'];
  if (snap === 'any' || (snap && snap.angles)) return { snap, missing: false };
  if (!Array.isArray(snap)) return { snap: own, missing: false };
  const kinds = snap.filter((k) => KINDS[shape || 'rect'].includes(k));
  return kinds.length ? { snap: kinds, missing: false } : { snap: own, missing: true };
}

// Os pontos de um contorno (perimeter.js): [{ s, x, y, nx, ny, vertex, side }].
// `side` é o lado em que a fila se forma, -1 num vértice. Com `any`, null: o
// ponto depende de para onde a aresta vai.
export function snapPoints(per, form, rect, snap) {
  const { snap: use } = snapFor(form.shape, snap);
  if (use === 'any') return null;
  const out = [];
  const vertex = (c) => out.push({ s: c.s, x: c.x, y: c.y, nx: c.nx, ny: c.ny, vertex: true, side: -1 });
  const inSide = (s) => out.push({ s, ...per.at(s), vertex: false, side: per.ellipse ? 0 : per.sideAt(s) });
  if (use.angles) {
    for (const a of use.angles) {
      const s = hit(per, rayAt(form, rect.width, rect.height, a), rect);
      const c = per.corners.find((q) => Math.min(Math.abs(q.s - s), per.length - Math.abs(q.s - s)) < NEAR * per.length);
      if (c) vertex(c); else inSide(s);
    }
    return out;
  }
  if (use.includes('midpoint')) for (const g of per.segments) inSide(g.s0 + g.L / 2);
  for (const c of per.corners) if (use.includes(c.convex ? 'outerVertex' : 'innerVertex')) vertex(c);
  return out;
}

// Onde a semirreta (do centro da forma, na caixa) cruza o contorno.
function hit(per, ray, rect) {
  const ox = rect.x + ray.x, oy = rect.y + ray.y;
  let best = 0, far = -Infinity;
  for (const g of per.segments) {
    const ex = g.b.x - g.a.x, ey = g.b.y - g.a.y, den = ray.dx * ey - ray.dy * ex;
    if (Math.abs(den) < EPS * EPS) continue;
    const t = ((g.a.x - ox) * ey - (g.a.y - oy) * ex) / den, u = ((g.a.x - ox) * ray.dy - (g.a.y - oy) * ray.dx) / den;
    if (t > far && u >= -EPS && u <= 1 + EPS) { far = t; best = g.s0 + Math.max(0, Math.min(1, u)) * g.L; }
  }
  return per.wrap(best);
}
