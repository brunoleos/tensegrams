// Abrir e salvar (spec persistencia-e-arquivos). Os dois botões agem na aba aberta: ⤒
// mostra os exemplos do servidor e, no fim, o arquivo do aparelho; ⤓ baixa.

import { test, expect } from '@playwright/test';
import { gotoFresh, setDSL, setConfig, waitSettled, nodeBox } from './helpers.js';
import { writeFileSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let tmp;
test.beforeEach(() => { tmp = mkdtempSync(join(tmpdir(), 'tsg-io-')); });
test.afterEach(() => { try { rmSync(tmp, { recursive: true, force: true }); } catch { /* best effort */ } });

const saved = async (download) => { const file = join(tmp, 'baixado.yaml'); await download.saveAs(file); return readFileSync(file, 'utf8'); };
const state = (page, key) => page.evaluate((k) => window.__store__.state[k], key);
const item = (page, title) => page.locator('#open-dialog .open-item').filter({ has: page.locator('strong', { hasText: new RegExp(`^${title}$`) }) });
async function openExample(page, tab, title) {
  await page.click(tab);
  await page.click('#open-btn');
  await item(page, title).click();
  await expect(page.locator('#undo-bar')).toContainText(title);
  await waitSettled(page);
}
// A largura e a altura da cena, em unidades do diagrama.
const size = (page) => page.evaluate(() => { const b = window.__currentLayout__.bounds; return [Math.round(b.width), Math.round(b.height)]; });

test.describe('salvar', () => {
  test('a aba DSL baixa com o nome do diagrama', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, 'options:\n  title: Loja virtual\nconnections:\n  - [a, b]\n');
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save-btn').click()]);
    expect(download.suggestedFilename()).toBe('loja-virtual.yaml');
    expect(await saved(download)).toContain('[a, b]');
  });

  test('a aba Config baixa a configuração', async ({ page }) => {
    await gotoFresh(page);
    await setConfig(page, 'live:\n  damping: 0.5\n'); // deixa a aba Config aberta
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save-btn').click()]);
    expect(download.suggestedFilename()).toBe('quad-config.yaml');
    expect(await saved(download)).toContain('damping: 0.5');
  });
});

test.describe('abrir um exemplo', () => {
  test('a lista da aba DSL traz os diagramas, com título e descrição, e um toque carrega', async ({ page }) => {
    await gotoFresh(page);
    await page.click('#open-btn');
    await expect(page.locator('#open-title')).toHaveText('Abrir diagrama');
    await expect.poll(() => page.locator('#open-dialog .open-item').count()).toBeGreaterThanOrEqual(20);
    await expect(item(page, 'Loja virtual').locator('span')).toHaveText(/^Containers dentro de containers/);
    await item(page, 'Pedido de reembolso').click();
    await expect(page.locator('#open-dialog')).toBeHidden();
    await expect(page.locator('#editor')).toHaveValue(/title: Pedido de reembolso/);
    expect(await state(page, 'dsl')).toMatch(/title: Pedido de reembolso/);
    await expect(page.locator('svg#canvas g.node[data-id="a"]')).toHaveCount(0);
    await expect(page.locator('svg#canvas g.node').first()).toBeAttached();
  });

  test('a lista da aba Config traz as configurações', async ({ page }) => {
    await gotoFresh(page);
    await openExample(page, '#tab-config', 'Curvo');
    await expect(page.locator('#open-title')).toHaveText('Abrir configuração');
    await expect(page.locator('#router-select')).toHaveValue('curved');
    // o que falta no arquivo entra com o padrão
    expect(await state(page, 'config')).toMatch(/nodePad: 1\.5 \* line/);
  });

  test('arruma do zero: a ida e volta entre configurações dá a mesma cena', async ({ page }) => {
    test.slow(); // quatro arranjos inteiros
    await gotoFresh(page);
    await openExample(page, '#tab-dsl', 'Pedido de reembolso');
    const before = await size(page);
    await openExample(page, '#tab-config', 'Arejada');
    expect(await size(page)).not.toEqual(before);
    await openExample(page, '#tab-config', 'Padrão');
    expect(await size(page)).toEqual(before);
  });

  test('Esc fecha a lista, e só ela: o container continua aberto', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, 'connections:\n  - [a, b]\na: { parent: caixa }\nb: { parent: caixa }\n');
    await page.evaluate(() => window.__store__.setFocusedContainer('caixa'));
    await page.click('#open-btn');
    await expect(page.locator('#open-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#open-dialog')).toBeHidden();
    expect((await state(page, 'viewState')).focusedContainer).toBe('caixa');
  });

  test('sem a lista do servidor, ainda dá para escolher um arquivo do aparelho', async ({ page }) => {
    await page.route('**/exemplos/**', (r) => r.fulfill({ status: 404, body: '' }));
    await gotoFresh(page);
    await page.click('#open-btn');
    await expect(page.locator('#open-dialog [role="status"]')).toHaveText(/não chegaram do servidor/);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#open-dialog [data-device]').click()]);
    expect(chooser.isMultiple()).toBe(false);
  });
});

test.describe('desfazer', () => {
  test('devolve o texto e cada nó para perto de onde estava', async ({ page }) => {
    await gotoFresh(page);
    const dsl = await state(page, 'dsl'), box = await page.locator('g.node[data-id="d"] .node-rect').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 160, box.y + 90, { steps: 6 });
    await page.mouse.up();
    await waitSettled(page);
    const was = await nodeBox(page, 'd');
    await openExample(page, '#tab-dsl', 'Loja virtual');
    await page.locator('#undo-bar .undo').click();
    await expect(page.locator('#undo-bar')).toBeHidden();
    await expect(page.locator('#editor')).toHaveValue(dsl);
    await expect(page.locator('g.node[data-id="d"]')).toBeAttached();
    await waitSettled(page);
    const now = await nodeBox(page, 'd');
    expect(Math.hypot(now.x - was.x, now.y - was.y)).toBeLessThan(5);
  });

  test('some quando se edita o que abriu', async ({ page }) => {
    await gotoFresh(page);
    await openExample(page, '#tab-dsl', 'Loja virtual');
    await setDSL(page, 'connections:\n  - [a, b]\n');
    await expect(page.locator('#undo-bar')).toBeHidden();
  });
});

test.describe('abrir um arquivo do aparelho', () => {
  test('uma descrição: store, editor e desenho mostram a nova', async ({ page }) => {
    await gotoFresh(page);
    const dsl = 'connections:\n  - [imp, target]\n', file = join(tmp, 'meu.yaml');
    writeFileSync(file, dsl);
    await page.click('#tab-dsl');
    await page.setInputFiles('#open-file', file);
    await expect.poll(() => state(page, 'dsl')).toBe(dsl);
    await expect(page.locator('#editor')).toHaveValue(dsl);
    await expect(page.locator('svg#canvas g.node[data-id="imp"]')).toBeAttached();
    await expect(page.locator('#undo-bar')).toContainText('meu.yaml');
  });

  test('uma configuração parcial: o painel se atualiza, e o resto entra com o padrão', async ({ page }) => {
    await gotoFresh(page);
    const file = join(tmp, 'minha-config.yaml');
    writeFileSync(file, 'live:\n  damping: 0.7\n');
    await page.click('#tab-config'); // o painel estruturado é o padrão
    await page.setInputFiles('#open-file', file);
    await expect.poll(() => state(page, 'config')).toMatch(/^live:\n  damping: 0\.7\n[\s\S]*nodePad: 1\.5 \* line/);
    await expect(page.locator('#config-form')).toContainText('router');
  });

  test('um YAML inválido mostra o erro, e o app continua', async ({ page }) => {
    await gotoFresh(page);
    const file = join(tmp, 'quebrado.yaml');
    writeFileSync(file, '- isto não é um mapa\n');
    await page.click('#tab-dsl');
    await page.setInputFiles('#open-file', file);
    await expect(page.locator('#errors')).toContainText(/.+/);
    await expect(page.locator('svg#canvas')).toBeAttached();
  });
});
