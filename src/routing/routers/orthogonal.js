// Manhattan routing: anchor on facing edge, route via a midline. The
// midline sits at the midpoint of the two ANCHORS (not the centers),
// which keeps it in the gap between the rects even when one endpoint
// is a wide container — averaging centers can drag the midline back
// across the anchor and create an inside-container U-turn.
//
// No obstacle avoidance. Anchor correctness against foreign containers
// is enforced downstream by `clipAnchorsToContainerFaces`.

import { centerOf, facesSideways } from '../router.js';

const STRAIGHT_TOL = 0.5;

export const router = {
  id: 'orthogonal',
  label: 'Ortogonal (Manhattan)',
  caps: { obstacleAware: false, orthogonal: true, bundling: false },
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
      const horizontalFirst = facesSideways(s, t);
      let sourceAnchor, targetAnchor, mid;

      if (horizontalFirst) {
        sourceAnchor = { x: dx >= 0 ? s.x + s.width : s.x, y: sC.y };
        targetAnchor = { x: dx >= 0 ? t.x : t.x + t.width, y: tC.y };
        const midX = (sourceAnchor.x + targetAnchor.x) / 2;
        mid = [{ x: midX, y: sourceAnchor.y }, { x: midX, y: targetAnchor.y }];
      } else {
        sourceAnchor = { x: sC.x, y: dy >= 0 ? s.y + s.height : s.y };
        targetAnchor = { x: tC.x, y: dy >= 0 ? t.y : t.y + t.height };
        const midY = (sourceAnchor.y + targetAnchor.y) / 2;
        mid = [{ x: sourceAnchor.x, y: midY }, { x: targetAnchor.x, y: midY }];
      }

      // Nós quase alinhados (degrau < 0,5 px, a tolerância de duplicata de
      // anchor-utils): liga com um trecho reto, deslizando a âncora de destino
      // sobre a própria face. O degrau microscópico virava trecho diagonal
      // quando o pós-passo removia o ponto do meio como colinear.
      const jog = horizontalFirst ? targetAnchor.y - sourceAnchor.y : targetAnchor.x - sourceAnchor.x;
      if (Math.abs(jog) < STRAIGHT_TOL) {
        if (horizontalFirst) targetAnchor = { x: targetAnchor.x, y: sourceAnchor.y };
        else targetAnchor = { x: sourceAnchor.x, y: targetAnchor.y };
        mid = [];
      }

      out.set(e.id, {
        points: [sourceAnchor, ...mid, targetAnchor],
        sourceAnchor,
        targetAnchor,
      });
    }
    return out;
  },
};
