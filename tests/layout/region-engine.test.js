// Regiões aplicadas ao World (src/layout/region-engine.js): forças no perfil
// linear, regra rígida, ordem por eixo, e as regiões internas (atrator
// central e coesão de container).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addBody, clearForces, STRIDE, X, Y, FX, FY } from '../../src/physics/world.js';
import {
  createRegionForces, createRigidRegion, createOrderConstraint, anchorOfSlots, anchorOfSlot,
} from '../../src/layout/region-engine.js';

const pos = (w, s) => [w.data[s * STRIDE + X], w.data[s * STRIDE + Y]];
const force = (w, s) => [w.data[s * STRIDE + FX], w.data[s * STRIDE + FY]];
const round = (v) => v.map((x) => +x.toFixed(9));
const body = (w, x, y, extra = {}) => addBody(w, { x, y, halfW: 10, halfH: 10, invMass: 1, ...extra });
const point = { type: 'point', x: 0, y: 0 };

describe('createRegionForces', () => {
  // Coesão de container: ponto no centróide dos descendentes. Dentro do
  // alcance, a força é inclinação × distância (o mesmo atrator de antes).
  function cohesion(alpha) {
    const w = createWorld(4);
    const a = body(w, 0, 0), b = body(w, 100, 40);
    const rf = createRegionForces({ entries: [{
      zone: point, effect: 'attract', k: 0.1 * 1000, reach: 1000,
      anchor: anchorOfSlots([a, b]), bodies: [a, b], groups: [],
    }] });
    clearForces(w); rf.apply(w, { alpha });
    return { a: force(w, a), b: force(w, b) };
  }
  test('coesão: puxa cada membro ao centróide, proporcional à distância dentro do alcance', () => {
    const { a, b } = cohesion(1);
    assert.deepEqual(round(a), [5, 2]);
    assert.deepEqual(round(b), [-5, -2]);
  });
  test('escala com alpha (esfria junto com o motor)', () => {
    assert.deepEqual(round(cohesion(0.25).a), [1.25, 0.5]);
  });
  test('limitada além do alcance (perfil linear, ADR-0011)', () => {
    const w = createWorld(2);
    const s = body(w, 5000, 0);
    const rf = createRegionForces({ entries: [{ zone: point, effect: 'attract', k: 7, reach: 600, anchor: () => [0, 0], bodies: [s], groups: [] }] });
    clearForces(w); rf.apply(w, { alpha: 1 });
    assert.deepEqual(round(force(w, s)), [-7, 0]);
  });
  test('corpo imóvel (pin) não recebe força; grupo recebe a mesma força em cada membro', () => {
    const w = createWorld(4);
    const p = body(w, 50, 0, { invMass: 0 }), g1 = body(w, 200, 0), g2 = body(w, 220, 0);
    const rf = createRegionForces({ entries: [{ zone: point, effect: 'attract', k: 4, reach: 100, anchor: () => [0, 0], bodies: [p], groups: [[g1, g2]] }] });
    clearForces(w); rf.apply(w, { alpha: 1 });
    assert.deepEqual(force(w, p), [0, 0]);
    assert.deepEqual(round(force(w, g1)), [-4, 0]);
    assert.deepEqual(round(force(w, g1)), round(force(w, g2)));
  });
  test('âncora num corpo: a zona anda com ele', () => {
    const w = createWorld(2);
    const hub = body(w, 300, 0), s = body(w, 300, 50);
    const rf = createRegionForces({ entries: [{ zone: point, effect: 'repel', k: 4, reach: 100, anchor: anchorOfSlot(hub), bodies: [s], groups: [] }] });
    clearForces(w); rf.apply(w, { alpha: 1 });
    assert.deepEqual(round(force(w, s)), [0, 2]);
  });
});

describe('createRigidRegion', () => {
  test('reta rígida: o centro vai para a reta', () => {
    const w = createWorld(1);
    const s = body(w, 30, 77);
    createRigidRegion({ slot: s, zone: { type: 'line', ax: 0, ay: 300, bx: 1, by: 300 }, effect: 'attract', reach: 0 }).apply(w);
    assert.deepEqual(pos(w, s), [30, 300]);
  });
  test('retângulo rígido: o nó inteiro fica dentro (o núcleo encolhe a meia-extensão)', () => {
    const w = createWorld(1);
    const s = body(w, 500, -50);
    createRigidRegion({ slot: s, zone: { type: 'rect', x: 0, y: 0, w: 200, h: 200 }, effect: 'attract', reach: 0 }).apply(w);
    assert.deepEqual(pos(w, s), [190, 10]);
  });
  test('repelir rígido: sai para fora do alcance', () => {
    const w = createWorld(1);
    const s = body(w, 10, 0);
    createRigidRegion({ slot: s, zone: { type: 'circle', x: 0, y: 0, r: 50 }, effect: 'repel', reach: 30 }).apply(w);
    assert.deepEqual(round(pos(w, s)), [80, 0]);
  });
});

describe('createOrderConstraint', () => {
  test('grupos fora de ordem trocam de lado e ficam separados no eixo', () => {
    const w = createWorld(3);
    const a = body(w, 100, 0), b = body(w, 0, 0);   // a (ordem 1) está à direita de b (ordem 2)
    createOrderConstraint({ axis: 'x', groups: [[a], [b]], pad: 5, passes: 1 }).apply(w);
    const [ax] = pos(w, a), [bx] = pos(w, b);
    assert.ok(bx - ax >= 10 + 10 + 10 - 1e-9, `a=${ax} b=${bx}`);
  });
  test('corpo imóvel não cede: o outro faz todo o ajuste', () => {
    const w = createWorld(3);
    const a = body(w, 0, 0, { invMass: 0 }), b = body(w, 5, 0);
    createOrderConstraint({ axis: 'x', groups: [[a], [b]], pad: 0, passes: 1 }).apply(w);
    assert.deepEqual(pos(w, a), [0, 0]);
    assert.deepEqual(pos(w, b), [20, 0]);
  });
  test('perpendicular ao eixo nada muda; mesma posição na ordem não se ordena', () => {
    const w = createWorld(3);
    const a = body(w, 0, 0), b = body(w, 0, 300);
    createOrderConstraint({ axis: 'x', groups: [[a, b]], pad: 0, passes: 1 }).apply(w);
    assert.deepEqual(pos(w, a), [0, 0]);
    assert.deepEqual(pos(w, b), [0, 300]);
  });
});
