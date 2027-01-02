// Quem está sobre o corpo de uma ponta, e que vão resolve (spec pontas-de-aresta).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { routesOf } from '../_util/routes.js';

// com `thickness: 4`, a seta tem 32: os corpos têm 40 com desenho e 8 sem
const T = { thickness: 4 }, asks = (o) => routesOf(o).flatMap((re) => re.crowded || []).map(({ edge, end, gap, ...to }) => ({ ...to, end, gap: Math.round(gap * 100) / 100 }));

describe('entre dois nós', () => {
  test('falta vão: pede a soma dos dois corpos, e quem pede é a ponta', () => {
    const list = asks({ nodes: { a: [0, 0], b: [0, 78] }, edges: [['a', 'b', T]] });
    assert.deepEqual(list.reduce((m, x) => (x.gap > m.gap ? x : m)), { a: 'a', b: 'b', end: 'start', gap: 48 });
    assert.ok(list.every((x) => x.gap <= 48));
  });
  test('sobra vão, ou falta menos do que se tolera: ninguém pede', () => {
    for (const y of [96, 95]) assert.deepEqual(asks({ nodes: { a: [0, 0], b: [0, y] }, edges: [['a', 'b', T]] }), [], String(y));
  });
  test('a folga que falta é a do eixo em que os dois já estão separados', () => {
    const [x] = asks({ nodes: { a: [0, 0], b: [174, 0] }, edges: [['a', 'b', T]] }).sort((p, q) => q.gap - p.gap);
    assert.equal(x.gap, 48);
  });
  test('quem pode ficar por cima não pede: nós da mesma camada de sobreposição', () => {
    assert.deepEqual(asks({ nodes: { a: [0, 0, 144, 48, { overlap: ['x'] }], b: [0, 78, 144, 48, { overlap: ['x'] }] }, edges: [['a', 'b', T]] }), []);
  });
});

test('um terceiro nó: a ponta usa outro contato; sem nenhum livre, ele se afasta', () => {
  const around = { n: [0, -78], s: [0, 78], o: [-174, 0], l: [174, 0] }, longe = { z: [900, 900] };
  const { o, ...three } = around;
  assert.deepEqual(asks({ nodes: { a: [0, 0], ...three, ...longe }, edges: [['z', 'a', T]] }), []);
  const list = asks({ nodes: { a: [0, 0], ...around, ...longe }, edges: [['z', 'a', T]] });
  // o corpo, de 40, e o lugar do arco: a linha dobra logo atrás da seta
  assert.deepEqual(list.map(({ a, gap }) => [a, gap]), [['a', 48]]);
  assert.ok('nsol'.includes(list[0].b));
});

test('containers: afasta-se o maior que ainda não contém o outro', () => {
  const [x] = asks({ nodes: { c: [0, 0, 300, 200], a: [78, 128, 144, 48, { parent: 'c' }], b: [78, 222] }, edges: [['b', 'c', T]] }).sort((p, q) => q.gap - p.gap);
  assert.deepEqual(x, { a: 'b', b: 'c', end: 'start', gap: 48 });
});

test('a parede do container em que o nó está: o lado, e a distância até ela', () => {
  const list = asks({ nodes: { c: [0, 0, 300, 200], a: [78, 128, 144, 48, { parent: 'c' }], b: [78, 400] }, edges: [['b', 'a', T]] });
  assert.deepEqual(list, [{ a: 'a', b: 'c', side: 'bottom', end: 'end', gap: 40 }]);
});

test('o título do container conta como a parede de cima', () => {
  const list = asks({ nodes: { c: [0, 0, 160, 200, { label: 'Um título bem comprido' }], a: [8, 50, 144, 48, { parent: 'c' }], b: [8, -300] }, edges: [['b', 'a', T]], config: 'endpoints: { snap: { angles: [0] } }' });
  const top = list.filter((x) => x.side === 'top').map((x) => x.gap);
  assert.ok(Math.max(...top) > 40, JSON.stringify(list));
});

test('entre um nó e o próprio container, as duas pontas se somam', () => {
  const list = asks({ nodes: { c: [0, 0, 400, 300], a: [128, 222, 144, 48, { parent: 'c' }] }, edges: [['a', 'c', T]], config: 'endpoints: { snap: { angles: [180] } }' });
  assert.deepEqual([...new Set(list.map(({ a, b, side }) => `${a} ${b} ${side}`))], ['a c bottom']);
  assert.equal(Math.max(...list.map((x) => x.gap)), 48);
});

test('o texto de outra aresta que já tem o seu lugar: ele se afasta do nó', () => {
  const list = asks({ nodes: { a: [0, 0], b: [0, 300], c: [300, 0] }, edges: [['a', 'b', { label: 'x' }], ['c', 'a', { ...T, end: { snap: { angles: [90] } } }]], texts: { 0: [160, 10, 60, 28] } });
  assert.deepEqual(list, [{ a: 'a', b: 'e0', end: 'end', gap: 40 }]);
});

test('o laço que um vizinho apertaria para dentro da seta: o vizinho se afasta', () => {
  const around = { n: [0, -84], s: [0, 84], o: [-180, 0], l: [180, 0] };
  const list = asks({ nodes: { a: [0, 0], ...around }, edges: [['a', 'a', T]] });
  // o laço ocupa no máximo `loop.fit` do vão
  assert.ok(list.some((x) => Math.abs(x.gap - 48 / 0.75) < 0.01), JSON.stringify(list));
});

test('a linha do laço sobre a ponta de outro nó: os dois nós se afastam até ela passar por fora', () => {
  // o laço desce 28,8 (`loop.reach`), e a seta que chega em `b` sobe 40: o vão é a soma
  const list = asks({ nodes: { a: [0, 0], b: [60, 108], z: [500, 300] }, edges: [['a', 'a', { ...T, label: 'x' }], ['z', 'b', { ...T, end: { snap: { angles: [0] } } }]], texts: { 0: [158, 70, 30, 14] } });
  const gaps = list.filter((x) => x.a === 'a' && x.b === 'b').map((x) => x.gap);
  assert.ok(gaps.length > 0 && Math.max(...gaps) > 60 && Math.max(...gaps) < 100, JSON.stringify(list));
});

test('linhas que não cabem lado a lado: afasta-se quem faz o corredor, no eixo dele', () => {
  // `a` desce entre `l` e `h`, que se desencontram 52; com `l` mais longe que 4 distâncias de
  // linha (80), ela pode dobrar entre os dois, e ninguém pede
  const list = (y) => asks({
    nodes: { l: [0, y], h: [160, 100], a: [-20, y - 200], b: [234, y - 200], c: [-20, 350], d: [234, 350] },
    edges: [['a', 'd', T], ['b', 'c', T]], config: 'collision: { nodePad: 0.25 * line }',
  }).filter((x) => x.axis);
  assert.deepEqual(list(0), [{ a: 'l', b: 'h', axis: 'x', within: 82, end: undefined, gap: 22 }]);
  assert.deepEqual(list(-60), []);
});

test('com a separação desligada, ninguém pede', () => {
  for (const config of ['live: { collision: false }', 'live: { collisionK: 0 }']) assert.deepEqual(asks({ nodes: { a: [0, 0], b: [0, 60] }, edges: [['a', 'b', T]], config }), [], config);
});
