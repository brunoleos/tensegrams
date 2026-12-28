// Contorno do nó como caminho fechado, percorrido por comprimento de arco: é
// nele que as pontas das arestas pousam (spec pontas-de-aresta).
//
// Toda forma vira um polígono no mundo (o retângulo com 4 vértices, a elipse
// com ELLIPSE_SEGMENTS), e `s` ∈ [0, length) é a distância andada a partir do 1º
// vértice, na ordem deles. Cada lado tem a sua normal para fora. Numa quina, a
// normal é o eixo dela, a bissetriz das normais dos dois lados: no losango,
// vertical em cima e embaixo, horizontal dos lados. A elipse não tem quina, e a
// normal dela é a da curva, e não a do trecho de polígono.
//
// Módulo puro.

import { outline } from './outline.js';

const ELLIPSE_SEGMENTS = 96;

function polygonOf(shape, sides, rect) {
  const o = outline(shape || 'rect', rect.width, rect.height, sides);
  let pts;
  if (o.kind === 'rect') pts = [[0, 0], [rect.width, 0], [rect.width, rect.height], [0, rect.height]];
  else if (o.kind === 'ellipse') {
    pts = [];
    for (let i = 0; i < ELLIPSE_SEGMENTS; i++) {
      const a = (2 * Math.PI * i) / ELLIPSE_SEGMENTS;
      pts.push([o.cx + o.rx * Math.cos(a), o.cy + o.ry * Math.sin(a)]);
    }
  } else pts = o.points;
  return pts.map(([x, y]) => ({ x: rect.x + x, y: rect.y + y }));
}

// `round`: raio dos cantos do retângulo. O ponto de contato de uma quina fica no
// meio do arco, onde o desenho está.
// → { length, round, at(s) → { x, y, nx, ny }, nearest(p) → s, wrap(s),
//     corners: [{ s, x, y, nx, ny, convex }…],
//     segments: [{ a, b, L, s0, tx, ty, nx, ny }] }; `ellipse` na elipse
export function perimeter(shape, sides, rect, round = 0) {
  const pts = polygonOf(shape, sides, rect);
  const ellipse = shape === 'circle';
  const r = shape && shape !== 'rect' ? 0 : Math.max(0, Math.min(round, rect.width / 2, rect.height / 2));
  // sentido: área com sinal (y para baixo) decide para que lado é "fora"
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  const out = area >= 0 ? 1 : -1;
  const segs = [];
  let length = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 1e-9) continue;
    const tx = (b.x - a.x) / L, ty = (b.y - a.y) / L;
    // normal para fora: (ty, -tx) no sentido horário de tela
    segs.push({ a, b, L, s0: length, tx, ty, nx: ty * out, ny: -tx * out });
    length += L;
  }
  const corners = [];
  for (let i = 0; i < segs.length && !ellipse; i++) {
    const p = segs[(i + segs.length - 1) % segs.length], q = segs[i];
    const turn = (p.tx * q.ty - p.ty * q.tx) * out;
    if (Math.abs(turn) < 1e-6) continue;
    const x = p.nx + q.nx, y = p.ny + q.ny, l = Math.hypot(x, y) || 1, nx = x / l, ny = y / l;
    // do vértice ao meio do arco: r·(√2 − 1), pelo eixo da quina (de 90 graus)
    const cut = r * (Math.SQRT2 - 1);
    corners.push({ s: q.s0, x: q.a.x - nx * cut, y: q.a.y - ny * cut, nx, ny, convex: turn > 0 });
  }
  const wrap = (s) => ((s % length) + length) % length;
  function segAt(s) {
    let lo = 0, hi = segs.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (segs[m].s0 <= s) lo = m; else hi = m - 1;
    }
    return segs[lo];
  }
  const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2, rx = rect.width / 2, ry = rect.height / 2;
  function at(s) {
    const g = segAt(wrap(s)), u = wrap(s) - g.s0;
    const x = g.a.x + g.tx * u, y = g.a.y + g.ty * u;
    if (!ellipse) return { x, y, nx: g.nx, ny: g.ny };
    const t = Math.atan2((y - cy) / ry, (x - cx) / rx), c = Math.cos(t), n = Math.sin(t), l = Math.hypot(c / rx, n / ry);
    return { x: cx + rx * c, y: cy + ry * n, nx: c / rx / l, ny: n / ry / l };
  }
  function nearest(p) {
    let best = 0, bestD = Infinity;
    for (const g of segs) {
      const u = Math.max(0, Math.min(g.L, (p.x - g.a.x) * g.tx + (p.y - g.a.y) * g.ty));
      const x = g.a.x + g.tx * u, y = g.a.y + g.ty * u;
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) { bestD = d; best = g.s0 + u; }
    }
    return wrap(best);
  }
  return { length, round: r, ellipse, at, nearest, corners, wrap, segments: segs, sideAt: (s) => segs.indexOf(segAt(wrap(s))) };
}
