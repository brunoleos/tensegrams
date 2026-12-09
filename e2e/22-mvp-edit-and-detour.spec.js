// Critérios do MVP no app (REQUISITOS M3, M4): editar mexe pouco no resto;
// arestas desviam de nós que não são suas pontas, por padrão, inclusive com o
// diagrama em movimento (arrasto).
import { test, expect } from '@playwright/test';
import { gotoFresh, setDSL, waitSettled, selectRouter, fitAndWait } from './helpers.js';

const positionsOf = (page) => page.evaluate(() => {
  const out = {};
  for (const [id, r] of window.__currentLayout__.positions) out[id] = { x: r.x, y: r.y, width: r.width, height: r.height };
  return out;
});

// Algum trecho da aresta passa pelo interior do rect do nó? (amostrado)
const edgeCrossesNode = (page, source, target, nodeId) => page.evaluate(({ source, target, nodeId }) => {
  const ir = window.__currentIR__, layout = window.__currentLayout__;
  const e = ir.edges.find((x) => (x.source === source && x.target === target) || (x.source === target && x.target === source));
  const pts = layout.routedEdges.get(e.id).points;
  const r = layout.positions.get(nodeId);
  for (let i = 0; i + 1 < pts.length; i++) {
    for (let k = 0; k <= 40; k++) {
      const t = k / 40, x = pts[i].x + (pts[i + 1].x - pts[i].x) * t, y = pts[i].y + (pts[i + 1].y - pts[i].y) * t;
      if (x > r.x + 0.5 && x < r.x + r.width - 0.5 && y > r.y + 0.5 && y < r.y + r.height - 0.5) return { pts, r };
    }
  }
  return null;
}, { source, target, nodeId });

test.describe('M3 — editar mexe pouco no resto', () => {
  test('acrescentar um nó ao exemplo containers desloca os existentes em menos de 25 px', async ({ page }) => {
    await gotoFresh(page);
    const src = await page.evaluate(() => window.__examples__.containers);
    await setDSL(page, src);
    await waitSettled(page);
    const before = await positionsOf(page);
    await setDSL(page, src + '\nzz_new: { label: Z }\n');
    await waitSettled(page);
    const after = await positionsOf(page);
    let worst = 0, who = '';
    for (const [id, p] of Object.entries(before)) {
      const q = after[id];
      if (!q) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d > worst) { worst = d; who = id; }
    }
    expect(after.zz_new, 'o nó novo entrou').toBeTruthy();
    expect(worst, `${who} andou ${worst.toFixed(1)} px`).toBeLessThan(25);
  });
});

const ALIGNED = `
connections:
  - [a, b]
a: { label: A, region: { shape: point, x: 70, y: 24, k: rigid } }
m: { label: M, region: { shape: point, x: 270, y: 24, k: rigid } }
b: { label: B, region: { shape: point, x: 470, y: 24, k: rigid } }
`;

test.describe('M4 — arestas desviam de nós, por padrão', () => {
  test('roteador reto: a aresta a–b contorna m (nenhum nó declara layer)', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, ALIGNED);
    await selectRouter(page, 'straight');
    await waitSettled(page);
    const hit = await edgeCrossesNode(page, 'a', 'b', 'm');
    expect(hit, JSON.stringify(hit)).toBeNull();
  });

  // Regressão: enforcePerpendicularLegs desfazia o desvio do A* no ortogonal
  // e a aresta atravessava m.
  test('roteador ortogonal (padrão): a aresta a–b contorna m', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, ALIGNED);
    await waitSettled(page);
    const hit = await edgeCrossesNode(page, 'a', 'b', 'm');
    expect(hit, JSON.stringify(hit)).toBeNull();
  });

  test('com o diagrama em movimento: arrastar um nó para cima da aresta já a desvia, antes de assentar', async ({ page }) => {
    await gotoFresh(page);
    await setDSL(page, `
connections:
  - [a, b]
a: { label: A, region: { shape: point, x: 70, y: 24, k: rigid } }
b: { label: B, region: { shape: point, x: 670, y: 24, k: rigid } }
m: { label: M }
`);
    await selectRouter(page, 'straight');
    await waitSettled(page);
    // Enquadra: nó fora da tela não é desenhado (culling).
    await fitAndWait(page, 'm');
    const center = (id) => page.evaluate((nid) => {
      const r = document.querySelector(`g.node[data-id="${nid}"] .node-rect`).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, id);
    const m = await center('m'), a = await center('a'), b = await center('b');
    await page.mouse.move(m.x, m.y);
    await page.mouse.down();
    await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 15 });
    // Ainda segurando: o motor está andando (reaquecido pelo arrasto).
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await page.evaluate(() => document.documentElement.dataset.layout)).toBe('running');
    const hit = await edgeCrossesNode(page, 'a', 'b', 'm');
    await page.mouse.up();
    expect(hit, JSON.stringify(hit)).toBeNull();
  });
});
