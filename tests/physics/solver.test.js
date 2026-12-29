import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addBody, STRIDE, X, Y, HALF_W, HALF_H } from '../../src/physics/world.js';
import { createSolver } from '../../src/physics/solver.js';
import { createRegionForces } from '../../src/layout/region-engine.js';
import { createCables } from '../../src/physics/contributors/cable.js';
import { createCollision } from '../../src/physics/collision.js';

const L = (...t) => new Set(t);

function pairOverlap(w, a, b) {
  const oa = a * STRIDE, ob = b * STRIDE;
  const ox = (w.data[oa + HALF_W] + w.data[ob + HALF_W]) - Math.abs(w.data[ob + X] - w.data[oa + X]);
  const oy = (w.data[oa + HALF_H] + w.data[ob + HALF_H]) - Math.abs(w.data[ob + Y] - w.data[oa + Y]);
  return Math.min(ox, oy); // >0 em ambos os eixos = sobreposto
}
function dist(w, a, b) {
  const oa = a * STRIDE, ob = b * STRIDE;
  return Math.hypot(w.data[ob + X] - w.data[oa + X], w.data[ob + Y] - w.data[oa + Y]);
}

// Atrator central do motor: região interna (ponto na origem, perfil linear;
// inclinação k dentro do alcance de 600 px).
const central = (slots, k) => createRegionForces({ entries: [{
  zone: { type: 'point', x: 0, y: 0 }, effect: 'attract', k: k * 600, reach: 600,
  anchor: () => [0, 0], bodies: slots, groups: [],
}] });

describe('physics/solver — integração', () => {
  test('colisão + central acomodam nós sem sobreposição', () => {
    const w = createWorld(8);
    const ids = [];
    for (let i = 0; i < 4; i++) ids.push(addBody(w, { x: i * 3 - 4, y: 0, halfW: 10, halfH: 10, layers: null }));
    const contributors = [createCollision({ Kp: 0.3, pad: 4 }), central(ids, 0.03)];
    const solver = createSolver({ contributors }, { integrator: { damping: 0.5 }, alpha0: 1, alphaDecay: 0 });
    for (let i = 0; i < 800; i++) solver.tick(w);
    for (let a = 0; a < ids.length; a++)
      for (let b = a + 1; b < ids.length; b++)
        assert.ok(pairOverlap(w, ids[a], ids[b]) < 0.5, `sem overlap entre ${a},${b}`);
  });

  test('nó pinado (invMass 0) permanece fixo sob colisão', () => {
    const w = createWorld(4);
    const fixo = addBody(w, { x: 0, y: 0, halfW: 10, halfH: 10, invMass: 0, layers: null });
    addBody(w, { x: 6, y: 0, halfW: 10, halfH: 10, invMass: 1, layers: null });
    const contributors = [createCollision({ Kp: 0.3 })];
    const solver = createSolver({ contributors }, { integrator: { damping: 0.5 } });
    for (let i = 0; i < 400; i++) solver.tick(w);
    assert.ok(Math.abs(w.data[fixo * STRIDE + X]) < 1e-6 && Math.abs(w.data[fixo * STRIDE + Y]) < 1e-6, 'pinado fixo');
  });

  test('o cabo aproxima os dois nós até a colisão os parar, alinhados', () => {
    const w = createWorld(4);
    const a = addBody(w, { x: -150, y: 0, halfW: 5, halfH: 5, layers: null });
    const b = addBody(w, { x: 150, y: 40, halfW: 5, halfH: 5, layers: null });
    const solver = createSolver({ contributors: [createCollision({ Kp: 0.9, pad: 10 }), createCables({ cables: [{ a, b }], tension: 2, slack: 4 })] }, { integrator: { damping: 0.8, dampingOrder: 'after' }, substeps: 2 });
    for (let i = 0; i < 600; i++) solver.tick(w);
    const [dx, dy] = [X, Y].map((k) => Math.abs(w.data[b * STRIDE + k] - w.data[a * STRIDE + k]));
    assert.ok(Math.min(dx, dy) < 0.5, `alinhados (${dx.toFixed(1)}, ${dy.toFixed(1)})`);
    assert.ok(Math.max(dx, dy) < 31 && Math.max(dx, dy) > 25, 'encostados na folga');
  });
});
