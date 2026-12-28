// Contorno do nó (spec nos): a forma desenhada é a declarada.
//
// Toda forma fica inscrita na caixa do nó (w × h) e encosta nos quatro
// lados dela: a caixa continua sendo o que o nó ocupa para as regras de
// espaço (sobreposição, desvio de arestas), e a forma é o que se vê e
// onde as arestas tocam.
//
//   rect      retângulo de cantos arredondados (padrão)
//   circle    elipse inscrita (círculo quando a caixa é quadrada; o tamanho
//             automático é quadrado)
//   diamond   losango com os vértices no meio de cada lado
//   polygon   polígono regular de `sides` lados (padrão 6), esticado para
//             encostar na caixa
//   star      estrela de `sides` pontas (padrão 5), idem
//
// Módulo puro: geometria em coordenadas locais (0..w, 0..h) ou do mundo.

import { LINE } from '../dsl/line.js';

export const SHAPES = ['rect', 'circle', 'diamond', 'polygon', 'star'];
export const DEFAULT_SIDES = { polygon: 6, star: 5 };
export const SIDES_RANGE = [3, 24];
const STAR_INNER = 0.5; // raio do vale / raio da ponta
const EPS = 1e-9;

// Raio dos cantos do retângulo desenhado (nós e containers).
export const RECT_ROUND = (3 / 8) * LINE;

// A forma antes de esticar para a caixa: vértices (null no retângulo e na
// elipse) em volta do próprio centro (0, 0), e a caixa que eles ocupam.
function raw(shape, sides) {
  if (shape === 'diamond') return { pts: [[0, -1], [1, 0], [0, 1], [-1, 0]], x0: -1, x1: 1, y0: -1, y1: 1 };
  if (shape !== 'polygon' && shape !== 'star') return { pts: null, x0: -1, x1: 1, y0: -1, y1: 1 };
  const n = sides || DEFAULT_SIDES[shape];
  const pts = [];
  const count = shape === 'star' ? 2 * n : n;
  for (let i = 0; i < count; i++) {
    // o primeiro vértice aponta para cima
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    const r = shape === 'star' && i % 2 ? STAR_INNER : 1;
    pts.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { pts, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

// Vértices normalizados na caixa unitária [0, 1]², ou null (elipse, retângulo).
function unitPoints(shape, sides) {
  const { pts, x0, x1, y0, y1 } = raw(shape, sides);
  return pts && pts.map(([x, y]) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)]);
}

// O centro da forma numa caixa w × h, e a direção de um ângulo a partir dele: 0
// no topo, em sentido horário, esticado junto com a forma. Assim os quatro
// ângulos a 45 graus dão os cantos de um retângulo de qualquer proporção.
export function rayAt(shape, sides, w, h, degrees) {
  const { x0, x1, y0, y1 } = raw(shape, sides), a = (degrees * Math.PI) / 180;
  const sx = w / (x1 - x0), sy = h / (y1 - y0);
  return { x: -x0 * sx, y: -y0 * sy, dx: Math.sin(a) * sx, dy: -Math.cos(a) * sy };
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
