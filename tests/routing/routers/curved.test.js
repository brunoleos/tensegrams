import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { router } from '../../../src/routing/routers/curved.js';

const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', layers: [] }] };
const positions = new Map([
  ['a', { x: 0, y: 0, width: 100, height: 40 }],
  ['b', { x: 400, y: 200, width: 100, height: 40 }],
]);

describe('curved router', () => {
  test('emits a 4-point cubic Bezier', () => {
    const e = router.route(ir, positions).get('e1');
    assert.equal(e.points.length, 4);
    assert.equal(e.kind, 'curve');
  });

  test('endpoints are clipped to node rects', () => {
    const e = router.route(ir, positions).get('e1');
    const a = positions.get('a');
    const b = positions.get('b');
    assert.ok(e.points[0].x >= a.x && e.points[0].x <= a.x + a.width);
    assert.ok(e.points[3].x >= b.x && e.points[3].x <= b.x + b.width);
  });

  test('curva de verdade: pontos de controle fora da reta entre as âncoras', () => {
    const e = router.route(ir, positions).get('e1');
    const [p0, c1, c2, p3] = e.points;
    const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    assert.ok(Math.abs(cross(p0, p3, c1)) > 1, 'c1 fora da reta');
    assert.ok(Math.abs(cross(p0, p3, c2)) > 1, 'c2 fora da reta');
  });

  test('sai e entra perpendicular à face voltada para o outro nó', () => {
    const e = router.route(ir, positions).get('e1');
    const [p0, c1, c2, p3] = e.points;
    assert.equal(p0.x, 100, 'face direita de a');
    assert.equal(p3.x, 400, 'face esquerda de b');
    assert.equal(c1.y, p0.y, 'tangente horizontal na saída');
    assert.equal(c2.y, p3.y, 'tangente horizontal na chegada');
  });
});

