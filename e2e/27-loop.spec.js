// Laço (ESPECIFICACAO A7; REQUISITOS F-0003 A6): uma aresta de um nó para
// ele mesmo é desenhada no app como um arco por fora do nó, nos três
// roteadores, com rótulo e ponta.

import { test, expect } from '@playwright/test';
import { gotoFresh, setDSL, waitSettled, selectRouter } from './helpers.js';

const DSL = [
  'connections:',
  '  - [a, a]',
  '  - [a, b]',
  '? [a, a]',
  ': { label: de novo }',
].join('\n');

for (const r of ['orthogonal', 'straight', 'curved']) {
  test(`laço com o roteador ${r}: arco fora do nó, pontas no contorno, rótulo e ponta desenhados`, async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, DSL);
    await selectRouter(page, r);
    await waitSettled(page);
    const g = await page.evaluate(() => {
      const re = window.__currentLayout__.routedEdges.get('e:a|a');
      const n = window.__currentLayout__.positions.get('a');
      const on = (p) => {
        const e = 1e-6;
        const inX = p.x >= n.x - e && p.x <= n.x + n.width + e, inY = p.y >= n.y - e && p.y <= n.y + n.height + e;
        return inX && inY && (Math.abs(p.x - n.x) < e || Math.abs(p.x - n.x - n.width) < e || Math.abs(p.y - n.y) < e || Math.abs(p.y - n.y - n.height) < e);
      };
      const inside = re.points.slice(1, -1).some((p) => p.x > n.x && p.x < n.x + n.width && p.y > n.y && p.y < n.y + n.height);
      const el = document.querySelector('g.edge[data-id="e:a|a"]');
      return {
        loop: !!re.loop, ends: on(re.sourceAnchor) && on(re.targetAnchor), inside,
        d: el?.querySelector('path.edge-path')?.getAttribute('d') || '',
        marker: el?.querySelector('path.edge-path')?.getAttribute('marker-end') || '',
        label: el?.textContent || '',
      };
    });
    expect(g.loop).toBe(true);
    expect(g.ends, 'as pontas do laço deveriam estar no contorno de a').toBe(true);
    expect(g.inside, 'o laço não pode passar por dentro de a').toBe(false);
    expect(g.d.length).toBeGreaterThan(10);
    expect(g.marker).toContain('url(');
    expect(g.label).toContain('de novo');
  });
}
