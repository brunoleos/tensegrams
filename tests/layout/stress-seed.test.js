import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { stressSeed } from '../../src/layout/stress-seed.js';

const dist = (m, a, b) => Math.hypot(m.get(a)[0] - m.get(b)[0], m.get(a)[1] - m.get(b)[1]);

describe('stressSeed — semente de cold start por stress', () => {
  test('vizinhos ficam mais perto que nós a 3 saltos', () => {
    const p = stressSeed(['a', 'b', 'c', 'd'], [['a', 'b'], ['b', 'c'], ['c', 'd']]);
    assert.ok(dist(p, 'a', 'b') < dist(p, 'a', 'd'));
    assert.ok(Math.abs(dist(p, 'a', 'b') - 160) < 40, `aresta ~ comprimento ideal: ${dist(p, 'a', 'b')}`);
  });

  test('determinística e independente da ordem dos ids e das arestas', () => {
    const p1 = stressSeed(['a', 'b', 'c', 'd', 'e'], [['a', 'b'], ['c', 'd'], ['b', 'e']]);
    const p2 = stressSeed(['e', 'd', 'c', 'b', 'a'], [['b', 'e'], ['d', 'c'], ['b', 'a']]);
    for (const id of ['a', 'b', 'c', 'd', 'e']) assert.deepEqual(p1.get(id), p2.get(id));
  });

  test('grafo vazio e nós soltos não quebram', () => {
    assert.equal(stressSeed([], []).size, 0);
    const p = stressSeed(['x', 'y'], []);
    assert.ok(Number.isFinite(p.get('x')[0]) && dist(p, 'x', 'y') > 0);
  });
});
