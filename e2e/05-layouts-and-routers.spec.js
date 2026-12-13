import { test, expect } from '@playwright/test';
import { gotoFresh, setDSL, setConfig, waitSettled, selectRouter, nodeBox } from './helpers.js';

test.describe('layouts × routers', () => {
  test('orthogonal renders an edge path for every edge', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, `
connections:
  - [a, b]
  - [b, c]

a: { label: A }
b: { label: B }
c: { label: C }
`);
    await expect(page.locator('g.edges .edge-path')).toHaveCount(2);
    const d = await page.locator('g.edges .edge-path').first().getAttribute('d');
    expect(d).toMatch(/^M/);
    expect(d.length).toBeGreaterThan(8);
  });

  // Não há posição absoluta: fixar é em relação a outro nó (ponto rígido
  // ancorado). b fica exatamente a (24, 10,5) linhas de a (linha = 16).
  test('ponto rígido ancorado num nó mantém a posição relativa', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, `
a:
  label: A
b:
  label: B
  region: { shape: point, x: 24 * line, y: 10.5 * line, anchor: a, k: rigid }
`);
    await waitSettled(page);
    // Refit so both far-apart pins are inside the viewport (off-screen
    // nodes are culled from the DOM).
    await page.click('#fit');
    await page.waitForTimeout(120);
    const a = await nodeBox(page, 'a');
    const b = await nodeBox(page, 'b');
    expect(b.x - a.x).toBeCloseTo(24 * 16, 1);
    expect(b.y - a.y).toBeCloseTo(10.5 * 16, 1);
  });

  test('live layout settles without rectangle overlap when nodes share a collision layer', async ({ page }) => {
    await gotoFresh(page);
    await waitSettled(page);
    await setDSL(page, `
connections:
  - [hub, client1]
  - [hub, client2]
  - [hub, client3]
  - [hub, worker]
  - [worker, service]
  - [service, queue]

hub:
  label: Hub
client1: { label: Client A }
client2: { label: Client B }
client3: { label: Client C }
worker:  { label: Worker }
service: { label: Service }
queue:   { label: Queue }
`);
    // Espera o motor assentar (antes: espera fixa de 2,5 s).
    await waitSettled(page);
    const overlap = await page.evaluate(() => {
      const boxes = Array.from(document.querySelectorAll('g.node[data-kind="leaf"]')).map(el => {
        const tr = el.getAttribute('transform') || '';
        const m = tr.match(/translate\(([-\d.]+)\s+([-\d.]+)\)/);
        const r = el.querySelector('.node-rect');
        return {
          id: el.dataset.id,
          x: m ? Number(m[1]) : 0,
          y: m ? Number(m[2]) : 0,
          w: Number(r.getAttribute('width')),
          h: Number(r.getAttribute('height')),
        };
      });
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          if (!(a.x + a.w <= b.x || b.x + b.w <= a.x ||
                a.y + a.h <= b.y || b.y + b.h <= a.y)) {
            return [a.id, b.id];
          }
        }
      }
      return null;
    });
    expect(overlap).toBeNull();
  });

  for (const routerId of ['straight', 'orthogonal', 'curved']) {
    test(`router ${routerId} produces a path for every edge`, async ({ page }) => {
      await gotoFresh(page);
      await selectRouter(page, routerId);
      await setDSL(page, `
connections:
  - [a, b]
  - [b, c]
  - [a, c]

a: { label: A }
b: { label: B }
c: { label: C }
`);
      await expect(page.locator('g.edges .edge-path')).toHaveCount(3);
      const ds = await page.locator('g.edges .edge-path').evaluateAll(els =>
        els.map(e => e.getAttribute('d')));
      for (const d of ds) {
        expect(d, `router ${routerId} should produce non-empty d`).toBeTruthy();
        expect(d.length).toBeGreaterThan(8);
      }
    });
  }

  test('router.cornerRadius arredonda as dobras do ortogonal (REQUISITOS F-0003 A4)', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, `
connections:
  - [a, b]
a: { label: A }
b: { label: B, region: { shape: point, x: 19 * line, y: 10 * line, anchor: a, k: rigid } }
`);
    await selectRouter(page, 'orthogonal');
    await waitSettled(page);
    const d0 = await page.locator('g.edges .edge-path').first().getAttribute('d');
    expect(d0).not.toContain('Q');
    await setConfig(page, 'router:\n  cornerRadius: 0.5 * line\n');
    await waitSettled(page);
    const d1 = await page.locator('g.edges .edge-path').first().getAttribute('d');
    expect(d1).toContain('Q');
  });

  test('o estilo curvo desenha uma curva, não uma reta (REQUISITOS F-0003 A3)', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, `
connections:
  - [a, b]
a: { label: A }
b: { label: B, region: { shape: point, x: 19 * line, y: 10 * line, anchor: a, k: rigid } }
`);
    await selectRouter(page, 'curved');
    await waitSettled(page);
    const pts = await page.evaluate(() => window.__currentLayout__.routedEdges.values().next().value.points);
    const [p0, c1, , p3] = pts;
    const cross = (b, c) => (b.x - p0.x) * (c.y - p0.y) - (b.y - p0.y) * (c.x - p0.x);
    expect(Math.abs(cross(p3, c1))).toBeGreaterThan(1);
  });
});

