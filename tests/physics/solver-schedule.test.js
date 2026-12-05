// Cronograma do solver (sub-passos e alpha), sem o registry de campos.
// O 'end' do motor depende disto: alpha preso EXATAMENTE em alphaMin e kick
// que nunca esfria (src/layout/compile-world.js, settled()).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addBody, STRIDE, X, VX } from '../../src/physics/world.js';
import { createSolver } from '../../src/physics/solver.js';

describe('solver — alpha', () => {
  test('decai geometricamente e fica preso exatamente em alphaMin', () => {
    const s = createSolver({}, { alpha0: 1, alphaDecay: 0.1, alphaMin: 0.003 });
    const w = createWorld(1);
    s.tick(w);
    assert.ok(Math.abs(s.alpha - 0.9) < 1e-12);
    for (let i = 0; i < 500; i++) s.tick(w);
    assert.equal(s.alpha, 0.003);
  });

  test('kick só aquece: nunca baixa um alpha maior', () => {
    const s = createSolver({}, { alpha0: 1, alphaDecay: 0.1, alphaMin: 0 });
    s.kick(0.5);
    assert.equal(s.alpha, 1);
    for (let i = 0; i < 30; i++) s.tick(createWorld(1));
    s.kick(0.5);
    assert.equal(s.alpha, 0.5);
  });
});

describe('solver — sub-passos', () => {
  test('N sub-passos somam dt = 1 por tick: corpo livre sem damping anda v por tick', () => {
    for (const substeps of [1, 2, 4]) {
      const w = createWorld(1);
      const b = addBody(w, { x: 0, y: 0, vx: 3, vy: 0, invMass: 1, halfW: 1, halfH: 1 });
      const s = createSolver({}, { substeps, integrator: { damping: 1 } });
      for (let i = 0; i < 10; i++) s.tick(w);
      assert.ok(Math.abs(w.data[b * STRIDE + X] - 30) < 1e-4, `substeps=${substeps}: x=${w.data[b * STRIDE + X]}`);
      assert.ok(Math.abs(w.data[b * STRIDE + VX] - 3) < 1e-6);
    }
  });

  test('cada sub-passo recomputa as forças (contributor chamado substeps vezes por tick, com dt = 1/N e o alpha do tick)', () => {
    const seen = [];
    const s = createSolver({ contributors: [{ apply: (_w, ctx) => seen.push([ctx.dt, ctx.alpha]) }] }, { substeps: 4, alpha0: 0.4 });
    s.tick(createWorld(1));
    assert.deepEqual(seen, [[0.25, 0.4], [0.25, 0.4], [0.25, 0.4], [0.25, 0.4]]);
  });
});
