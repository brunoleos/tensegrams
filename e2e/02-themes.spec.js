import { test, expect } from '@playwright/test';
import { gotoFresh } from './helpers.js';

test.describe('themes', () => {
  for (const theme of ['light', 'sepia', 'contrast', 'dark']) {
    test(`switches to ${theme} via the selector`, async ({ page }) => {
      await gotoFresh(page);
      const bgOf = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      const darkBg = await bgOf(); // tema padrão: dark
      await page.locator('#theme-select').selectOption(theme);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      // A paleta muda de fato (antes: expect(bg).toBeTruthy(), sempre verdadeiro).
      const bg = await bgOf();
      if (theme === 'dark') expect(bg).toBe(darkBg);
      else expect(bg, `${theme} deveria trocar o fundo`).not.toBe(darkBg);
    });
  }

  test('persists theme across reload', async ({ page }) => {
    await gotoFresh(page);
    await page.locator('#theme-select').selectOption('contrast');
    await page.reload();
    await page.waitForSelector('svg#canvas g.nodes', { state: 'attached' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'contrast');
    await expect(page.locator('#theme-select')).toHaveValue('contrast');
  });
});
