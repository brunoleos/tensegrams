// Laço (spec arestas): a aresta de um nó para ele mesmo sai e volta por dois
// contatos vizinhos, por fora, e vários laços se espalham.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { isLoop } from '../../src/routing/loops.js';
import { sampled } from '../../src/routing/finish.js';
import { MODES } from '../../src/dsl/config-schema.js';
import { routesOf, box, enters } from '../_util/routes.js';

const A = [0, 0, 140, 48], R = box(A);
const loops = (n, extra = {}) => routesOf({ nodes: { a: A }, edges: Array.from({ length: n }, () => ['a', 'a']), ...extra });
const drawn = (re) => (re.curve ? sampled(re.points[0], re.curve, 40) : re.points);
// o ponto do laço mais longe do centro do nó
const outer = (re) => re.points.reduce((m, p) => (Math.hypot(p.x - 70, p.y - 24) > Math.hypot(m.x - 70, m.y - 24) ? p : m));
const corner = (re) => { const p = outer(re); return `${Math.sign(p.x - 70)},${Math.sign(p.y - 24)}`; };
const ends = (re) => [re.points[0], re.points.at(-1)].map((p) => [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]);

test('isLoop: só quando as duas pontas são o mesmo nó', () => {
  assert.equal(isLoop({ source: 'a', target: 'a' }), true);
  assert.equal(isLoop({ source: 'a', target: 'b' }), false);
});

describe('um laço', () => {
  for (const mode of MODES) {
    test(`${mode}: sai do meio de uma face e volta pelo da vizinha, por fora do nó`, () => {
      const [re] = loops(1, { config: `router: { mode: ${mode} }` });
      assert.ok(re.loop);
      assert.deepEqual(ends(re), [[70, 0], [140, 24]]);
      assert.equal(enters(drawn(re), R), false);
      assert.ok(Math.max(...drawn(re).map((p) => Math.max(p.x - 140, -p.y))) > 10, 'afasta-se do nó');
      assert.equal(!!re.curve, mode === 'curved');
      if (mode === 'manhattan') assert.ok(re.points.slice(1).every((q, i) => Math.abs(q.x - re.points[i].x) < 1e-9 || Math.abs(q.y - re.points[i].y) < 1e-9));
    });
  }
  test('num losango, as duas pontas tocam vértices vizinhos', () => {
    const [re] = routesOf({ nodes: { a: [0, 0, 160, 80, { shape: 'diamond' }] }, edges: [['a', 'a']] });
    assert.deepEqual(ends(re), [[80, 0], [160, 40]]);
  });
  test('as pontas entram na fila com as das outras arestas', () => {
    const [up, loop] = routesOf({ nodes: { a: A, b: [0, -200, 140, 48] }, edges: [['b', 'a'], ['a', 'a', { }]], texts: { 1: [160, -40, 30, 14] } });
    assert.ok(Math.abs(Math.abs(up.points.at(-1).x - loop.points[0].x) - 18) < 1e-6, JSON.stringify([up.points, loop.points]));
  });
  test('fica na folga do nó: encolhe com um pequeno, e não cresce com um grande', () => {
    const far = (h, more) => { const [re] = routesOf({ nodes: { a: [0, 0, 400, h] }, edges: [['a', 'a']], ...more }); return -Math.min(...re.points.map((p) => p.y)); };
    assert.ok(far(24) < far(48));
    assert.ok(Math.abs(far(400) - far(48)) < 1e-6);
    assert.ok(far(400) < 2 * 24, 'não alcança o vizinho, a duas folgas');
    assert.ok(Math.abs(far(400, { scales: { a: 0.5 } }) - far(400) / 2) < 1e-6, 'na escala do container');
  });
  test('com menos folga, encolhe junto, para não alcançar o vizinho', () => {
    const far = (pad) => -Math.min(...routesOf({ nodes: { a: [0, 0, 200, 100] }, edges: [['a', 'a']], config: `collision: { nodePad: ${pad} * line }` })[0].points.map((p) => p.y));
    assert.ok(far(0.75) < 2 * 0.75 * 16, `${far(0.75)}`);
    assert.ok(far(0.05) > 4, 'mas ainda se vê');
  });
  test('nas quinas, volta por uma que ninguém usa, por fora do nó', () => {
    const nodes = { a: [0, 0, 300, 100], b: [-300, -200, 144, 48] }, config = 'endpoints: { snap: outerVertex }';
    const [ba, loop] = routesOf({ nodes, edges: [['b', 'a'], ['a', 'a']], texts: { 1: [-60, 122, 30, 14] }, config });
    const at = ba.points.at(-1);
    for (const p of [loop.points[0], loop.points.at(-1)]) assert.ok(Math.hypot(p.x - at.x, p.y - at.y) > 20, JSON.stringify([at, loop.points]));
    assert.equal(enters(loop.points, box([4, 4, 292, 92])), false, JSON.stringify(loop.points));
  });
  test('numa forma com um contato só daquele lado, sai por um e volta por outro', () => {
    const [re] = routesOf({ nodes: { a: [0, 0, 120, 90, { shape: 'polygon', sides: 3, endpoints: { snap: { count: 3 }, angle: 90 } }] }, edges: [['a', 'a']], texts: { 0: [-60, 110, 30, 14] } });
    assert.ok(Math.hypot(re.points[0].x - re.points.at(-1).x, re.points[0].y - re.points.at(-1).y) > 10, JSON.stringify(re.points));
  });
});

test('dois laços com texto no mesmo canto: um por fora do outro', () => {
  const [a, b] = loops(2, { texts: { 0: [-49, 70, 30, 14], 1: [-67, 88, 30, 14] } });
  assert.equal(corner(a), corner(b));
  assert.ok(outer(b).y > outer(a).y + 14, JSON.stringify([a.points, b.points]));
});

describe('que canto', () => {
  test('o do texto, quando o laço tem um', () => {
    assert.equal(corner(loops(1, { texts: { 0: [-60, 70, 30, 14] } })[0]), '-1,1');
  });
  test('sem texto, o que não encosta em outro nó, mesmo sem aresta para ele', () => {
    const [re] = routesOf({ nodes: { a: A, d: [0, -60, 140, 48] }, edges: [['a', 'a']] });
    assert.equal(corner(re).split(',')[1], '1', JSON.stringify(re.points));
  });
  test('e o que não tem vizinhos', () => {
    const [, re] = routesOf({ nodes: { a: A, b: [400, -300, 140, 48] }, edges: [['a', 'b'], ['a', 'a']] });
    assert.equal(corner(re), '-1,1');
  });
  test('vários laços: um canto para cada um dos quatro primeiros; os seguintes crescem em volta', () => {
    const all = loops(5), reach = (re) => Math.hypot(outer(re).x - 70, outer(re).y - 24);
    assert.equal(new Set(all.slice(0, 4).map(corner)).size, 4);
    assert.equal(corner(all[4]), corner(all[0]));
    assert.ok(reach(all[4]) > reach(all[0]) + 10);
  });
});
