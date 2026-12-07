import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildCollisionResolver, computeSplit, weightSplit, shareOverlap } from '../../src/layout/collision.js';

function spec(obj) { return new Map(Object.entries(obj || {})); }
// Nó: `overlap` (camadas de sobreposição) e `weight` (null = padrão).
function node(id, { overlap = [], weight = null, ...extra } = {}) {
  return { id, hasChildren: false, overlap: new Set(overlap), weight, ...extra };
}
function edge(id, source, target, opts = {}) {
  return {
    id, source, target,
    overlap: new Set(opts.overlap || []),
    edgeCollision: spec(opts.edgeCollision),
  };
}
function ir(nodes, edges = []) {
  return { nodes, edges, layers: [], meta: {}, errors: [] };
}

// computeSplit: split entre ARESTAS (edgeLayers, mapa com peso).
describe('computeSplit', () => {
  test('equal weights → 0.5 / 0.5', () => {
    const s = computeSplit(spec({ g: 0.7 }), spec({ g: 0.7 }), ['g']);
    assert.equal(s.a, 0.5);
    assert.equal(s.b, 0.5);
  });

  test('both weight 0 → 0.5 / 0.5', () => {
    const s = computeSplit(spec({ g: 0 }), spec({ g: 0 }), ['g']);
    assert.equal(s.a, 0.5);
  });

  test('1 vs 0 → high-weight side immovable', () => {
    const s = computeSplit(spec({ g: 1 }), spec({ g: 0 }), ['g']);
    assert.equal(s.a, 0);
    assert.equal(s.b, 1);
  });

  test('0.5 vs 0 → heavier side cedes less, both yield', () => {
    // diff = 0.5 → a = 0.25, b = 0.75 (heavier weight-0.5 side still yields
    // 25%, which prevents the multi-body trap with partial-weight anchors)
    const s = computeSplit(spec({ g: 0.5 }), spec({ g: 0 }), ['g']);
    assert.ok(Math.abs(s.a - 0.25) < 1e-9);
    assert.ok(Math.abs(s.b - 0.75) < 1e-9);
  });

  test('1 vs 0.5 → weight-1 side cedes 25%, weight-0.5 side cedes 75%', () => {
    // diff = 0.5 → a = 0.25, b = 0.75 — heavier side still gives a bit
    const s = computeSplit(spec({ g: 1 }), spec({ g: 0.5 }), ['g']);
    assert.ok(Math.abs(s.a - 0.25) < 1e-9);
    assert.ok(Math.abs(s.b - 0.75) < 1e-9);
  });

  test('multi-label averages per side', () => {
    // a avg weight=(1+0)/2=0.5, b avg weight=0 → diff=0.5 → a=0.25
    const s = computeSplit(spec({ g: 1, h: 0 }), spec({ g: 0, h: 0 }), ['g', 'h']);
    assert.ok(Math.abs(s.a - 0.25) < 1e-9);
    assert.ok(Math.abs(s.b - 0.75) < 1e-9);
  });

  test('a + b always sums to 1', () => {
    const s = computeSplit(spec({ g: 0.3 }), spec({ g: 0.9 }), ['g']);
    assert.ok(Math.abs(s.a + s.b - 1) < 1e-12);
  });
});

describe('weightSplit e shareOverlap (o que o motor usa)', () => {
  test('weightSplit: pesos iguais 50/50; (1, 0) o de peso 0 cede tudo; (0,75, 0,25) 25/75', () => {
    assert.deepEqual(weightSplit(0.5, 0.5), { a: 0.5, b: 0.5 });
    assert.deepEqual(weightSplit(1, 0), { a: 0, b: 1 });
    assert.deepEqual(weightSplit(0.75, 0.25), { a: 0.25, b: 0.75 });
  });
  test('shareOverlap: só true com camada em comum; vazio ou null nunca', () => {
    assert.equal(shareOverlap(new Set(['g']), new Set(['g', 'h'])), true);
    assert.equal(shareOverlap(new Set(['g']), new Set(['h'])), false);
    assert.equal(shareOverlap(new Set(), new Set(['h'])), false);
    assert.equal(shareOverlap(null, new Set(['h'])), false);
  });
});

// S1–S3, S5: todo par de nós colide, salvo camada de sobreposição em comum.
describe('collision resolver — node-node', () => {
  test('por padrão (nada declarado) dois nós colidem, 50/50', () => {
    const r = buildCollisionResolver(ir([node('a'), node('b')]));
    const p = r.nodeNodePair('a', 'b');
    assert.ok(p);
    assert.deepEqual(p.frac, { a: 0.5, b: 0.5 });
  });

  test('camada de sobreposição em comum → null (podem se sobrepor)', () => {
    const r = buildCollisionResolver(ir([node('a', { overlap: ['g'] }), node('b', { overlap: ['g', 'h'] })]));
    assert.equal(r.nodeNodePair('a', 'b'), null);
  });

  test('camadas diferentes → colidem', () => {
    const r = buildCollisionResolver(ir([node('a', { overlap: ['g'] }), node('b', { overlap: ['h'] })]));
    assert.ok(r.nodeNodePair('a', 'b'));
  });

  test('weight 1 vs 0 → o de peso 1 não cede', () => {
    const r = buildCollisionResolver(ir([node('a', { weight: 1 }), node('b', { weight: 0 })]));
    assert.deepEqual(r.nodeNodePair('a', 'b').frac, { a: 0, b: 1 });
  });

  test('sem weight usa o padrão: defaultWeight 1 contra weight 0', () => {
    const r = buildCollisionResolver(ir([node('a'), node('b', { weight: 0 })]), { defaultWeight: 1 });
    assert.deepEqual(r.nodeNodePair('a', 'b').frac, { a: 0, b: 1 });
  });

  test('parent/child is never a collision', () => {
    const r = buildCollisionResolver(ir([
      node('box', { hasChildren: true }),
      node('a', { parent: 'box' }),
    ]));
    assert.equal(r.nodeNodePair('a', 'box'), null);
    assert.equal(r.nodeNodePair('box', 'a'), null);
  });
});

// S4: com avoidAllNodes (padrão do app), a aresta desvia de todo nó que não é
// ponta nem ancestral delas, salvo camada de sobreposição em comum.
describe('collision resolver — edge-node', () => {
  const g = ir(
    [
      node('box', { hasChildren: true }),
      node('a', { parent: 'box' }),
      node('b'),
      node('c'),
      node('d', { overlap: ['vidro'] }),
    ],
    [
      edge('e1', 'a', 'b'),
      edge('e2', 'a', 'b', { overlap: ['vidro'] }),
    ],
  );

  test('desvia de todo nó que não é ponta nem ancestral; a aresta cede tudo', () => {
    const r = buildCollisionResolver(g, { avoidAllNodes: true });
    assert.ok(r.edgesWithObstacles.has('e1'));
    assert.deepEqual(r.edgeNodePair('e1', 'c').frac, { edge: 1, node: 0 });
    assert.ok(r.edgeNodePair('e1', 'd'));
    assert.equal(r.edgeNodePair('e1', 'a'), null);
    assert.equal(r.edgeNodePair('e1', 'b'), null);
    assert.equal(r.edgeNodePair('e1', 'box'), null, 'ancestral da ponta');
  });

  test('overlap na aresta: passa sobre os nós dessa camada, desvia dos outros', () => {
    const r = buildCollisionResolver(g, { avoidAllNodes: true });
    assert.equal(r.edgeNodePair('e2', 'd'), null);
    assert.ok(r.edgeNodePair('e2', 'c'));
  });

  test('necessidade geométrica: ancestrais aninhados da ponta nunca são obstáculo', () => {
    const r = buildCollisionResolver(ir(
      [
        node('outer', { hasChildren: true }),
        node('inner', { hasChildren: true, parent: 'outer' }),
        node('leaf',  { parent: 'inner' }),
        node('peer'),
      ],
      [edge('e1', 'leaf', 'peer')],
    ), { avoidAllNodes: true });
    for (const id of ['outer', 'inner', 'leaf', 'peer']) {
      assert.equal(r.edgeNodePair('e1', id), null, id);
    }
  });

  test('sem avoidAllNodes (collision.avoidNodes: false), nenhuma aresta desvia de nó', () => {
    const r = buildCollisionResolver(g);
    assert.equal(r.edgesWithObstacles.has('e1'), false);
    assert.equal(r.edgeNodePair('e1', 'c'), null);
  });
});

describe('collision resolver — edge-edge', () => {
  test('two edges with a shared edge label collide', () => {
    const r = buildCollisionResolver(ir(
      [node('a'), node('b'), node('c'), node('d')],
      [
        edge('e1', 'a', 'b', { edgeCollision: { bus: 0.5 } }),
        edge('e2', 'c', 'd', { edgeCollision: { bus: 0.5 } }),
      ],
    ));
    const p = r.edgeEdgePair('e1', 'e2');
    assert.ok(p);
    assert.equal(p.frac.a, 0.5);
  });

  test('edges sharing an endpoint are excluded', () => {
    const r = buildCollisionResolver(ir(
      [node('a'), node('b'), node('c')],
      [
        edge('e1', 'a', 'b', { edgeCollision: { bus: 1 } }),
        edge('e2', 'a', 'c', { edgeCollision: { bus: 1 } }),
      ],
    ));
    assert.equal(r.edgeEdgePair('e1', 'e2'), null);
  });

  test('sem avoidAllNodes, só arestas com edgeLayers entram no roteamento', () => {
    const r = buildCollisionResolver(ir(
      [node('a'), node('b'), node('c'), node('d')],
      [edge('e1', 'a', 'b', { edgeCollision: { w: 1 } }), edge('e2', 'c', 'd')],
    ));
    assert.ok(r.edgesWithObstacles.has('e1'));
    assert.equal(r.edgesWithObstacles.has('e2'), false);
  });
});
