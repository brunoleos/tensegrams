// Aviso de regras que não puderam valer juntas (spec
// precedencia): quando o motor assenta, a barra de
// diagnóstico mostra, como aviso (⚠), cada regra que ficou de fora.

import { test, expect } from '@playwright/test';
import { gotoFresh, setDSL, waitSettled } from './helpers.js';

// Toda regra se apoia num elemento (P7): os pontos ficam presos ao nó O.
// x e y em linhas de texto (P8).
const point = (x, y) => `{ shape: point, x: ${x} * line, y: ${y - 25} * line, anchor: o, k: rigid }`;

test.describe('conflito de regras', () => {
  test('duas regiões rígidas sem ponto em comum avisam', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, `
regions:
  p: ${point(0, 0)}
  q: ${point(25, 0)}
  r: ${point(0, 18)}
connections:
  - [a, b]
a: { label: A, region: [p, q] }
b: { label: B, region: r }
o: { label: O }
`);
    await waitSettled(page);
    const bar = page.locator('#errors');
    await expect(bar).toContainText('"a": as regiões rígidas p, q não têm ponto em comum; vale a declarada por último (q)');
    await expect(bar).toHaveClass(/has-warnings/);
    await expect(bar).not.toHaveClass(/has-errors/);
  });

  test('duas regiões rígidas no mesmo lugar: os nós ficam lado a lado, e a barra avisa', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, `
regions:
  p: ${point(0, 0)}
  q: ${point(0, 0)}
connections:
  - [a, b]
a: { label: A, region: p }
b: { label: B, region: q }
o: { label: O }
`);
    await waitSettled(page);
    await expect(page.locator('#errors')).toContainText('"a": a região rígida p não pôde valer');
    const [a, b] = await Promise.all(['a', 'b'].map((id) => page.locator(`g.node[data-id="${id}"]`).boundingBox()));
    expect(a.y + a.height <= b.y || b.y + b.height <= a.y || a.x + a.width <= b.x || b.x + b.width <= a.x).toBe(true);
  });

  test('corrigir a descrição tira o aviso', async ({ page }) => {
    await gotoFresh(page);
    const src = (qx) => `
regions:
  p: ${point(0, 0)}
  q: ${point(qx, 0)}
connections:
  - [a, b]
a: { label: A, region: p }
b: { label: B, region: q }
o: { label: O }
`;
    await setDSL(page, src(0));
    await waitSettled(page);
    const bar = page.locator('#errors');
    await expect(bar).toContainText('não pôde valer');
    await setDSL(page, src(25));
    await waitSettled(page);
    await expect(bar).not.toContainText('não pôde valer');
    await expect(bar).not.toHaveClass(/has-warnings/);
  });

  test('o aviso ao assentar não apaga o erro de um YAML quebrado no meio do caminho', async ({ page }) => {
    await gotoFresh(page);
    // Cena grande o bastante para o motor ainda estar andando quando o
    // YAML quebra.
    const ids = Array.from({ length: 40 }, (_, i) => `n${i}`);
    const chain = ids.slice(1).map((id, i) => `  - [${ids[i]}, ${id}]`).join('\n');
    const body = ids.map((id) => `${id}: { label: ${id.toUpperCase()} }`).join('\n');
    await setDSL(page, `connections:\n${chain}\n${body}\n`);
    await setDSL(page, `connections:\n${chain}\n${body}\nx: { label: [X\n`);
    await waitSettled(page);
    const bar = page.locator('#errors');
    await expect(bar).toHaveClass(/has-errors/);
    await expect(bar).toContainText(/YAML inválido/);
  });
});

test('o aviso do motor chega à barra: uma região sem onde se apoiar', async ({ page }) => {
  await gotoFresh(page);
  await setDSL(page, 'regions:\n  z: { shape: point, x: 9 * line, anchor: { layer: nenhuma } }\nconnections:\n  - [a, b]\nb: { region: z }\n');
  await waitSettled(page);
  await expect(page.locator('#errors')).toContainText('a camada "nenhuma" não tem nós');
});
