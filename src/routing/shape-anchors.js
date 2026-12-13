// Pontas das arestas no contorno da forma do nó (ESPECIFICACAO N2, A2).
//
// Os roteadores e o desvio trabalham com a caixa do nó (N4): a ponta sai e
// chega na borda da caixa. Num nó que não é retângulo, a borda da caixa
// fica fora da forma, e a seta pararia no ar. Este passo, o último do
// roteamento, leva cada ponta pela direção da sua perna até tocar o
// contorno: a direção de chegada não muda (perpendicular no ortogonal e no
// curvo, rumo ao centro no reto), só o comprimento da última perna.

import { touchOutline } from '../shapes/outline.js';

export function touchNodeShapes(ir, routed, rects) {
  const shaped = new Map();
  for (const n of ir.nodes) {
    if (!n.hasChildren && n.shape && n.shape !== 'rect') shaped.set(n.id, n);
  }
  if (!shaped.size) return routed;
  const out = new Map(routed);
  for (const e of ir.edges) {
    const re = routed.get(e.id);
    if (!re || !re.points || re.points.length < 2) continue;
    const s = shaped.get(e.source), t = shaped.get(e.target);
    if (!s && !t) continue;
    const pts = re.points.slice();
    const n = pts.length;
    if (s && rects.get(s.id)) {
      const p = touchOutline(s.shape, s.sides, rects.get(s.id), pts[1], pts[0]);
      if (p) pts[0] = p;
    }
    if (t && rects.get(t.id)) {
      const p = touchOutline(t.shape, t.sides, rects.get(t.id), pts[n - 2], pts[n - 1]);
      if (p) pts[n - 1] = p;
    }
    out.set(e.id, { ...re, points: pts, sourceAnchor: pts[0], targetAnchor: pts[n - 1] });
  }
  return out;
}
