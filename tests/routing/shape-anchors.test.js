// Pontas das arestas no contorno da forma do nó (ESPECIFICACAO N2).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { touchNodeShapes } from '../../src/routing/shape-anchors.js';

const node = (id, shape, extra = {}) => ({ id, hasChildren: false, shape, ...extra });
const rects = new Map([
  ['a', { x: 0, y: 0, width: 100, height: 100 }],
  ['b', { x: 300, y: 0, width: 100, height: 100 }],
]);
const straight = { points: [{ x: 100, y: 50 }, { x: 300, y: 50 }], sourceAnchor: { x: 100, y: 50 }, targetAnchor: { x: 300, y: 50 } };

describe('touchNodeShapes', () => {
  test('sem forma: as rotas ficam como estão (mesmo Map)', () => {
    const ir = { nodes: [node('a'), node('b', 'rect')], edges: [{ id: 'e', source: 'a', target: 'b' }] };
    const routed = new Map([['e', straight]]);
    assert.equal(touchNodeShapes(ir, routed, rects), routed);
  });
  test('ponta no meio da face já toca o círculo; numa perna oblíqua, entra até ele', () => {
    const ir = { nodes: [node('a', 'circle'), node('b', 'circle')], edges: [{ id: 'e', source: 'a', target: 'b' }] };
    const re = { points: [{ x: 100, y: 0 }, { x: 300, y: 100 }], kind: 'straight' };
    const out = touchNodeShapes(ir, new Map([['e', re]]), rects).get('e');
    const onCircle = (p, cx) => Math.abs(Math.hypot(p.x - cx, p.y - 50) - 50) < 1e-6;
    assert.ok(onCircle(out.points[0], 50), JSON.stringify(out.points[0]));
    assert.ok(onCircle(out.points[1], 350), JSON.stringify(out.points[1]));
    assert.deepEqual(out.sourceAnchor, out.points[0]);
    assert.deepEqual(out.targetAnchor, out.points[1]);
    assert.equal(out.kind, 'straight');
  });
  test('só a ponta do nó com forma se move; a outra fica', () => {
    const ir = { nodes: [node('a', 'diamond'), node('b')], edges: [{ id: 'e', source: 'a', target: 'b' }] };
    const re = { points: [{ x: 100, y: 20 }, { x: 200, y: 20 }, { x: 300, y: 20 }] };
    const out = touchNodeShapes(ir, new Map([['e', re]]), rects).get('e');
    // perna horizontal em y 20: aresta do losango (50,0)–(100,50) em x 70
    assert.ok(Math.abs(out.points[0].x - 70) < 1e-6 && out.points[0].y === 20, JSON.stringify(out.points[0]));
    assert.deepEqual(out.points[2], { x: 300, y: 20 });
    assert.deepEqual(out.points[1], { x: 200, y: 20 }, 'pontos do meio não mudam');
  });
  test('container com forma declarada é retângulo (a IR já tira a forma; aqui também não age)', () => {
    const ir = { nodes: [{ id: 'a', hasChildren: true, shape: 'circle' }, node('b')], edges: [{ id: 'e', source: 'a', target: 'b' }] };
    const routed = new Map([['e', straight]]);
    assert.equal(touchNodeShapes(ir, routed, rects), routed);
  });
  test('laço: as duas pontas vão ao contorno', () => {
    const ir = { nodes: [node('a', 'circle')], edges: [{ id: 'l', source: 'a', target: 'a' }] };
    // sai pela face de cima e volta pela da direita, como routing/loops.js
    const re = { points: [{ x: 65, y: 0 }, { x: 65, y: -30 }, { x: 130, y: -30 }, { x: 130, y: 35 }, { x: 100, y: 35 }] };
    const out = touchNodeShapes(ir, new Map([['l', re]]), rects).get('l');
    for (const p of [out.points[0], out.points[4]]) {
      assert.ok(Math.abs(Math.hypot(p.x - 50, p.y - 50) - 50) < 1e-6, JSON.stringify(p));
    }
  });
});
