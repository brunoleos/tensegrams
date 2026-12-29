// O cabo de uma aresta (spec posicionamento).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addBody, STRIDE, FX, FY } from '../../src/physics/world.js';
import { createCables } from '../../src/physics/contributors/cable.js';

// A força nos dois corpos de um cabo de (0, 0) a (x, y).
function pull(x, y, alpha = 1) {
  const w = createWorld(4), [a, b] = [[0, 0], [x, y]].map(([px, py]) => addBody(w, { x: px, y: py, invMass: 1, halfW: 5, halfH: 5 }));
  createCables({ cables: [{ a, b }], tension: 8, slack: 4 }).apply(w, { alpha });
  return [a, b].map((s) => [w.data[s * STRIDE + FX] + 0, w.data[s * STRIDE + FY] + 0]);
}

describe('physics/contributors/cable', () => {
  test('puxa os dois, com forças iguais e opostas, cada eixo por si', () => {
    assert.deepEqual(pull(300, -40), [[8, -8], [-8, 8]]);
  });
  test('a mesma força a qualquer distância; perto do alinhamento, afrouxa', () => {
    assert.deepEqual(pull(30, 0)[0], pull(3000, 0)[0]);
    assert.deepEqual(pull(1, 0)[0], [2, 0]);
    assert.deepEqual(pull(0, 0)[0], [0, 0]);
  });
  test('esfria com o motor', () => assert.deepEqual(pull(300, 0, 0.5)[0], [4, 0]));
});
