// Fixar ao soltar (REQUISITOS F-0009 A1, A6, A7): Shift + arrasto no desktop e
// toque longo no celular fixam o nó onde foi solto; o pin sobrevive a uma
// edição da DSL; soltar sem o gesto devolve o nó às forças.
import { test, expect } from '@playwright/test';
import { gotoFresh, setDSL, waitSettled } from './helpers.js';

const SCENE = `
connections:
  - [a, b]
  - [b, c]

a: { label: A, nodeLayers: [g] }
b: { label: B, nodeLayers: [g] }
c: { label: C, nodeLayers: [g] }
`;

// Posição do nó no modelo (top-left), a mesma que o motor entrega.
const modelPos = (page, id) => page.evaluate((nid) => {
  const r = window.__currentLayout__.positions.get(nid);
  return { x: r.x, y: r.y };
}, id);

const screenCenter = (page, id) => page.evaluate((nid) => {
  const r = document.querySelector(`g.node[data-id="${nid}"]`).getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, id);

const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

// Dois quadros: o último update de arrasto chega ao modelo no tick seguinte.
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function dragBy(page, id, dx, dy, { shift = false } = {}) {
  const c = await screenCenter(page, id);
  await page.mouse.move(c.x, c.y);
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.down();
  await page.mouse.move(c.x + dx, c.y + dy, { steps: 12 });
  // Posição onde vai ser solto (ainda preso ao cursor).
  await frames(page);
  const dropped = await modelPos(page, id);
  await page.mouse.up();
  if (shift) await page.keyboard.up('Shift');
  return dropped;
}

test.describe('fixar ao soltar', () => {
  test('Shift + arrasto fixa o nó onde caiu, e o pin sobrevive a uma edição da DSL', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, SCENE);
    await waitSettled(page);
    const dropped = await dragBy(page, 'a', 260, 160, { shift: true });
    await waitSettled(page);
    const settled = await modelPos(page, 'a');
    expect(dist(settled, dropped), `a saiu de onde caiu: ${JSON.stringify(dropped)} → ${JSON.stringify(settled)}`).toBeLessThan(1);

    // Edição da DSL (nó novo): o pin do usuário continua valendo.
    await setDSL(page, SCENE + 'd: { label: D, nodeLayers: [g] }\n');
    await waitSettled(page);
    const afterEdit = await modelPos(page, 'a');
    expect(dist(afterEdit, dropped), `a saiu do pin após a edição: ${JSON.stringify(afterEdit)}`).toBeLessThan(1);
  });

  test('sem Shift, soltar devolve o nó às forças (ele sai de onde caiu)', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, SCENE);
    await waitSettled(page);
    const dropped = await dragBy(page, 'a', 260, 160);
    await waitSettled(page);
    const settled = await modelPos(page, 'a');
    expect(dist(settled, dropped)).toBeGreaterThan(20);
  });

  test('toque longo (450 ms) antes de arrastar fixa o nó onde caiu', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, SCENE);
    await waitSettled(page);
    const c = await screenCenter(page, 'a');
    const touch = (type, x, y) => page.evaluate(({ type, x, y }) => {
      const target = type === 'pointerdown'
        ? document.querySelector('g.node[data-id="a"] .node-rect')
        : document.querySelector('svg#canvas');
      target.dispatchEvent(new PointerEvent(type, {
        pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1,
        clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true,
      }));
    }, { type, x, y });
    await touch('pointerdown', c.x, c.y);
    await expect(page.locator('svg#canvas.pin-armed')).toHaveCount(1, { timeout: 2000 });
    for (let i = 1; i <= 12; i++) await touch('pointermove', c.x + i * 20, c.y + i * 12);
    await frames(page);
    const dropped = await modelPos(page, 'a');
    await touch('pointerup', c.x + 240, c.y + 144);
    await waitSettled(page);
    const settled = await modelPos(page, 'a');
    expect(dist(settled, dropped), `a saiu de onde caiu: ${JSON.stringify(dropped)} → ${JSON.stringify(settled)}`).toBeLessThan(1);
  });
});
