// Pontas das arestas (spec pontas-de-aresta): no app, as
// pontas paralelas não ocupam o mesmo ponto, o ângulo da config e da aresta
// decide o toco, e a seta ortogonal chega reta ao vértice do losango.

import { test, expect } from '@playwright/test';
import { gotoFresh, setDSL, setConfig, waitSettled, selectRouter } from './helpers.js';

const pointsOf = (page, id) => page.evaluate((eid) => {
  const re = window.__currentLayout__.routedEdges.get(eid);
  return re.points.map((p) => ({ x: p.x, y: p.y }));
}, id);
const edgeId = (page, a, b, n) => page.evaluate(([s, t, k]) => window.__currentIR__.edges
  .find((e) => e.source === s && e.target === t && (k == null || e.parallelKey === String(k))).id, [a, b, n ?? null]);
const axis = (p, q) => Math.abs(p.x - q.x) < 0.5 || Math.abs(p.y - q.y) < 0.5;

// b à direita de a e bem abaixo: nenhuma reta horizontal liga as duas faces
const DESALINHADO = (extra = '') => `
connections:
  - [a, b]
regions:
  rb: { shape: point, x: 14 * line, y: 7 * line, anchor: a, k: rigid }
a: { label: A }
b: { label: B, region: rb }
${extra}`;

test('arestas paralelas: as pontas não ocupam o mesmo ponto', async ({ page }) => {
  await gotoFresh(page);
  await setDSL(page, `
connections:
  - [a, b, 1]
  - [a, b, 2]
regions:
  rb: { shape: point, x: 16 * line, anchor: a, k: rigid }
a: { label: A }
b: { label: B, region: rb }
`);
  await selectRouter(page, 'straight');
  await waitSettled(page);
  const p1 = await pointsOf(page, await edgeId(page, 'a', 'b', 1));
  const p2 = await pointsOf(page, await edgeId(page, 'a', 'b', 2));
  // colisor de raio 6 (seta de 8 × espessura 1,5): centros a ≥ 12 um do outro
  expect(Math.hypot(p1[0].x - p2[0].x, p1[0].y - p2[0].y)).toBeGreaterThan(11);
  expect(Math.hypot(p1.at(-1).x - p2.at(-1).x, p1.at(-1).y - p2.at(-1).y)).toBeGreaterThan(11);
});

test('reto desalinhado: ângulo 0 dá toco; angle: 90 na config tira o toco', async ({ page }) => {
  await gotoFresh(page);
  await setDSL(page, DESALINHADO());
  await selectRouter(page, 'straight');
  await waitSettled(page);
  const id = await edgeId(page, 'a', 'b');
  const p = await pointsOf(page, id);
  expect(p.length).toBe(4);
  expect(axis(p[0], p[1])).toBe(true); // sai de A na normal da face
  expect(axis(p.at(-2), p.at(-1))).toBe(true); // chega em B na normal da face

  await setConfig(page, 'router:\n  straight:\n    endpoints: { angle: 90 }\n');
  await waitSettled(page);
  expect((await pointsOf(page, id)).length).toBe(2);
});

test('sobrescrita por ponta: angle: 90 só no fim deixa o toco só no início', async ({ page }) => {
  await gotoFresh(page);
  await setDSL(page, DESALINHADO('? [a, b]\n: { end: { angle: 90 } }\n'));
  await selectRouter(page, 'straight');
  await waitSettled(page);
  const p = await pointsOf(page, await edgeId(page, 'a', 'b'));
  expect(p.length).toBe(3);
  expect(axis(p[0], p[1])).toBe(true);
});

test('ortogonal: a seta chega reta ao vértice do losango, em stub e em rigid', async ({ page }) => {
  await gotoFresh(page);
  await setDSL(page, `
connections:
  - [a, d]
regions:
  rd: { shape: point, x: 14 * line, y: 6 * line, anchor: a, k: rigid }
a: { label: A }
d: { label: Losango, shape: diamond, region: rd }
`);
  await selectRouter(page, 'orthogonal');
  await waitSettled(page);
  const id = await edgeId(page, 'a', 'd');
  let p = await pointsOf(page, id);
  const rect = await page.evaluate(() => window.__currentLayout__.positions.get('d'));
  const vertices = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]].map(([x, y]) => [rect.x + x * rect.width, rect.y + y * rect.height]);
  const tip = p.at(-1);
  expect(Math.min(...vertices.map(([x, y]) => Math.hypot(tip.x - x, tip.y - y)))).toBeLessThan(0.6);
  for (let i = 0; i < p.length - 1; i++) expect(axis(p[i], p[i + 1])).toBe(true);

  await setConfig(page, 'router:\n  orthogonal:\n    endpoints: { mode: rigid }\n');
  await waitSettled(page);
  p = await pointsOf(page, id);
  for (let i = 0; i < p.length - 1; i++) expect(axis(p[i], p[i + 1])).toBe(true);
});
