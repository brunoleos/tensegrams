// Contorno do nó (ESPECIFICACAO N2): a forma desenhada é a declarada.
//
// Toda forma fica inscrita na caixa do nó (w × h) e encosta nos quatro
// lados dela: a caixa continua sendo o que o nó ocupa para as regras de
// espaço (N4: sobreposição, desvio de arestas), e a forma é o que se vê e
// onde as arestas tocam.
//
//   rect      retângulo (padrão)
//   circle    elipse inscrita (círculo quando a caixa é quadrada; o tamanho
//             automático é quadrado)
//   diamond   losango com os vértices no meio de cada lado
//   polygon   polígono regular de `sides` lados (padrão 6), esticado para
//             encostar na caixa
//   star      estrela de `sides` pontas (padrão 5), idem
//
// Módulo puro: geometria em coordenadas locais (0..w, 0..h) ou do mundo.

export const SHAPES = ['rect', 'circle', 'diamond', 'polygon', 'star'];
export const DEFAULT_SIDES = { polygon: 6, star: 5 };
export const SIDES_RANGE = [3, 24];
const STAR_INNER = 0.5; // raio do vale / raio da ponta
const EPS = 1e-9;

// Vértices normalizados na caixa unitária [0, 1]², ou null (elipse, retângulo).
function unitPoints(shape, sides) {
  if (shape === 'diamond') return [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
  if (shape !== 'polygon' && shape !== 'star') return null;
  const n = sides || DEFAULT_SIDES[shape];
  const raw = [];
  const count = shape === 'star' ? 2 * n : n;
  for (let i = 0; i < count; i++) {
    // o primeiro vértice aponta para cima
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    const r = shape === 'star' && i % 2 ? STAR_INNER : 1;
    raw.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  // estica para encostar nos quatro lados da caixa
  const xs = raw.map((p) => p[0]), ys = raw.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return raw.map(([x, y]) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)]);
}

// Contorno em coordenadas locais da caixa w × h:
// { kind: 'rect' } | { kind: 'ellipse', cx, cy, rx, ry } | { kind: 'polygon', points }
export function outline(shape, w, h, sides) {
  if (shape === 'circle') return { kind: 'ellipse', cx: w / 2, cy: h / 2, rx: w / 2, ry: h / 2 };
  const u = unitPoints(shape, sides);
  if (!u) return { kind: 'rect' };
  return { kind: 'polygon', points: u.map(([x, y]) => [x * w, y * h]) };
}

function insidePoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j], [bx, by] = pts[i];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

// Quanto a caixa de uma forma tem de crescer, nos dois eixos, para que um
// retângulo de texto do mesmo formato caiba dentro dela, centrado. 1 no
// retângulo; √2 na elipse; 2 no losango.
export function fitScale(shape, sides) {
  if (shape === 'circle') return Math.SQRT2;
  const u = unitPoints(shape, sides);
  if (!u) return 1;
  // retângulo centrado de lado 1/s: cabe quando os cantos estão dentro e
  // nenhum vértice da forma entra nele (vale para a estrela, côncava)
  const fits = (s) => {
    const a = 0.5 - 0.5 / s, b = 0.5 + 0.5 / s;
    for (const [x, y] of [[a, a], [b, a], [b, b], [a, b]]) if (!insidePoly(u, x, y)) return false;
    for (const [x, y] of u) if (x > a + EPS && x < b - EPS && y > a + EPS && y < b - EPS) return false;
    return true;
  };
  let lo = 1, hi = 16;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
  return hi;
}

// Onde uma aresta que chega ao nó por `from` → `end` (end na caixa do nó,
// `rect` no mundo) toca o contorno: segue de `end` na direção da perna até
// cruzar a forma. Se a perna não cruza a forma (passa rente a um canto
// vazio da caixa), vai na direção do centro. null no retângulo (a caixa já
// é o contorno).
export function touchOutline(shape, sides, rect, from, end) {
  const o = outline(shape, rect.width, rect.height, sides);
  if (o.kind === 'rect') return null;
  const lx = end.x - rect.x, ly = end.y - rect.y;
  let dx = end.x - from.x, dy = end.y - from.y;
  let L = Math.hypot(dx, dy);
  const hit = (ux, uy) => firstHit(o, lx, ly, ux, uy);
  let t = L > EPS ? hit(dx / L, dy / L) : null;
  if (t == null) {
    dx = rect.width / 2 - lx; dy = rect.height / 2 - ly; L = Math.hypot(dx, dy);
    if (L < EPS) return null;
    t = hit(dx / L, dy / L);
    if (t == null) return null;
  }
  return { x: end.x + (dx / L) * t, y: end.y + (dy / L) * t };
}

// Menor t ≥ 0 em que o raio p + t·u cruza o contorno, ou null.
function firstHit(o, px, py, ux, uy) {
  if (o.kind === 'ellipse') {
    // ((px + t ux − cx)/rx)² + ((py + t uy − cy)/ry)² = 1
    const ax = (px - o.cx) / o.rx, ay = (py - o.cy) / o.ry, bx = ux / o.rx, by = uy / o.ry;
    const A = bx * bx + by * by, B = 2 * (ax * bx + ay * by), C = ax * ax + ay * ay - 1;
    const D = B * B - 4 * A * C;
    if (D < 0) return null;
    const r = Math.sqrt(D);
    const t0 = (-B - r) / (2 * A), t1 = (-B + r) / (2 * A);
    if (t0 >= -EPS) return Math.max(0, t0);
    if (t1 >= -EPS) return C <= 0 ? 0 : Math.max(0, t1); // já dentro: fica onde está
    return null;
  }
  if (insidePoly(o.points, px, py)) return 0;
  let best = null;
  const pts = o.points;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j], [bx, by] = pts[i];
    const ex = bx - ax, ey = by - ay;
    const den = ux * ey - uy * ex;
    if (Math.abs(den) < EPS) continue;
    const t = ((ax - px) * ey - (ay - py) * ex) / den;
    const s = ((ax - px) * uy - (ay - py) * ux) / den;
    if (t >= -EPS && s >= -EPS && s <= 1 + EPS && (best == null || t < best)) best = Math.max(0, t);
  }
  return best;
}
