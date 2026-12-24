// A rota passa pelo texto da aresta (spec arestas). O texto é um corpo do motor
// e já está entre os dois nós; aqui a rota de cada estilo é refeita para passar
// pelo centro dele (`via`, que o deslizamento das pontas não pode mover). O
// renderer esconde a linha sob o texto.

import { clipToRect, centerOf } from './router.js';
import { simplifyCollinear } from './anchor-utils.js';

const inside = (v, lo, hi) => v >= lo && v <= hi;

// Os dois eixos como um só: `m` é o do vão (y quando um nó está acima do
// outro), `c` o outro.
const AXES = {
  y: { m: 'y', c: 'x', M: 'height', C: 'width', at: (m, c) => ({ x: c, y: m }) },
  x: { m: 'x', c: 'y', M: 'width', C: 'height', at: (m, c) => ({ x: m, y: c }) },
};

// Em que eixo o texto está no vão entre os dois nós, ou null (com o diagrama
// ainda em movimento, ou nós fixados perto demais).
export function gapAxis(s, t, label) {
  const p = centerOf(label);
  for (const { m, M } of [AXES.y, AXES.x]) {
    const [a, b] = s[m] <= t[m] ? [s, t] : [t, s];
    if (inside(p[m], a[m] + a[M], b[m])) return m;
  }
  return null;
}

// Ortogonal: sai de frente, vira na altura do texto e chega de frente. Se o
// texto ficou ao lado das pontas, elas deslizam até ele; se nem assim, a linha
// dá a volta para atravessá-lo.
function orthogonal(s, t, label, axis, slides) {
  const { m, c, M, C, at } = AXES[axis], p = centerOf(label), a = centerOf(s), b = centerOf(t);
  const dir = b[m] >= a[m] ? 1 : -1;
  const from = dir > 0 ? s[m] + s[M] : s[m], to = dir > 0 ? t[m] : t[m] + t[M];
  let ca = a[c], cb = b[c];
  const between = () => inside(p[c], Math.min(ca, cb), Math.max(ca, cb));
  const reach = (rect) => { const e = Math.min(rect[C], rect[M]) / 4; return Math.max(rect[c] + e, Math.min(rect[c] + rect[C] - e, p[c])); };
  if (!between() && slides.source) ca = reach(s);
  if (!between() && slides.target) cb = reach(t);
  if (between()) return [at(from, ca), at(p[m], ca), at(p[m], cb), at(to, cb)];
  const half = label[M] / 2, m1 = (from + p[m] - dir * half) / 2, m2 = (p[m] + dir * half + to) / 2;
  return [at(from, ca), at(m1, ca), at(m1, p[c]), at(m2, p[c]), at(m2, cb), at(to, cb)];
}

// `slides(id)`: a ponta naquele nó pode sair do meio da face? (só no retângulo)
export function routeThroughTexts(ir, routed, rects, labels, { router = 'orthogonal', slides = () => true } = {}) {
  if (!labels || !labels.size) return routed;
  const out = new Map(routed);
  for (const e of ir.edges) {
    const label = labels.get(e.id), re = routed.get(e.id), s = rects.get(e.source), t = rects.get(e.target);
    if (!label || !re || !s || !t || e.source === e.target) continue;
    const p = centerOf(label);
    let points, kind = re.kind;
    if (router === 'straight') {
      points = simplifyCollinear([clipToRect(s, p.x, p.y), p, clipToRect(t, p.x, p.y)]);
    } else {
      const axis = gapAxis(s, t, label);
      if (!axis) continue;
      if (router === 'curved') {
        if (curvePasses(re.points, label)) continue;
        const ends = orthogonal(s, t, label, axis, {});
        points = [ends[0], p, ends[ends.length - 1]]; kind = 'spline';
      } else points = simplifyCollinear(orthogonal(s, t, label, axis, { source: slides(e.source), target: slides(e.target) }));
    }
    out.set(e.id, { ...re, kind, points, via: p, sourceAnchor: points[0], targetAnchor: points[points.length - 1] });
  }
  return out;
}

// A curva já passa pelo miolo do texto?
function curvePasses([a, c1, c2, b], label) {
  const x = (a.x + 3 * c1.x + 3 * c2.x + b.x) / 8, y = (a.y + 3 * c1.y + 3 * c2.y + b.y) / 8, p = centerOf(label);
  return Math.hypot(x - p.x, y - p.y) <= label.height / 4;
}
