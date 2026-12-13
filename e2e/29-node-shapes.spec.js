// Forma do nó (ESPECIFICACAO N2): a forma desenhada é a declarada, e as
// pontas das arestas tocam o contorno dela, não a caixa.

import { test, expect } from '@playwright/test';
import { gotoFresh, setDSL, waitSettled, selectRouter } from './helpers.js';

const DSL = `
connections:
  - [r, c]
  - [c, d]
  - [d, p]
  - [p, s]
regions:
  rc: { shape: point, x: 16 * line, anchor: r, k: rigid }
  rd: { shape: point, x: 32.5 * line, anchor: r, k: rigid }
  rp: { shape: point, x: 49 * line, anchor: r, k: rigid }
  rs: { shape: point, x: 65 * line, anchor: r, k: rigid }
r: { label: Retângulo }
c: { label: Círculo, shape: circle, region: rc }
d: { label: Losango, shape: diamond, region: rd }
p: { label: Hexágono, shape: polygon, region: rp }
s: { label: Estrela, shape: star, region: rs }
`;

const shapeTag = (page, id) => page.locator(`g.node[data-id="${id}"] > .node-rect`).evaluate((el) => el.tagName.toLowerCase());

test('cada forma é desenhada como declarada', async ({ page }) => {
  await gotoFresh(page);
  await setDSL(page, DSL);
  await waitSettled(page);
  expect(await shapeTag(page, 'r')).toBe('rect');
  expect(await shapeTag(page, 'c')).toBe('ellipse');
  for (const id of ['d', 'p', 's']) expect(await shapeTag(page, id)).toBe('polygon');
  await expect(page.locator('g.node[data-id="s"]')).toHaveAttribute('data-shape', 'star');
});

for (const router of ['straight', 'orthogonal', 'curved']) {
  test(`as pontas tocam o contorno, não a caixa (${router})`, async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, DSL);
    await selectRouter(page, router);
    await waitSettled(page);
    // distância de cada ponta ao contorno desenhado do nó, no espaço do SVG
    const gaps = await page.evaluate(() => {
      const ends = (d) => {
        const n = d.trim().split(/[ ,MLCQZA]+/).filter(Boolean).map(Number);
        return [[n[0], n[1]], [n[n.length - 2], n[n.length - 1]]];
      };
      const ellipseGap = (el, x, y) => {
        const cx = +el.getAttribute('cx'), cy = +el.getAttribute('cy'), rx = +el.getAttribute('rx'), ry = +el.getAttribute('ry');
        return Math.abs(Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);
      };
      const polyGap = (el, x, y) => {
        const p = el.getAttribute('points').split(' ').map((s) => s.split(',').map(Number));
        let best = Infinity;
        for (let i = 0; i < p.length; i++) {
          const [ax, ay] = p[i], [bx, by] = p[(i + 1) % p.length];
          const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy;
          const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L2));
          best = Math.min(best, Math.hypot(x - ax - vx * t, y - ay - vy * t));
        }
        return best;
      };
      const out = [];
      const L = window.__currentLayout__;
      for (const [id, re] of L.routedEdges) {
        const g = document.querySelector(`g.edge[data-id="${CSS.escape(id)}"] path.edge-path`);
        const [s, t] = ends(g.getAttribute('d'));
        const edge = window.__currentIR__.edges.find((e) => e.id === id);
        for (const [nid, [x, y]] of [[edge.source, s], [edge.target, t]]) {
          if (nid === 'r') continue;
          const r = L.positions.get(nid);
          const el = document.querySelector(`g.node[data-id="${nid}"] > .node-rect`);
          const lx = x - r.x, ly = y - r.y; // o grupo do nó é transladado para r.x, r.y (escala 1)
          out.push([nid, el.tagName.toLowerCase() === 'ellipse' ? ellipseGap(el, lx, ly) : polyGap(el, lx, ly)]);
        }
      }
      return out;
    });
    expect(gaps.length).toBe(7);
    for (const [id, gap] of gaps) expect(gap, `${id}: ponta a ${gap} do contorno`).toBeLessThan(1);
  });
}
