import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { router } from '../../../src/routing/routers/straight.js';

const ir = {
  edges: [{ id: 'e1', source: 'a', target: 'b', layers: [] }],
};
const positions = new Map([
  ['a', { x: 0, y: 0, width: 100, height: 40 }],
  ['b', { x: 300, y: 100, width: 100, height: 40 }],
]);

describe('straight router', () => {
  test('produces 2-point polyline', () => {
    const out = router.route(ir, positions);
    const e = out.get('e1');
    assert.equal(e.points.length, 2);
  });

  test('source anchor sits on source rect edge', () => {
    const e = router.route(ir, positions).get('e1');
    const a = positions.get('a');
    // Should sit on right or bottom edge of a
    const onRight = Math.abs(e.sourceAnchor.x - (a.x + a.width)) < 1e-6;
    const onBottom = Math.abs(e.sourceAnchor.y - (a.y + a.height)) < 1e-6;
    assert.ok(onRight || onBottom);
  });

  test('skips edges with missing endpoints', () => {
    const partial = new Map([['a', positions.get('a')]]);
    const out = router.route(ir, partial);
    assert.equal(out.size, 0);
  });
});

describe('straight router — âncoras na direção do outro centro', () => {
  test('as duas âncoras ficam nas bordas e sobre a reta entre os centros', () => {
    const e = router.route(ir, positions).get('e1');
    const a = positions.get('a'), b = positions.get('b');
    const ca = { x: a.x + a.width / 2, y: a.y + a.height / 2 }, cb = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    const onBorder = (p, r) => (Math.abs(p.x - r.x) < 1e-6 || Math.abs(p.x - (r.x + r.width)) < 1e-6) && p.y >= r.y - 1e-6 && p.y <= r.y + r.height + 1e-6
      || (Math.abs(p.y - r.y) < 1e-6 || Math.abs(p.y - (r.y + r.height)) < 1e-6) && p.x >= r.x - 1e-6 && p.x <= r.x + r.width + 1e-6;
    const onLine = (p) => Math.abs((cb.x - ca.x) * (p.y - ca.y) - (cb.y - ca.y) * (p.x - ca.x)) < 1e-6;
    assert.ok(onBorder(e.sourceAnchor, a) && onLine(e.sourceAnchor), `fonte ${JSON.stringify(e.sourceAnchor)}`);
    assert.ok(onBorder(e.targetAnchor, b) && onLine(e.targetAnchor), `destino ${JSON.stringify(e.targetAnchor)}`);
    // e entre os centros (não do lado de trás de b)
    assert.ok(e.targetAnchor.x <= cb.x && e.targetAnchor.y <= cb.y);
  });
});
