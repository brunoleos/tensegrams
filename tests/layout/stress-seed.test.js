import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { stressSeed as seed, orientSeeds } from '../../src/layout/stress-seed.js';
import { DEFAULT_CONFIG } from '../_util/config.js';

const LENGTH = DEFAULT_CONFIG.seed.length;
const stressSeed = (ids, edges) => seed(ids, edges, DEFAULT_CONFIG.seed);

const dist = (m, a, b) => Math.hypot(m.get(a)[0] - m.get(b)[0], m.get(a)[1] - m.get(b)[1]);

describe('stressSeed — semente de cold start por stress', () => {
  test('vizinhos ficam mais perto que nós a 3 saltos', () => {
    const p = stressSeed(['a', 'b', 'c', 'd'], [['a', 'b'], ['b', 'c'], ['c', 'd']]);
    assert.ok(dist(p, 'a', 'b') < dist(p, 'a', 'd'));
    assert.ok(Math.abs(dist(p, 'a', 'b') - LENGTH) < 40, `aresta ~ comprimento ideal: ${dist(p, 'a', 'b')}`);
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
      const errs = edges.map(([a, b]) => Math.abs(dist(p, a, b) - LENGTH) / LENGTH);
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

describe('orientSeeds — vira a semente para os vizinhos de fora', () => {
  const seeds = () => new Map([['a', [-100, 0]], ['b', [100, 0]], ['c', [0, 50]]]);
  const centroid = (m) => { let x = 0, y = 0; for (const p of m.values()) { x += p[0]; y += p[1]; } return [x / m.size, y / m.size]; };
  const dist = (m, i, j) => Math.hypot(m.get(i)[0] - m.get(j)[0], m.get(i)[1] - m.get(j)[1]);

  test('sem direções, devolve a semente como veio', () => {
    const s = seeds();
    assert.equal(orientSeeds(s, null), s);
    assert.equal(orientSeeds(s, new Map()), s);
  });

  test('o nó fica do lado para onde aponta a direção', () => {
    // "a" nasce à esquerda; o vizinho de fora está à direita.
    const out = orientSeeds(seeds(), new Map([['a', [1, 0]]]));
    const [cx, cy] = centroid(out);
    assert.ok(out.get('a')[0] - cx > 99, 'a foi para a direita do centroide');
    assert.ok(Math.abs(out.get('a')[1] - cy) < 20);
  });

  test('é um movimento rígido: distâncias e centroide não mudam', () => {
    const a = seeds(), out = orientSeeds(seeds(), new Map([['a', [0.6, 0.8]], ['c', [-1, 0]]]));
    for (const [i, j] of [['a', 'b'], ['a', 'c'], ['b', 'c']]) assert.ok(Math.abs(dist(a, i, j) - dist(out, i, j)) < 1e-9);
    const c0 = centroid(a), c1 = centroid(out);
    assert.ok(Math.abs(c0[0] - c1[0]) < 1e-9 && Math.abs(c0[1] - c1[1]) < 1e-9);
  });

  test('espelha quando só o espelho atende às direções', () => {
    // a → cima, b → direita, c → esquerda... só cabe com a ordem horária
    // invertida: a rotação pura não consegue.
    const s = new Map([['a', [0, -100]], ['b', [-100, 0]], ['c', [100, 0]]]);
    const out = orientSeeds(s, new Map([['a', [0, -1]], ['b', [1, 0]], ['c', [-1, 0]]]));
    assert.ok(out.get('b')[0] > 99 && out.get('c')[0] < -99, 'b e c trocaram de lado');
    assert.ok(out.get('a')[1] < -99, 'a continua em cima');
  });

  test('já orientada: não mexe (dentro do erro numérico)', () => {
    const out = orientSeeds(seeds(), new Map([['a', [-1, 0]], ['b', [1, 0]]]));
    for (const [id, p] of seeds()) { assert.ok(Math.abs(out.get(id)[0] - p[0]) < 1e-9); assert.ok(Math.abs(out.get(id)[1] - p[1]) < 1e-9); }
  });
});

