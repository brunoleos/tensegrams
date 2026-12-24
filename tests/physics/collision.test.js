import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addBody, clearForces, STRIDE, X, Y, VX, VY, FX, FY, HALF_W } from '../../src/physics/world.js';
import { createCollision, layersIntersect } from '../../src/physics/collision.js';
import { integrate } from '../../src/physics/integrator.js';
import { createSolver } from '../../src/physics/solver.js';
import { createRegionForces } from '../../src/layout/region-engine.js';

const L = (...t) => new Set(t);

function overlapX(w, a, b) {
  const oa = a * STRIDE, ob = b * STRIDE;
  return (w.data[oa + HALF_W] + w.data[ob + HALF_W]) - Math.abs(w.data[ob + X] - w.data[oa + X]);
}

describe('physics/collision — contato P', () => {
  test('layersIntersect: só com tag em comum', () => {
    assert.ok(layersIntersect(L('a', 'b'), L('b')));
    assert.ok(!layersIntersect(L('a'), L('b')));
    assert.ok(!layersIntersect(L('a'), null));
  });

  test('par sobreposto sem camada em comum recebe força oposta no eixo de menor overlap', () => {
    const w = createWorld(4);
    const a = addBody(w, { x: 0, y: 0, halfW: 10, halfH: 10, layers: null });
    const b = addBody(w, { x: 12, y: 0, halfW: 10, halfH: 10, layers: null }); // overlap x=8
    const col = createCollision({ Kp: 0.5 });
    clearForces(w); col.apply(w);
    assert.ok(w.data[a * STRIDE + FX] < 0, 'a empurrado para -x');
    assert.ok(w.data[b * STRIDE + FX] > 0, 'b empurrado para +x');
    assert.equal(w.data[a * STRIDE + FX], -w.data[b * STRIDE + FX], 'força igual e oposta');
    assert.equal(w.data[b * STRIDE + FX], 4, 'f = Kp·penetração (0,5·8)');
  });

  // `layers` do corpo = camadas de sobreposição (spec sobreposicao).
  test('mesma camada de sobreposição, nenhuma força', () => {
    const w = createWorld(4);
    const a = addBody(w, { x: 0, halfW: 10, halfH: 10, layers: L('o', 'x') });
    const b = addBody(w, { x: 5, halfW: 10, halfH: 10, layers: L('o') });
    const col = createCollision();
    clearForces(w); col.apply(w);
    assert.equal(w.data[a * STRIDE + FX], 0);
    assert.equal(w.data[b * STRIDE + FX], 0);
  });

  test('camadas diferentes colidem (só camada em comum libera)', () => {
    const w = createWorld(4);
    const a = addBody(w, { x: 0, halfW: 10, halfH: 10, layers: L('a') });
    const b = addBody(w, { x: 5, halfW: 10, halfH: 10, layers: L('b') });
    const col = createCollision();
    clearForces(w); col.apply(w);
    assert.ok(w.data[a * STRIDE + FX] < 0 && w.data[b * STRIDE + FX] > 0);
  });

  test('massa: corpo pinado (invMass 0) não cede; o leve absorve o movimento', () => {
    const w = createWorld(4);
    const fixo = addBody(w, { x: 0, halfW: 10, halfH: 10, invMass: 0, layers: null });
    const livre = addBody(w, { x: 12, halfW: 10, halfH: 10, invMass: 1, layers: null });
    const col = createCollision({ Kp: 0.4 });
    for (let i = 0; i < 300; i++) {
      clearForces(w); col.apply(w); integrate(w, { damping: 0.6 });
    }
    assert.ok(Math.abs(w.data[fixo * STRIDE + X] - 0) < 1e-6, 'pinado não se moveu');
    assert.ok(w.data[livre * STRIDE + X] > 18, 'livre separou-se');
    assert.ok(overlapX(w, fixo, livre) < 0.5, 'overlap resolvido');
  });

  test('pairFilter exclui pares (exclusão de domínio injetada)', () => {
    const w = createWorld(4);
    const a = addBody(w, { x: 0, halfW: 10, halfH: 10, layers: null });
    const b = addBody(w, { x: 5, halfW: 10, halfH: 10, layers: null });
    const col = createCollision({ pairFilter: () => false });
    clearForces(w); col.apply(w);
    assert.equal(w.data[a * STRIDE + FX], 0, 'par filtrado não gera força');
  });
});

describe('physics/collision — contrato de pad (gap por lado)', () => {
  test('no rest não há overlap da PADDED BBox: gap >= halfA+halfB+2*pad (igual ao v1)', () => {
    // A colisão só empurra (nunca puxa); sem força oposta o gap fica >= contato
    // padded (e pode derivar além por inércia). O contrato é o limite inferior:
    // nenhuma sobreposição da BBox inflada por `pad` em cada lado.
    const w = createWorld(4);
    const a = addBody(w, { x: -5, halfW: 10, halfH: 10, layers: null, invMass: 1 });
    const b = addBody(w, { x: 5, halfW: 10, halfH: 10, layers: null, invMass: 1 });
    const pad = 8;
    const col = createCollision({ Kp: 0.3, pad });
    for (let i = 0; i < 1500; i++) { clearForces(w); col.apply(w); integrate(w, { damping: 0.5 }); }
    const gap = Math.abs(w.data[b * STRIDE + X] - w.data[a * STRIDE + X]);
    const minGap = 10 + 10 + 2 * pad; // 36 — contato da padded BBox
    assert.ok(gap >= minGap - 1e-3, `gap ${gap.toFixed(2)} >= ${minGap} (sem overlap padded)`);
  });
});

// Atrator central do motor: região interna (ponto na origem, perfil linear;
// inclinação k dentro do alcance de 600 px).
const central = (slots, k) => createRegionForces({ entries: [{
  zone: { type: 'point', x: 0, y: 0 }, effect: 'attract', k: k * 600, reach: 600,
  anchor: () => [0, 0], bodies: slots, groups: [],
}] });

describe('physics/collision — anel sob carga assenta sem ciclo-limite (R04/M0)', () => {
  // 6 corpos em anel, sobrepostos e puxados ao centro, com os parâmetros
  // default do motor (Kp 0,9, 2 sub-passos): a energia cinética vai a zero.
  // O termo integral mantinha um ciclo-limite (KE ≈ 3,7 perpétua na auditoria
  // do motor), e Kp 0,9 com 1 sub-passo vibra (KE ≈ 0,014).
  function ring() {
    const w = createWorld(8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addBody(w, { x: Math.cos(a) * 20, y: Math.sin(a) * 20, invMass: 1, halfW: 20, halfH: 15, layers: null });
    }
    const solver = createSolver({ contributors: [central([0, 1, 2, 3, 4, 5], 0.012), createCollision({ Kp: 0.9, pad: 12 })] },
      { integrator: { damping: 0.82, dampingOrder: 'after', velocityCap: 32 }, substeps: 2, alpha0: 1, alphaDecay: 0, alphaMin: 1 });
    for (let t = 0; t < 3000; t++) solver.tick(w);
    let ke = 0;
    for (let s = 0; s < 6; s++) { const o = s * STRIDE; ke += 0.5 * (w.data[o + VX] ** 2 + w.data[o + VY] ** 2); }
    return ke;
  }
  test('energia cinética < 1e-6 depois de 3000 ticks', () => {
    const ke = ring();
    assert.ok(ke < 1e-6, `KE=${ke}`);
  });
});
