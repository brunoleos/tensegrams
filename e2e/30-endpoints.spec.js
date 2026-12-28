// Pontas das arestas (spec pontas-de-aresta): no app, as
// pontas paralelas ficam lado a lado, o ângulo da config, do nó e da aresta decide
// o toco, e a seta chega reta ao vértice do losango nos três modos.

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
  // 1,5 seta (de 8 × espessura 1,5) uma da outra
  expect(Math.hypot(p1[0].x - p2[0].x, p1[0].y - p2[0].y)).toBeCloseTo(18, 1);
  expect(Math.hypot(p1.at(-1).x - p2.at(-1).x, p1.at(-1).y - p2.at(-1).y)).toBeCloseTo(18, 1);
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

  await setConfig(page, 'router: { mode: straight }\nendpoints: { angle: 90 }\n');
  await waitSettled(page);
  expect((await pointsOf(page, id)).length).toBe(2);
});

for (const [quem, dsl] of [
  ['na ponta da aresta', DESALINHADO('? [a, b]\n: { end: { angle: 90 } }\n')],
  ['no nó', DESALINHADO().replace('region: rb }', 'region: rb, endpoints: { angle: 90 } }')],
]) test(`exceção ${quem}: angle: 90 só ali deixa o toco só na outra ponta`, async ({ page }) => {
  await gotoFresh(page);
  await setDSL(page, dsl);
  await selectRouter(page, 'straight');
  await waitSettled(page);
  const p = await pointsOf(page, await edgeId(page, 'a', 'b'));
  expect(p.length).toBe(3);
  expect(axis(p[0], p[1])).toBe(true);
});

test('a seta chega reta ao vértice do losango, e trocar o modo não a move', async ({ page }) => {
  await gotoFresh(page);
  await setDSL(page, `
connections:
  - [a, d]
regions:
  rd: { shape: point, x: 14 * line, y: 6 * line, anchor: a, k: rigid }
a: { label: A }
d: { label: Losango, shape: diamond, region: rd }
`);
  await waitSettled(page);
  const id = await edgeId(page, 'a', 'd');
  // em que vértice a ponta está, em cada modo: o losango pode andar uma fração de
  // unidade quando a cena reabre
  const at = [];
  for (const mode of ['manhattan', 'straight', 'curved']) {
    await selectRouter(page, mode);
    await waitSettled(page);
    const tip = (await pointsOf(page, id)).at(-1);
    const rect = await page.evaluate(() => window.__currentLayout__.positions.get('d'));
    at.push([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]].findIndex(([x, y]) => Math.hypot(tip.x - rect.x - x * rect.width, tip.y - rect.y - y * rect.height) < 0.6));
  }
  expect(at[0]).toBeGreaterThanOrEqual(0);
  expect(at).toEqual([at[0], at[0], at[0]]);
});

test('decisão: as duas saídas usam vértices diferentes', async ({ page }) => {
  await gotoFresh(page);
  await setDSL(page, `
connections:
  - [d, sim]
  - [d, nao]
regions:
  rs: { shape: point, x: -8 * line, y: 9 * line, anchor: d, k: rigid }
  rn: { shape: point, x: 8 * line, y: 9 * line, anchor: d, k: rigid }
d: { label: Tem estoque?, shape: diamond }
sim: { region: rs }
nao: { region: rn }
? [d, sim]
: { label: Sim }
? [d, nao]
: { label: Não }
`);
  await waitSettled(page);
  const [p, q] = [(await pointsOf(page, await edgeId(page, 'd', 'sim')))[0], (await pointsOf(page, await edgeId(page, 'd', 'nao')))[0]];
  expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(20);
});
