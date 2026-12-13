// Escala aninhada (ESPECIFICACAO P10, REQUISITOS F-0022): um container com
// filhos é um subdiagrama com escala própria.
import { test, expect } from '@playwright/test';
import { gotoFresh, setDSL, waitSettled, fitAndWait } from './helpers.js';

const DSL = `
connections:
  - [fora, a]
  - [a, b]
  - [b, c]
  - [c, d]

fora: { label: Fora, size: [9 * line, 3 * line] }
caixa: { label: Caixa, size: [16 * line, 12.5 * line] }
a: { parent: caixa, label: A, size: [9 * line, 3 * line] }
b: { parent: caixa, label: B, size: [9 * line, 3 * line] }
c: { parent: caixa, label: C, size: [9 * line, 3 * line] }
d: { parent: caixa, label: D, size: [9 * line, 3 * line] }
`;

const box = (page, id) => page.locator(`g.node[data-id="${id}"] > .node-rect`).boundingBox();

async function open(page, viewport) {
  await gotoFresh(page);
  await setDSL(page, DSL);
  if (viewport && viewport.width < 760) await page.click('#editor-toggle');
  await waitSettled(page);
  await fitAndWait(page, 'caixa');
}

test.describe('escala aninhada', () => {
  test('filhos ficam dentro do container, menores que um nó igual de fora', async ({ page, viewport }) => {
    await open(page, viewport);
    const fora = await box(page, 'fora'), caixa = await box(page, 'caixa');
    for (const id of ['a', 'b', 'c', 'd']) {
      const r = await box(page, id);
      // mesmo tamanho declarado, escala menor
      expect(r.width).toBeLessThan(fora.width * 0.95);
      expect(r.width / r.height).toBeCloseTo(fora.width / fora.height, 1);
      expect(r.x).toBeGreaterThanOrEqual(caixa.x - 0.5);
      expect(r.y).toBeGreaterThanOrEqual(caixa.y - 0.5);
      expect(r.x + r.width).toBeLessThanOrEqual(caixa.x + caixa.width + 0.5);
      expect(r.y + r.height).toBeLessThanOrEqual(caixa.y + caixa.height + 0.5);
    }
    // o container tem o tamanho declarado, na mesma escala do nó de fora
    expect(caixa.width / fora.width).toBeCloseTo(16 / 9, 1);
  });

  test('arrastar um filho não move o container nem o nó de fora', async ({ page, viewport }) => {
    await open(page, viewport);
    const fora0 = await box(page, 'fora'), caixa0 = await box(page, 'caixa'), a0 = await box(page, 'a');
    const cx = a0.x + a0.width / 2, cy = a0.y + a0.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 20, cy + 14, { steps: 6 });
    // durante o arrasto o nó acompanha o cursor (enquadramento congelado)
    const mid = await box(page, 'a');
    expect(mid.x + mid.width / 2).toBeCloseTo(cx + 20, 0);
    expect(mid.y + mid.height / 2).toBeCloseTo(cy + 14, 0);
    await page.mouse.up();
    await waitSettled(page);
    const fora1 = await box(page, 'fora'), caixa1 = await box(page, 'caixa');
    for (const k of ['x', 'y', 'width', 'height']) {
      expect(fora1[k]).toBeCloseTo(fora0[k], 0);
      expect(caixa1[k]).toBeCloseTo(caixa0[k], 0);
    }
  });

  test('arrastar o container leva o conteúdo junto', async ({ page, viewport }) => {
    await open(page, viewport);
    const caixa0 = await box(page, 'caixa'), a0 = await box(page, 'a');
    // pega pela folga esquerda, longe dos filhos e do cabeçalho
    const px = caixa0.x + caixa0.width * 0.04, py = caixa0.y + caixa0.height * 0.5;
    await page.mouse.move(px, py);
    await page.mouse.down();
    await page.mouse.move(px + 30, py + 20, { steps: 6 });
    const caixa1 = await box(page, 'caixa'), a1 = await box(page, 'a');
    await page.mouse.up();
    expect(caixa1.x - caixa0.x).toBeCloseTo(30, 0);
    expect(caixa1.y - caixa0.y).toBeCloseTo(20, 0);
    // o filho se desloca o mesmo que o container
    expect(a1.x - a0.x).toBeCloseTo(caixa1.x - caixa0.x, 0);
    expect(a1.y - a0.y).toBeCloseTo(caixa1.y - caixa0.y, 0);
  });

  test('texto pequeno demais na tela some; o título do container fica', async ({ page, viewport }) => {
    await open(page, viewport);
    // afasta até o conteúdo do container ficar ilegível
    const caixa = await box(page, 'caixa');
    await page.mouse.move(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
    const far = () => page.evaluate(() => document.querySelector('g.node[data-id="a"]').classList.contains('lod-far'));
    for (let i = 0; i < 40 && !(await far()); i++) {
      await page.mouse.wheel(0, 120);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
    }
    expect(await far()).toBe(true);
    const shown = (id) => page.evaluate((id) => getComputedStyle(document.querySelector(`g.node[data-id="${id}"] > .node-label`)).display !== 'none', id);
    expect(await shown('a')).toBe(false);
    expect(await shown('caixa')).toBe(true);
    // o nó de fora, maior na tela, ainda não chegou lá
    expect(await page.evaluate(() => document.querySelector('g.node[data-id="fora"]').classList.contains('lod-far'))).toBe(false);
  });
});
