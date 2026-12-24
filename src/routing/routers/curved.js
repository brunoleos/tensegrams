// Curved router: cubic Bezier from face to face. Each anchor sits at the
// centre of the face that looks at the other node (dominant axis, as in the
// orthogonal router) and its control point is pulled along that face's
// outward normal, so the curve leaves and enters perpendicular to the node
// and bends in an S between them. Aligned nodes give a straight curve.
// The renderer recognises the 'curve' kind and draws the cubic Bezier.

import { centerOf, facesSideways } from '../router.js';

// Fração da distância (no eixo dominante) usada como alavanca dos pontos de
// controle: 0,5 dá um S suave sem laçadas.
const PULL = 0.5;

export const router = {
  id: 'curved',
  label: 'Curvo (Bezier)',
  caps: { obstacleAware: false, orthogonal: false, bundling: false },
  async load() {},
  route(ir, positions) {
    const out = new Map();
    for (const e of ir.edges) {
      const s = positions.get(e.source);
      const t = positions.get(e.target);
      if (!s || !t) continue;
      const sC = centerOf(s);
      const tC = centerOf(t);
      const dx = tC.x - sC.x;
      const dy = tC.y - sC.y;
      let sourceAnchor, targetAnchor, c1, c2;
      if (facesSideways(s, t)) {
        const dir = dx >= 0 ? 1 : -1;
        sourceAnchor = { x: dir > 0 ? s.x + s.width : s.x, y: sC.y };
        targetAnchor = { x: dir > 0 ? t.x : t.x + t.width, y: tC.y };
        const pull = Math.max(0, Math.abs(targetAnchor.x - sourceAnchor.x)) * PULL;
        c1 = { x: sourceAnchor.x + dir * pull, y: sourceAnchor.y };
        c2 = { x: targetAnchor.x - dir * pull, y: targetAnchor.y };
      } else {
        const dir = dy >= 0 ? 1 : -1;
        sourceAnchor = { x: sC.x, y: dir > 0 ? s.y + s.height : s.y };
        targetAnchor = { x: tC.x, y: dir > 0 ? t.y : t.y + t.height };
        const pull = Math.max(0, Math.abs(targetAnchor.y - sourceAnchor.y)) * PULL;
        c1 = { x: sourceAnchor.x, y: sourceAnchor.y + dir * pull };
        c2 = { x: targetAnchor.x, y: targetAnchor.y - dir * pull };
      }
      out.set(e.id, {
        points: [sourceAnchor, c1, c2, targetAnchor],
        sourceAnchor,
        targetAnchor,
        kind: 'curve',
      });
    }
    return out;
  },
};
