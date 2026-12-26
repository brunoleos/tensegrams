// Contorno do nó como caminho fechado, percorrido por comprimento de arco
// (spec pontas-de-aresta): a ponta de uma aresta desliza
// sobre ele.
//
// Toda forma vira um polígono no mundo — o retângulo com 4 vértices, a
// elipse com ELLIPSE_SEGMENTS — e `s` ∈ [0, length) é a distância andada a
// partir do 1º vértice, no sentido em que os vértices vêm. Cada lado tem a
// sua normal para fora. Quinas (todo vértice; a elipse não
// tem) recebem ponta como qualquer lugar; a normal ali é o eixo da
// quina, a bissetriz das normais dos dois lados: no losango, vertical em cima e
// embaixo, horizontal dos lados.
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

// → { length, at(s) → { x, y, nx, ny }, nearest(p) → s,
//     corners: [{ s, x, y, nx, ny, sides }…],
//     dist(a, b) → distância ao longo do contorno,
//     cornerAt(s) → a quina em s, ou null,
//     segments: [{ a, L, s0, tx, ty, nx, ny }] }
export function perimeter(shape, sides, rect) {
  const pts = polygonOf(shape, sides, rect);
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
  const corners = [], round = shape === 'circle';
  for (let i = 0; i < segs.length; i++) {
    const p = segs[(i + segs.length - 1) % segs.length], q = segs[i];
    const turn = Math.acos(Math.max(-1, Math.min(1, p.tx * q.tx + p.ty * q.ty)));
    if (round || turn < 1e-6) continue;
    const x = p.nx + q.nx, y = p.ny + q.ny, l = Math.hypot(x, y) || 1;
    corners.push({ s: q.s0, x: q.a.x, y: q.a.y, nx: x / l, ny: y / l, sides: [p, q] });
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
  function at(s) {
    const g = segAt(wrap(s));
    const u = wrap(s) - g.s0;
    return { x: g.a.x + g.tx * u, y: g.a.y + g.ty * u, nx: g.nx, ny: g.ny };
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
  const dist = (a, b) => {
    const d = Math.abs(wrap(a) - wrap(b));
    return Math.min(d, length - d);
  };
  const cornerAt = (s) => corners.find((c) => dist(s, c.s) < 1e-6) || null;
  return { length, at, nearest, corners, dist, cornerAt, wrap, segments: segs };
}
