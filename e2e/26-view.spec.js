// Zoom sem porcentagem (spec navegacao) e detalhe do nó só de perto (spec nos).
import { test, expect } from '@playwright/test';
import { gotoFresh, setDSL, waitSettled, fitAndWait } from './helpers.js';

const DSL = `
connections:
  - [fora, a]
  - [a, b]

fora: { label: Fora, size: [9 * line, 3 * line], detail: "só de perto" }
caixa: { label: Caixa de dentro, size: [16 * line, 12.5 * line] }
a: { parent: caixa, label: A, size: [9 * line, 3 * line] }
b: { parent: caixa, label: B, size: [9 * line, 3 * line] }
c: { parent: caixa, label: C, size: [9 * line, 3 * line] }
d: { parent: caixa, label: D, size: [9 * line, 3 * line] }
`;

const box = (page, id) => page.locator(`g.node[data-id="${id}"] > .node-rect`).boundingBox();
const zoom = (page) => page.evaluate(() => Number(document.getElementById('view-location').dataset.zoom));
const frame = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));

async function open(page, viewport, dsl = DSL, id = 'caixa') {
  await gotoFresh(page);
  await setDSL(page, dsl);
  if (viewport && viewport.width < 760) await page.click('#editor-toggle');
  await waitSettled(page);
  await fitAndWait(page, id);
}

// Aproxima com a roda, com o cursor no centro de `id`, até `done()`.
async function wheelInOn(page, id, done, max = 60) {
  for (let i = 0; i < max && !(await done()); i++) {
    const r = await box(page, id);
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await page.mouse.wheel(0, -120);
    await frame(page);
  }
}

test.describe('zoom sem porcentagem', () => {
  test('o HUD diz onde a câmera está, não um número', async ({ page, viewport }) => {
    await open(page, viewport);
    await expect(page.locator('#view-location')).toHaveText('Tudo');
    await expect(page.locator('#hud')).not.toContainText('%');
    // aproxima do container até ele dominar a tela
    const here = () => page.locator('#view-location').textContent();
    await wheelInOn(page, 'caixa', async () => (await here()) !== 'Tudo');
    await expect(page.locator('#view-location')).toHaveText('Caixa de dentro');
    await expect(page.locator('#hud')).not.toContainText('%');
  });

  test('Ajustar não amplia uma cena pequena além do tamanho de leitura', async ({ page, viewport }) => {
    await open(page, viewport, 'so: { label: Só, size: [9 * line, 3 * line] }\n', 'so');
    expect(await zoom(page)).toBe(1);
    const r = await box(page, 'so');
    // a caixa medida inclui a borda (1 unidade)
    expect(Math.abs(r.width - 145)).toBeLessThan(0.5);
    expect(Math.abs(r.height - 49)).toBeLessThan(0.5);
  });

  test('Tamanho de leitura: dentro de um container, o conteúdo fica no tamanho natural', async ({ page, viewport }) => {
    await open(page, viewport);
    const a0 = await box(page, 'a');
    expect(a0.width).toBeLessThan(130); // reduzido para caber no container
    const here = () => page.locator('#view-location').textContent();
    await wheelInOn(page, 'caixa', async () => (await here()) !== 'Tudo');
    await page.click('#zoom-read');
    await frame(page);
    const a1 = await box(page, 'a');
    // a caixa medida inclui a borda (1 unidade)
    expect(Math.abs(a1.width - 145)).toBeLessThan(0.5);
    expect(Math.abs(a1.height - 49)).toBeLessThan(0.5);
    // na cena inteira, o tamanho de leitura é o do diagrama de cima
    await fitAndWait(page, 'caixa');
    await page.click('#zoom-read');
    await frame(page);
    expect(await zoom(page)).toBeCloseTo(1, 9);
  });

  test('Ajustar com seleção enquadra o elemento selecionado, no tamanho de leitura dele', async ({ page, viewport }) => {
    await open(page, viewport);
    const svg = await page.locator('#canvas').boundingBox();
    // seleciona A (dentro do container, numa escala menor)
    const a0 = await box(page, 'a');
    await page.mouse.click(a0.x + a0.width / 2, a0.y + a0.height / 2);
    await expect(page.locator('g.node[data-id="a"]')).toHaveClass(/selected/);
    await fitAndWait(page, 'a');
    // Esc tira a seleção sem mexer na câmera; medida sem o contorno mais
    // grosso do selecionado
    await page.keyboard.press('Escape');
    await expect(page.locator('g.node[data-id="a"]')).not.toHaveClass(/selected/);
    await frame(page);
    const a1 = await box(page, 'a');
    // no tamanho natural (a caixa medida inclui a borda) e no centro da tela
    expect(Math.abs(a1.width - 145)).toBeLessThan(0.5);
    expect(Math.abs(a1.height - 49)).toBeLessThan(0.5);
    expect(Math.abs(a1.x + a1.width / 2 - (svg.x + svg.width / 2))).toBeLessThan(2);
    expect(Math.abs(a1.y + a1.height / 2 - (svg.y + svg.height / 2))).toBeLessThan(2);
    // sem seleção, Ajustar volta a enquadrar a cena inteira
    await fitAndWait(page, 'a');
    const a2 = await box(page, 'a');
    expect(a2.width).toBeLessThan(130);
    await expect(page.locator('#view-location')).toHaveText('Tudo');
  });

  test('dá para aproximar além de 8× quando há subdiagrama', async ({ page, viewport }) => {
    await open(page, viewport);
    const a = await box(page, 'a'), fora = await box(page, 'fora');
    const inner = a.width / fora.width; // escala do subdiagrama
    await wheelInOn(page, 'a', async () => false, 80);
    const z = await zoom(page);
    expect(z).toBeGreaterThan(8);
    expect(z).toBeCloseTo(8 / inner, 0);
  });
});

test.describe('detail: texto extra do nó, só de perto', () => {
  const shown = (page) => page.evaluate(() => getComputedStyle(document.querySelector('g.node[data-id="fora"] > .node-detail')).display !== 'none');

  test('escondido na cena inteira; aparece ao aproximar; o nó não muda de tamanho', async ({ page, viewport }) => {
    await open(page, viewport);
    await expect(page.locator('g.node[data-id="fora"] > .node-detail')).toHaveText('só de perto');
    expect(await shown(page)).toBe(false);
    const size = () => page.evaluate(() => {
      const r = document.querySelector('g.node[data-id="fora"] > .node-rect');
      return [r.getAttribute('width'), r.getAttribute('height')];
    });
    const before = await size();
    await wheelInOn(page, 'fora', () => shown(page));
    expect(await shown(page)).toBe(true);
    expect(await zoom(page)).toBeGreaterThanOrEqual(2.5);
    expect(await size()).toEqual(before);
    // o detalhe fica dentro do nó
    const n = await box(page, 'fora');
    const d = await page.locator('g.node[data-id="fora"] > .node-detail').boundingBox();
    expect(d.x).toBeGreaterThanOrEqual(n.x);
    expect(d.x + d.width).toBeLessThanOrEqual(n.x + n.width);
    expect(d.y + d.height).toBeLessThanOrEqual(n.y + n.height + 0.5);
  });
});

test('a tecla 0 põe a câmera no tamanho de leitura, sem erro', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await gotoFresh(page);
  await page.locator('#zoom-in').click();
  await page.locator('#zoom-in').click();
  await page.keyboard.press('0');
  await expect.poll(() => page.locator('#view-location').getAttribute('data-zoom')).toBe('1');
  expect(errors).toEqual([]);
});
