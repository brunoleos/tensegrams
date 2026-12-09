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
  // Pesos 1/d² do SMACOF: as distâncias de grafo CURTAS mandam. Com pesos
  // uniformes, as distâncias longas distorcem as arestas (grade 4×4: erro médio
  // 59%; ciclo de 12: 27%).
  test('arestas ficam perto do comprimento ideal (grade 4×4 e ciclo de 12)', () => {
    const meanEdgeErr = (ids, edges) => {
      const p = stressSeed(ids, edges);
      const errs = edges.map(([a, b]) => Math.abs(dist(p, a, b) - 160) / 160);
      return errs.reduce((s, x) => s + x, 0) / errs.length;
    };
    const gIds = [], gEdges = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        gIds.push(`g${r}${c}`);
        if (c) gEdges.push([`g${r}${c - 1}`, `g${r}${c}`]);
        if (r) gEdges.push([`g${r - 1}${c}`, `g${r}${c}`]);
      }
    }
    const cIds = Array.from({ length: 12 }, (_, i) => `c${String(i).padStart(2, '0')}`);
    const cEdges = cIds.map((id, i) => [id, cIds[(i + 1) % 12]]);
    const g = meanEdgeErr(gIds, gEdges), c = meanEdgeErr(cIds, cEdges);
    assert.ok(g < 0.35, `grade: erro médio ${g.toFixed(3)}`);
    assert.ok(c < 0.2, `ciclo: erro médio ${c.toFixed(3)}`);
  });
});

test('um nó só: posição finita (antes, 0/0 dava NaN e o nó sumia)', () => {
  const [[, p]] = [...stressSeed(['a'], [])];
  assert.ok(Number.isFinite(p[0]) && Number.isFinite(p[1]), JSON.stringify(p));
});
