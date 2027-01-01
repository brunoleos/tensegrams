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
//   polygon   polígono regular de `sides` lados, esticado para
//             encostar na caixa
//   star      estrela de `sides` pontas, idem
//
// Módulo puro: geometria em coordenadas locais (0..w, 0..h) ou do mundo.

import { EPS } from '../rounding.js';

export const SHAPES = ['rect', 'circle', 'diamond', 'polygon', 'star'];

// A forma de um nó: o que ele declara, com o resto do bloco `node` da config. Container é
// sempre retângulo. `valley`: do centro ao vale da estrela, em fração do centro à ponta;
// `facets`: os lados do polígono que faz as vezes do círculo.
export function formOf(n, { node }) {
  const shape = (!n?.hasChildren && n?.shape) || 'rect';
  return { shape, sides: n?.sides ?? node[shape], valley: node.starValley, facets: node.circle };
}

// A forma antes de esticar para a caixa: vértices (null no retângulo e na
// elipse) em volta do próprio centro (0, 0), e a caixa que eles ocupam.
function raw({ shape, sides, valley }) {
  if (shape === 'diamond') return { pts: [[0, -1], [1, 0], [0, 1], [-1, 0]], x0: -1, x1: 1, y0: -1, y1: 1 };
  if (shape !== 'polygon' && shape !== 'star') return { pts: null, x0: -1, x1: 1, y0: -1, y1: 1 };
  const pts = [], count = shape === 'star' ? 2 * sides : sides;
  for (let i = 0; i < count; i++) {
    // o primeiro vértice aponta para cima
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
    const r = shape === 'star' && i % 2 ? valley : 1;
    pts.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { pts, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

// Vértices normalizados na caixa unitária [0, 1]², ou null (elipse, retângulo).
function unitPoints(form) {
  const { pts, x0, x1, y0, y1 } = raw(form);
  return pts && pts.map(([x, y]) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)]);
}

// O centro da forma numa caixa w × h, e a direção de um ângulo a partir dele: 0
// no topo, em sentido horário, esticado junto com a forma. Assim os quatro
// ângulos a 45 graus dão os cantos de um retângulo de qualquer proporção.
export function rayAt(form, w, h, degrees) {
  const { x0, x1, y0, y1 } = raw(form), a = (degrees * Math.PI) / 180;
  const sx = w / (x1 - x0), sy = h / (y1 - y0);
  return { x: -x0 * sx, y: -y0 * sy, dx: Math.sin(a) * sx, dy: -Math.cos(a) * sy };
}

// Contorno em coordenadas locais da caixa w × h:
// { kind: 'rect' } | { kind: 'ellipse', cx, cy, rx, ry } | { kind: 'polygon', points }
export function outline(form, w, h) {
  if (form.shape === 'circle') return { kind: 'ellipse', cx: w / 2, cy: h / 2, rx: w / 2, ry: h / 2 };
  const u = unitPoints(form);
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
export function fitScale(form) {
  if (form.shape === 'circle') return Math.SQRT2;
  const u = unitPoints(form);
  if (!u) return 1;
  // retângulo centrado de lado 1/s: cabe quando os cantos estão dentro e
  // nenhum vértice da forma entra nele (vale para a estrela, côncava)
  const fits = (s) => {
    const a = (1 - 1 / s) / 2, b = (1 + 1 / s) / 2;
    for (const [x, y] of [[a, a], [b, a], [b, b], [a, b]]) if (!insidePoly(u, x, y)) return false;
    for (const [x, y] of u) if (x > a + EPS && x < b - EPS && y > a + EPS && y < b - EPS) return false;
    return true;
  };
  // dobra até caber, e volta pela metade até a diferença não contar
  let lo = 1, hi = 1;
  while (!fits(hi)) { lo = hi; hi *= 2; }
  while (hi - lo > EPS) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
  return hi;
}
