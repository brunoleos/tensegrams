// Desvio de nós no app (ESPECIFICACAO S4; REQUISITOS F-0005 A3): uma aresta
// cujas pontas estão dos dois lados de um nó alheio contorna o nó pelo
// desvio A*, em vez de atravessá-lo. Com uma camada de sobreposição em comum
// entre a aresta e o nó, ela pode passar por cima dele.
//
// Cena: a, m e b presos numa reta (regiões de ponto rígidas ancoradas na
// cena), m no meio; a aresta [a, b] precisa passar por m.

import { test, expect } from '@playwright/test';
import { gotoFresh, setDSL, waitSettled } from './helpers.js';

const scene = (edgeAttrs = '', mAttrs = '') => [
  'connections:',
  '  - [a, b]',
  'a: { label: A, region: { shape: point, x: 0, y: 0, anchor: scene, k: rigid } }',
  `m: { label: M, region: { shape: point, x: 200, y: 0, anchor: scene, k: rigid }${mAttrs} }`,
  'b: { label: B, region: { shape: point, x: 400, y: 0, anchor: scene, k: rigid } }',
  ...(edgeAttrs ? ['? [a, b]', `: { ${edgeAttrs} }`] : []),
].join('\n');

// Segmentos da rota de [a, b] que entram no interior do retângulo de m.
async function routeVsM(page) {
  return await page.evaluate(() => {
    const layout = window.__currentLayout__;
    const re = layout.routedEdges.get('e:a|b');
    const r = layout.positions.get('m');
    let hits = 0;
    for (let i = 0; i + 1 < re.points.length; i++) {
      const p = re.points[i], q = re.points[i + 1];
      const x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x);
      const y0 = Math.min(p.y, q.y), y1 = Math.max(p.y, q.y);
      if (x1 > r.x && x0 < r.x + r.width && y1 > r.y && y0 < r.y + r.height) hits++;
    }
    return { hits, points: re.points.length };
  });
}

test.describe('desvio de nós alheios (A*)', () => {
  test('a aresta contorna o nó do meio em vez de atravessá-lo', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, scene());
    await waitSettled(page);
    const r = await routeVsM(page);
    expect(r.hits, 'a aresta atravessa o nó M').toBe(0);
    expect(r.points, 'esperava uma rota com dobras em volta de M').toBeGreaterThan(2);
  });

  test('com camada de sobreposição em comum, a aresta passa por cima do nó', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, scene('overlap: [vidro]', ', overlap: [vidro]'));
    await waitSettled(page);
    const r = await routeVsM(page);
    expect(r.hits, 'a aresta deveria seguir reta por cima de M').toBeGreaterThan(0);
  });
});
