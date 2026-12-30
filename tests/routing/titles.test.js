// O título de um container é um nó para as arestas (specs desvio-de-nos e
// pontas-de-aresta; autor, 2026-12-30): ninguém o cruza, e dá para pousar nele.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { routesOf, box, enters } from '../_util/routes.js';
import { titlesOf } from '../../src/routing/titles.js';
import { sampled } from '../../src/routing/finish.js';
import { CONTAINER_HEADER, titleWidth } from '../../src/dsl/text-metrics.js';
import { MODES } from '../../src/dsl/config-schema.js';

const LONG = 'Processamento de pedidos', C = [0, 0, 200, 150], INSIDE = [28, 48, 144, 48], ABOVE = [28, -120, 144, 48];
const title = (label, r = C, k = 1) => box([r[0], r[1], Math.min(r[2], titleWidth(label) * k), CONTAINER_HEADER * k]);
const drawn = (re) => (re.curve ? sampled(re.points[0], re.curve, 40) : re.points);
const scene = (label, edges, { c = {}, a = {}, ...more } = {}) => routesOf({ nodes: { c: [...C, { label, ...c }], a: [...INSIDE, { parent: 'c', ...a }], f: ABOVE }, edges, ...more });
const TOP = { snap: { angles: [0] } };

test('o título é o texto escrito, na escala do container; recolhido, não há', () => {
  const ir = { nodes: [{ id: 'c', label: 'UI', hasChildren: true }, { id: 'd', label: 'UI', hasChildren: true, collapsed: true }, { id: 'a', label: 'A', parent: 'c' }] };
  const all = titlesOf(ir, new Map([['c', box([10, 20, 400, 300])], ['d', box([0, 0, 144, 48])]]), (id) => (id === 'c' ? 0.5 : 1));
  assert.deepEqual([...all], [['c', { x: 10, y: 20, width: titleWidth('UI') / 2, height: CONTAINER_HEADER / 2 }]]);
  assert.ok(titleWidth('UI') < 48 && titleWidth(LONG) > 150);
});

describe('ninguém cruza um título', () => {
  for (const mode of MODES) {
    const config = `router: { mode: ${mode} }`;
    test(`${mode}: quem sai do container por cima passa ao lado dele`, () => {
      const [re] = scene(LONG, [['a', 'f']], { config });
      assert.equal(enters(drawn(re), title(LONG)), false, JSON.stringify(re.points));
      assert.ok(!re.points.some((p) => !Number.isFinite(p.x)));
    });
    test(`${mode}: entre dois membros, também`, () => {
      // um nó no meio do caminho: a volta por cima passaria pelo cabeçalho
      const [re] = routesOf({ nodes: { c: [0, 0, 700, 100, { label: 'Processamento e conciliação de pedidos e pagamentos' }], a: [24, 40, 144, 48, { parent: 'c' }], m: [250, 40, 144, 48, { parent: 'c' }], b: [480, 40, 144, 48, { parent: 'c' }] }, edges: [['a', 'b']], config });
      assert.equal(enters(drawn(re), title('Processamento e conciliação de pedidos e pagamentos', [0, 0, 700, 100])), false, JSON.stringify(re.points));
    });
  }
  test('longe do texto, a linha passa reta pelo cabeçalho', () => {
    const [re] = scene('UI', [['a', 'f']]);
    assert.equal(re.points.length, 2);
  });
  test('perto do texto, guarda a folga de um nó', () => {
    const [re] = scene('Pagamento', [['a', 'f']]), t = title('Pagamento');
    assert.ok(t.width < 100 && t.width > 100 - 24 * 0.6, 'a reta, em x = 100, passaria raspando');
    const over = re.points.slice(1).filter((q, i) => Math.min(q.y, re.points[i].y) < t.height && Math.max(q.y, re.points[i].y) > 0).map((q) => q.x);
    assert.ok(over.length && Math.min(...over) - t.width > 24 * 0.6 - 1e-6, JSON.stringify([t, re.points]));
  });
  test('uma camada de sobreposição em comum com o container, ou o desvio desligado, libera', () => {
    assert.equal(scene(LONG, [['a', 'f', { overlap: ['x'] }]], { c: { overlap: ['x'] } })[0].points.length, 2);
    assert.ok(scene(LONG, [['a', 'f', { overlap: ['x'] }]], { c: { overlap: ['y'] } })[0].points.length > 2);
    assert.equal(scene(LONG, [['a', 'f']], { avoid: false })[0].points.length, 2);
  });
});

describe('dá para pousar no título', () => {
  test('por fora: na borda do container, mesmo com o título ali', () => {
    const [re] = scene(LONG, [['f', 'c']]);
    assert.deepEqual(re.points.map((p) => p.x), [100, 100]);
    assert.equal(re.points.at(-1).y, 0);
  });
  test('por dentro: a seta para no lado de baixo dele', () => {
    const [re] = scene(LONG, [['a', 'c', { start: TOP, end: TOP }]]);
    assert.deepEqual(re.points.at(-1), { x: 100, y: CONTAINER_HEADER });
    assert.equal(enters(re.points, title(LONG)), false);
  });
  test('por dentro, longe do texto: vai até a borda', () => {
    const [re] = scene('UI', [['a', 'c', { start: TOP, end: TOP }]]);
    assert.deepEqual(re.points.at(-1), { x: 100, y: 0 });
  });
  test('por dentro, na escala do container', () => {
    const [re] = scene(`${LONG} e pagamentos em atraso`, [['a', 'c', { start: TOP, end: TOP }]], { scales: { c: 0.5, a: 0.5 } });
    assert.equal(re.points.at(-1).y, CONTAINER_HEADER / 2);
  });
  test('várias por dentro: em fila no título, e nenhuma o cruza', () => {
    const all = scene(LONG, [['a', 'c', 1], ['a', 'c', 2]].map(([s, t]) => [s, t, { start: TOP, end: TOP }]));
    assert.deepEqual(all.map((re) => re.points.at(-1).y), [CONTAINER_HEADER, CONTAINER_HEADER]);
    assert.ok(Math.abs(all[0].points.at(-1).x - all[1].points.at(-1).x) > 10);
  });
});
