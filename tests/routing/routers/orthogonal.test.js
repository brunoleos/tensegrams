import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { router } from '../../../src/routing/routers/orthogonal.js';

function build(srcAt, tgtAt) {
  return {
    ir: { edges: [{ id: 'e1', source: 'a', target: 'b', layers: [] }] },
    positions: new Map([
      ['a', { x: srcAt.x, y: srcAt.y, width: 100, height: 40 }],
      ['b', { x: tgtAt.x, y: tgtAt.y, width: 100, height: 40 }],
    ]),
  };
}

describe('orthogonal router', () => {
  test('horizontal flow yields 4 points (start, mid, mid, end)', () => {
    const { ir, positions } = build({ x: 0, y: 0 }, { x: 400, y: 50 });
    const e = router.route(ir, positions).get('e1');
    assert.equal(e.points.length, 4);
  });

  test('nós desencontrados, sem vão na horizontal: sai por baixo e chega por cima', () => {
    const { ir, positions } = build({ x: 0, y: 0 }, { x: 80, y: 60 });
    // Centros mais longe em x (80) do que em y (60), mas só há vão em y.
    const pts = router.route(ir, positions).get('e1').points;
    assert.equal(pts[0].y, 40);
    assert.equal(pts.at(-1).y, 60);
    assert.ok(pts.every((p) => p.y >= 40 && p.y <= 60), 'nenhum trecho por trás dos nós');
  });

  test('every segment is axis-aligned', () => {
    const { ir, positions } = build({ x: 0, y: 0 }, { x: 400, y: 200 });
    const pts = router.route(ir, positions).get('e1').points;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].x - pts[i - 1].x;
      const dy = pts[i].y - pts[i - 1].y;
      assert.ok(dx === 0 || dy === 0, `segment ${i} is not axis-aligned: dx=${dx} dy=${dy}`);
    }
  });

  test('vertical-dominant geometry exits top/bottom', () => {
    const { ir, positions } = build({ x: 0, y: 0 }, { x: 30, y: 500 });
    const e = router.route(ir, positions).get('e1');
    // Source anchor should be on bottom edge (y = 0 + 40)
    assert.equal(e.sourceAnchor.y, 40);
  });

  test('midline is the midpoint of anchors (not of centers)', () => {
    // Wide rect on the left, narrow on the right. If midX were
    // computed from CENTERS, it would fall inside the wide rect and
    // cause a U-turn. Averaging the ANCHORS keeps the midline in the
    // gap between the two rects.
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', layers: [] }] };
    // (Antes: a com 400 px e b em 600 — a média dos centros, 425, também
    // caía no vão, e o teste não distinguia as duas regras.)
    const positions = new Map([
      ['a', { x: 0,   y: 0, width: 800, height: 40 }],
      ['b', { x: 900, y: 30, width: 100, height: 40 }],
    ]);
    const e = router.route(ir, positions).get('e1');
    assert.equal(e.sourceAnchor.x, 800);
    assert.equal(e.targetAnchor.x, 900);
    const midX = e.points[1].x;
    assert.ok(midX > 800 && midX < 900,
      `midX=${midX} should be in the gap (800, 900), not inside source`);
  });

  test('nós quase alinhados (degrau < 0,5 px) viram um trecho reto, sem degrau', () => {
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', layers: [] }] };
    const positions = new Map([
      ['a', { x: 0, y: 0, width: 140, height: 48 }],
      ['b', { x: 0.3, y: 200, width: 140, height: 48 }],
    ]);
    const e = router.route(ir, positions).get('e1');
    assert.equal(e.points.length, 2);
    assert.equal(e.points[0].x, e.points[1].x, 'trecho vertical');
    assert.equal(e.targetAnchor.y, 200, 'âncora continua na face de b');
  });
});

describe('orthogonal router — faces e alinhamento', () => {
  test('âncoras nas faces que se olham (horizontal, b à direita)', () => {
    const { ir, positions } = build({ x: 0, y: 0 }, { x: 400, y: 50 });
    const e = router.route(ir, positions).get('e1');
    assert.deepEqual(e.sourceAnchor, { x: 100, y: 20 });
    assert.deepEqual(e.targetAnchor, { x: 400, y: 70 });
  });

  test('âncoras nas faces que se olham (b à esquerda e acima)', () => {
    const { ir, positions } = build({ x: 400, y: 200 }, { x: 0, y: 150 });
    const e = router.route(ir, positions).get('e1');
    assert.deepEqual(e.sourceAnchor, { x: 400, y: 220 });
    assert.deepEqual(e.targetAnchor, { x: 100, y: 170 });
  });

  test('quase alinhados na horizontal (degrau < 0,5 px): trecho reto, âncora deslizada na face de b', () => {
    const { ir, positions } = build({ x: 0, y: 0 }, { x: 400, y: 0.3 });
    const e = router.route(ir, positions).get('e1');
    assert.equal(e.points.length, 2);
    assert.equal(e.points[0].y, e.points[1].y, 'trecho horizontal');
    assert.equal(e.targetAnchor.x, 400, 'âncora continua na face de b');
  });

  test('degrau de 2 px não é "alinhado": mantém o Z com as âncoras no centro das faces', () => {
    const { ir, positions } = build({ x: 0, y: 0 }, { x: 400, y: 2 });
    const e = router.route(ir, positions).get('e1');
    assert.equal(e.points.length, 4);
    assert.deepEqual(e.targetAnchor, { x: 400, y: 22 });
  });
});
