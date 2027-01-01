import { test, expect } from '@playwright/test';
import { parse as parseYaml } from 'yaml';
import { CONFIG_TEXT } from '../src/dsl/config-default.js';
import { SCHEMA } from '../src/dsl/config-schema.js';
import { gotoFresh, setConfig } from './helpers.js';

test.describe('structured config editor', () => {
  test('default mode is structured (form) and shows mode switcher', async ({ page }) => {
    await gotoFresh(page);
    await page.click('#tab-config');
    await expect(page.locator('#config-form')).toBeVisible();
    await expect(page.locator('#config-editor')).toBeHidden();
    await expect(page.locator('#cfg-mode-form')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#cfg-mode-text')).toHaveAttribute('aria-pressed', 'false');
  });

  test('toggling mode switches between form and raw text', async ({ page }) => {
    await gotoFresh(page);
    await page.click('#tab-config');
    await page.click('#cfg-mode-text');
    await expect(page.locator('#config-editor')).toBeVisible();
    await expect(page.locator('#config-form')).toBeHidden();
    await page.click('#cfg-mode-form');
    await expect(page.locator('#config-form')).toBeVisible();
  });

  test('sem ter mudado nada, todas as chaves aparecem com o valor padrão', async ({ page }) => {
    await gotoFresh(page);
    await page.click('#tab-config');
    const text = await page.locator('#config-form').innerText();
    for (const { path } of SCHEMA.filter((s) => !s.optional)) expect(text).toContain(`"${path.at(-1)}": `);
    await expect(page.locator('.cfg-remove')).toHaveCount(0); // nada fora do padrão
    await page.click('#cfg-mode-text');
    await expect(page.locator('#config-editor')).toHaveValue(CONFIG_TEXT);
  });

  test('um bloco se recolhe com um toque, e continua assim depois de mudar uma chave de outro', async ({ page }) => {
    await gotoFresh(page);
    await page.click('#tab-config');
    const block = (name) => page.locator('.cfg-block', { has: page.locator('summary', { hasText: `"${name}"` }) });
    await expect(block('cost').locator('summary')).toContainText('quanto cada coisa custa');
    await expect(key(page, 'sideways')).toBeVisible();
    await block('cost').locator('summary').click();
    await expect(key(page, 'sideways')).toBeHidden();
    await key(page, 'avoidNodes').click();
    await page.locator('.cfg-popover .cfg-choice', { hasText: 'false' }).click();
    await page.locator('.cfg-popover button.primary').click();
    await expect(key(page, 'avoidNodes')).toHaveText('false');
    await expect(key(page, 'sideways')).toBeHidden();
  });

  test('lista de números: edita-se com vírgulas, e vai para o YAML como lista', async ({ page }) => {
    await gotoFresh(page);
    await page.click('#tab-config');
    await key(page, 'clearance').click();
    await page.locator('.cfg-popover input').fill('0.9, 0.5');
    await page.locator('.cfg-popover button.primary').click();
    await page.click('#cfg-mode-text');
    expect(parseYaml(await page.locator('#config-editor').inputValue()).router.clearance).toEqual([0.9, 0.5]);
  });

  test('sim ou não: o valor novo vai para o YAML, e os comentários ficam', async ({ page }) => {
    await gotoFresh(page);
    await page.click('#tab-config');
    await key(page, 'avoidNodes').click();
    await page.locator('.cfg-popover .cfg-choice', { hasText: 'false' }).click();
    await page.locator('.cfg-popover button.primary').click();
    await expect(page.locator('.cfg-popover')).toHaveCount(0);
    await expect(key(page, 'avoidNodes')).toHaveText('false');
    await page.click('#cfg-mode-text');
    await expect(page.locator('#config-editor')).toHaveValue(CONFIG_TEXT.replace('avoidNodes: true', 'avoidNodes: false'));
  });

  test('número: o campo tem o mínimo e o máximo', async ({ page }) => {
    await gotoFresh(page);
    await page.click('#tab-config');
    await key(page, 'damping').click();
    const inp = page.locator('.cfg-popover input[type="number"]');
    await expect(inp).toHaveAttribute('min', '0');
    await expect(inp).toHaveAttribute('max', '1');
    await inp.fill('0.5');
    await page.locator('.cfg-popover button.primary').click();
    await page.click('#cfg-mode-text');
    expect(parseYaml(await page.locator('#config-editor').inputValue()).live.damping).toBe(0.5);
  });

  test('comprimento (P8): o editor é o coeficiente de line e grava "n * line"', async ({ page }) => {
    await gotoFresh(page);
    await setConfig(page, `collision:\n  nodePad: 0.75 * line\n`);
    await page.click('#cfg-mode-form');
    await key(page, 'nodePad').click();
    const inp = page.locator('.cfg-popover .cfg-length input[type="number"]');
    await expect(inp).toHaveValue('0.75');
    await expect(page.locator('.cfg-popover .cfg-length')).toContainText('× line');
    await inp.fill('2');
    await page.locator('.cfg-popover button.primary').click();
    await page.click('#cfg-mode-text');
    expect(parseYaml(await page.locator('#config-editor').inputValue()).collision.nodePad).toBe('2 * line');
  });

  test('× devolve a chave ao padrão, e ela continua na config', async ({ page }) => {
    await gotoFresh(page);
    await setConfig(page, `live:\n  damping: 0.5\n  collisionK: 0.3\n`);
    await page.click('#cfg-mode-form');
    await expect(page.locator('.cfg-remove')).toHaveCount(2);
    await page.locator('.cfg-remove').first().click();
    await expect(key(page, 'damping')).toHaveText('0.82');
    await expect(page.locator('.cfg-remove')).toHaveCount(1);
    await page.click('#cfg-mode-text');
    expect(parseYaml(await page.locator('#config-editor').inputValue()).live).toMatchObject({ damping: 0.82, collisionK: 0.3 });
  });

  test('chave apagada no YAML: nada muda enquanto se digita; ao sair, volta com o padrão', async ({ page }) => {
    await gotoFresh(page);
    const mine = '# minha\nlive:\n  damping: 0.5\n';
    await setConfig(page, mine);
    const ta = page.locator('#config-editor');
    await expect(ta).toHaveValue(mine);
    await ta.blur();
    const text = await ta.inputValue();
    expect(text.startsWith(mine)).toBe(true);
    expect(parseYaml(text).collision.nodePad).toBe('1.5 * line');
  });

  test('com o YAML quebrado, o painel não mexe na config', async ({ page }) => {
    await gotoFresh(page);
    await setConfig(page, 'live: { broken: [unclosed');
    await page.click('#cfg-mode-form');
    await expect(page.locator('#config-form')).toContainText('tem um erro');
    await expect(page.locator('.cfg-chip')).toHaveCount(0);
    await page.click('#cfg-mode-text');
    await expect(page.locator('#config-editor')).toHaveValue('live: { broken: [unclosed');
  });
});

// O botão com o valor da chave `name` (o nome vem no texto logo antes dele).
function key(page, name) {
  return page.locator(`xpath=//*[@id="config-form"]//button[contains(@class,"cfg-chip")][preceding-sibling::text()[1][contains(., '"${name}": ')]]`);
}

test('no texto da Config, espaço, f, + e - são letras: a câmera não se mexe', async ({ page }) => {
  await gotoFresh(page);
  await page.click('#tab-config');
  await page.click('#cfg-mode-text');
  const ta = page.locator('#config-editor'), camera = () => page.locator('svg#canvas g.vp').getAttribute('transform');
  await page.locator('#zoom-in').click();
  const before = await camera();
  await ta.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('# f + - 0 fim');
  expect(await ta.inputValue()).toContain('# f + - 0 fim');
  expect(await camera()).toBe(before);
});
