// Medidas sem pixels no app (spec medidas, P8): tamanho automático pelo
// texto, variáveis, referências entre nós, border e thickness.
import { test, expect } from '@playwright/test';
import { gotoFresh, setDSL, waitSettled } from './helpers.js';

const SRC = `
vars:
  col: 12 * line
connections:
  - [curto, longo]
  - [longo, fixo]
curto: { label: A }
longo: { label: Serviço de conciliação de pagamentos internacionais }
fixo:  { size: [col, 4 * line], border: 3 }
igual: { size: [longo.width, auto] }
duas:  { label: "primeira linha\\nsegunda linha" }
? [curto, longo]
: { thickness: 4 }
`;

async function load(page) {
  await gotoFresh(page);
  await setDSL(page, SRC);
  await waitSettled(page);
}
const rectOf = (page, id) => page.evaluate((id) => {
  const r = window.__currentLayout__.positions.get(id);
  return { width: r.width, height: r.height };
}, id);

test('nó sem size se ajusta ao texto; rótulo curto fica no mínimo', async ({ page }) => {
  await load(page);
  const curto = await rectOf(page, 'curto');
  const longo = await rectOf(page, 'longo');
  expect(curto).toEqual({ width: 144, height: 48 }); // 9 × 3 linhas
  expect(longo.width).toBeGreaterThan(300);
  expect(longo.height).toBe(48);
  // O texto desenhado cabe dentro do nó, com margem dos dois lados.
  const fit = await page.evaluate(() => {
    const el = document.querySelector('g.node[data-id="longo"]');
    const t = el.querySelector('.node-label').getBBox();
    const r = el.querySelector('.node-rect').getBBox();
    return { left: t.x - r.x, right: (r.x + r.width) - (t.x + t.width) };
  });
  expect(fit.left).toBeGreaterThanOrEqual(8);
  expect(fit.right).toBeGreaterThanOrEqual(8);
  // A largura vem da fonte real do navegador (não da tabela de fora dele):
  // texto medido num canvas + uma linha de margem de cada lado, par.
  const expected = await page.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = '500 13px -apple-system, "Segoe UI", Roboto, sans-serif';
    const w = ctx.measureText('Serviço de conciliação de pagamentos internacionais').width;
    return Math.ceil((w + 32) / 2) * 2;
  });
  expect(longo.width).toBe(expected);
});

test('variáveis, line e referência ao tamanho de outro nó', async ({ page }) => {
  await load(page);
  expect(await rectOf(page, 'fixo')).toEqual({ width: 192, height: 64 });
  const longo = await rectOf(page, 'longo');
  expect(await rectOf(page, 'igual')).toEqual({ width: longo.width, height: 48 });
});

test('rótulo de duas linhas: nó mais alto, uma linha de texto por linha', async ({ page }) => {
  await load(page);
  expect((await rectOf(page, 'duas')).height).toBe(64);
  await expect(page.locator('g.node[data-id="duas"] .node-label tspan')).toHaveCount(2);
  const inside = await page.evaluate(() => {
    const el = document.querySelector('g.node[data-id="duas"]');
    const t = el.querySelector('.node-label').getBBox();
    const r = el.querySelector('.node-rect').getBBox();
    return t.y >= r.y && t.y + t.height <= r.y + r.height;
  });
  expect(inside).toBe(true);
});

test('border e thickness mudam a espessura desenhada; o padrão é 1 e 1,5', async ({ page }) => {
  await load(page);
  const sw = (sel) => page.evaluate((sel) => parseFloat(getComputedStyle(document.querySelector(sel)).strokeWidth), sel);
  expect(await sw('g.node[data-id="fixo"] .node-rect')).toBe(3);
  expect(await sw('g.node[data-id="curto"] .node-rect')).toBe(1);
  expect(await sw('g.edge[data-source="curto"][data-target="longo"] path.edge-path')).toBe(4);
  expect(await sw('g.edge[data-source="longo"][data-target="fixo"] path.edge-path')).toBe(1.5);
});

test('medida inválida vira aviso e não derruba o diagrama', async ({ page }) => {
  await gotoFresh(page);
  await setDSL(page, 'a: { size: [b.width, 2.5 * line] }\nb: { size: [a.width, 2.5 * line] }\n');
  await waitSettled(page);
  await expect(page.locator('g.node[data-kind="leaf"]')).toHaveCount(2);
  await expect(page.locator('#errors')).toContainText(/ciclo de tamanhos/);
});
