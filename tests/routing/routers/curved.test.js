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

  test('nós desencontrados, sem vão na horizontal: sai por baixo e chega por cima', () => {
    const near = new Map([['a', positions.get('a')], ['b', { x: 80, y: 60, width: 100, height: 40 }]]);
    // Centros mais longe em x (80) do que em y (60), mas só há vão em y.
    const pts = router.route(ir, near).get('e1').points;
    assert.equal(pts[0].y, 40);
    assert.equal(pts.at(-1).y, 60);
    assert.ok(pts.every((p) => p.y >= 40 && p.y <= 60), 'nenhum trecho por trás dos nós');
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


describe('curved router — tangentes para fora das faces', () => {
  test('horizontal: c1 sai para a direita de a, c2 chega pela esquerda de b', () => {
    const [p0, c1, c2, p3] = router.route(ir, positions).get('e1').points;
    assert.ok(c1.x > p0.x, `c1.x=${c1.x} deve passar de p0.x=${p0.x}`);
    assert.ok(c2.x < p3.x, `c2.x=${c2.x} deve ficar antes de p3.x=${p3.x}`);
  });

  test('vertical: âncoras nas faces de baixo/cima e tangentes verticais para fora', () => {
    const pos = new Map([
      ['a', { x: 0, y: 0, width: 100, height: 40 }],
      ['b', { x: 30, y: 300, width: 100, height: 40 }],
    ]);
    const [p0, c1, c2, p3] = router.route(ir, pos).get('e1').points;
    assert.deepEqual(p0, { x: 50, y: 40 }, 'centro da face de baixo de a');
    assert.deepEqual(p3, { x: 80, y: 300 }, 'centro da face de cima de b');
    assert.equal(c1.x, p0.x); assert.ok(c1.y > p0.y, 'c1 desce');
    assert.equal(c2.x, p3.x); assert.ok(c2.y < p3.y, 'c2 vem de cima');
  });

  test('b à esquerda de a: âncoras trocam de face', () => {
    const pos = new Map([
      ['a', { x: 400, y: 0, width: 100, height: 40 }],
      ['b', { x: 0, y: 60, width: 100, height: 40 }],
    ]);
    const [p0, c1, c2, p3] = router.route(ir, pos).get('e1').points;
    assert.deepEqual(p0, { x: 400, y: 20 });
    assert.deepEqual(p3, { x: 100, y: 80 });
    assert.ok(c1.x < p0.x && c2.x > p3.x);
  });
});
