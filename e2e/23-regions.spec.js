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
