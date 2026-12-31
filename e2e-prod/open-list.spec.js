// O site publicado entrega os exemplos e o índice deles, que só o build monta
// (scripts/build-dist.js). O resto de abrir e salvar é de e2e/20-open-save.spec.js.
import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'https://brunoleos.github.io/tensegrams/';

test('a lista de abrir traz os exemplos, e um toque carrega', async ({ page }) => {
  await page.goto(BASE_URL);
  await page.waitForSelector('html[data-layout="settled"]', { timeout: 20_000 });
  await page.click('#open-btn');
  await page.locator('#open-dialog .open-item', { hasText: 'Pedido de reembolso' }).click();
  await expect(page.locator('#editor')).toHaveValue(/title: Pedido de reembolso/);
});
