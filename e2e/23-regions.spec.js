// Regiões no app (ESPECIFICACAO 6): exemplo `forces` — anel rígido preso ao
// hub, trilho rígido com ordem, área proibida; as três com draw: true.
import { test, expect } from '@playwright/test';
import { gotoFresh, setDSL, waitSettled } from './helpers.js';

async function loadForces(page) {
  await gotoFresh(page);
  const src = await page.evaluate(() => window.__examples__.forces);
  await setDSL(page, src);
  await waitSettled(page);
}
const centers = (page, ids) => page.evaluate((ids) => {
  const P = window.__currentLayout__.positions;
  return ids.map((id) => { const r = P.get(id); return [r.x + r.width / 2, r.y + r.height / 2]; });
}, ids);

test('as regiões com draw: true aparecem, cada uma com seu efeito', async ({ page }) => {
  await loadForces(page);
  await expect(page.locator('g.regions g.region')).toHaveCount(3);
  await expect(page.locator('g.regions g.region[data-region="proibida"]')).toHaveClass(/region-repel/);
  await expect(page.locator('g.regions g.region[data-region="anel"] circle')).toHaveCount(2);
});

test('o trilho mantém os passos na reta e na ordem', async ({ page }) => {
  await loadForces(page);
  const [hub, p1, p2, p3] = await centers(page, ['hub', 'passo1', 'passo2', 'passo3']);
  // O trilho é relativo ao hub (320 abaixo): não há posição absoluta.
  for (const [, y] of [p1, p2, p3]) expect(Math.abs(y - hub[1] - 320)).toBeLessThan(0.5);
  expect(p1[0]).toBeLessThan(p2[0]);
  expect(p2[0]).toBeLessThan(p3[0]);
});

test('as órbitas ficam no anel em volta do hub', async ({ page }) => {
  await loadForces(page);
  const [hub, ...orbits] = await centers(page, ['hub', 'orbit1', 'orbit2', 'orbit3']);
  for (const [x, y] of orbits) {
    const d = Math.hypot(x - hub[0], y - hub[1]);
    expect(d).toBeGreaterThanOrEqual(200 - 0.5);
    expect(d).toBeLessThanOrEqual(240 + 0.5);
  }
});

test('polígono (R4): desenhado com os vértices e o membro rígido fica dentro', async ({ page }) => {
  await gotoFresh(page);
  await setDSL(page, `
regions:
  ele: { shape: polygon, points: [[9.5 * line, -6 * line], [28 * line, -6 * line], [28 * line, 0], [15.5 * line, 0], [15.5 * line, 19 * line], [9.5 * line, 19 * line]], anchor: hub, k: rigid, draw: true, label: L }
connections:
  - [hub, a]
hub: { label: Hub }
a: { label: A, region: ele }
`);
  await waitSettled(page);
  const poly = page.locator('g.regions g.region[data-region="ele"] polygon');
  await expect(poly).toHaveCount(1);
  // o membro está dentro do contorno desenhado (no espaço do SVG)
  const inside = await page.evaluate(() => {
    const p = document.querySelector('g.regions g.region[data-region="ele"] polygon');
    const pts = p.getAttribute('points').split(' ').map((s) => s.split(',').map(Number));
    const r = window.__currentLayout__.positions.get('a');
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    let ins = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[j], [bx, by] = pts[i];
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) ins = !ins;
    }
    // na borda também vale
    const onEdge = pts.some((q, i) => {
      const [ax, ay] = pts[(i + pts.length - 1) % pts.length], [bx, by] = q;
      const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L2));
      return Math.hypot(x - ax - vx * t, y - ay - vy * t) < 1;
    });
    return ins || onEdge;
  });
  expect(inside).toBe(true);
  await expect(page.locator('g.regions g.region[data-region="ele"] text')).toHaveText('L');
});
