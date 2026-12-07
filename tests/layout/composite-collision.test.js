// Container como corpo composto (REQUISITOS F-0004, F-0005 A1/A2, M1):
// geometria do rect, gate de layer, split de pesos e a força do contributor
// de colisão composta.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { startLayoutV2 } from '../../src/layout/compile-world.js';
import {
  createHierarchy, createCoverage, createContainerSet, createCompositeCollision, createRegionAttractor,
} from '../../src/layout/container-bodies.js';
import { createWorld, addBody, clearForces, STRIDE, FX, FY, SHAPE, DOF } from '../../src/physics/world.js';

const ir = (src) => buildIR(parse(src));
const center = (r) => [r.x + r.width / 2, r.y + r.height / 2];
const interArea = (a, b) => {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
};

describe('rect do container (convenção do render)', () => {
  test('padding nos lados e embaixo, padding + header no topo; padding da DSL respeitado', () => {
    for (const [attr, pad] of [['', 24], [', padding: 40', 40]]) {
      const s = startLayoutV2(ir(`
connections:
  - [a1, a2]
A: { label: A${attr} }
a1: { parent: A, size: [60, 40] }
a2: { parent: A, size: [30, 70] }
`), { live: {} });
      for (let i = 0; i < 50; i++) s.tick();
      const A = s.containers.get('A');
      const kids = ['a1', 'a2'].map((id) => s.positions.get(id));
      const x0 = Math.min(...kids.map((r) => r.x)), y0 = Math.min(...kids.map((r) => r.y));
      const x1 = Math.max(...kids.map((r) => r.x + r.width)), y1 = Math.max(...kids.map((r) => r.y + r.height));
      const eq = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, `${m}: ${a} ≠ ${b} (padding ${pad})`);
      eq(A.x, x0 - pad, 'esquerda');
      eq(A.y, y0 - pad - 22, 'topo');
      eq(A.x + A.width, x1 + pad, 'direita');
      eq(A.y + A.height, y1 + pad, 'base');
    }
  });
});

// Container C (4 filhos) e uma folha L, nascendo sobrepostos, sem atrator
// central nem atrator-região: o deslocamento de cada lado é só a sua parte da
// separação.
function containerShare(wC, wL) {
  const g = ir(`
C: { weight: ${wC} }
c1: { parent: C, size: [40, 30] }
c2: { parent: C, size: [40, 30] }
c3: { parent: C, size: [40, 30] }
c4: { parent: C, size: [40, 30] }
L: { weight: ${wL}, size: [100, 100] }
`);
  const seedPositions = new Map([
    ['c1', { x: 0, y: 0, width: 40, height: 30 }], ['c2', { x: 50, y: 0, width: 40, height: 30 }],
    ['c3', { x: 0, y: 40, width: 40, height: 30 }], ['c4', { x: 50, y: 40, width: 40, height: 30 }],
    ['L', { x: 60, y: 0, width: 100, height: 100 }],
  ]);
  const s = startLayoutV2(g, { live: { center: 0, regionK: 0, velocityCap: 1e9, seedPositions, seedAlpha: 1 } });
  const c0 = center(s.containers.get('C')), l0 = center(s.positions.get('L'));
  for (let i = 0; i < 600; i++) s.tick();
  const c1 = center(s.containers.get('C')), l1 = center(s.positions.get('L'));
  const dc = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]), dl = Math.hypot(l1[0] - l0[0], l1[1] - l0[1]);
  assert.ok(dc + dl > 1, 'o par se separou');
  assert.equal(interArea(s.containers.get('C'), s.positions.get('L')), 0, 'sem sobreposição no fim');
  return dc / (dc + dl);
}

describe('container × folha: pesos dos nós (F-0005 A2, ESPECIFICACAO S5)', () => {
  test('(1, 0): a folha de peso 0 absorve tudo; o container não anda', () => {
    assert.ok(containerShare(1, 0) < 0.01);
  });
  test('(0, 1): o container de peso 0 absorve tudo', () => {
    assert.ok(containerShare(0, 1) > 0.99);
  });
  test('pesos iguais: cada lado absorve metade', () => {
    const share = containerShare(0, 0);
    assert.ok(Math.abs(share - 0.5) < 0.05, `fração do container ${share.toFixed(3)}`);
  });
});

// S3: camada de sobreposição em comum libera a sobreposição só entre os
// membros. Membros de um container não herdam a camada dele.
describe('container × folha com camada de sobreposição (ESPECIFICACAO S3)', () => {
  function overlapRun(src) {
    const seedPositions = new Map([
      ['c1', { x: 0, y: 0, width: 40, height: 30 }], ['c2', { x: 50, y: 0, width: 40, height: 30 }],
      ['L', { x: 20, y: 0, width: 100, height: 100 }],
    ]);
    const s = startLayoutV2(ir(src), { live: { center: 0, regionK: 0, seedPositions, seedAlpha: 1 } });
    const P = () => ({ C: s.containers.get('C'), L: s.positions.get('L'), c1: s.positions.get('c1'), c2: s.positions.get('c2') });
    const before = P();
    for (let i = 0; i < 300; i++) s.tick();
    return { before, after: P() };
  }

  test('todos na mesma camada (container, filhos e folha): nada os separa', () => {
    const { before, after } = overlapRun(`
C: { overlap: [p] }
c1: { parent: C, overlap: [p], size: [40, 30] }
c2: { parent: C, overlap: [p], size: [40, 30] }
L: { overlap: [p], size: [100, 100] }
`);
    const b = interArea(before.C, before.L), a = interArea(after.C, after.L);
    assert.ok(b > 0);
    assert.ok(Math.abs(a - b) < 1e-6, `sobreposição ${b} → ${a}`);
  });

  test('container e folha na mesma camada, filhos fora dela: a folha sai de cima dos filhos', () => {
    const { before, after } = overlapRun(`
C: { overlap: [p] }
c1: { parent: C, size: [40, 30] }
c2: { parent: C, size: [40, 30] }
L: { overlap: [p], size: [100, 100] }
`);
    assert.ok(interArea(before.c1, before.L) > 0 && interArea(before.c2, before.L) > 0);
    assert.equal(interArea(after.c1, after.L), 0, 'c1 não pode ficar sob L');
    assert.equal(interArea(after.c2, after.L), 0, 'c2 não pode ficar sob L');
  });

  test('sem camada: container e folha se separam', () => {
    const { after } = overlapRun(`
C: { label: C }
c1: { parent: C, size: [40, 30] }
c2: { parent: C, size: [40, 30] }
L: { size: [100, 100] }
`);
    assert.equal(interArea(after.C, after.L), 0);
  });
});

// Força do contributor, num World montado à mão: dois containers sobrepostos
// em x (A com 2 filhos, B com 1) e uma folha aninhada em B.
describe('createCompositeCollision — força', () => {
  function build(src, rects) {
    const g = ir(src);
    const world = createWorld(8);
    const idToSlot = new Map();
    for (const [id, r] of Object.entries(rects)) {
      idToSlot.set(id, addBody(world, { x: r[0], y: r[1], invMass: 1, halfW: r[2] / 2, halfH: r[3] / 2, kind: SHAPE.RECT, dof: DOF.FREE2, layers: null }));
    }
    const H = createHierarchy(g);
    const layerSets = new Map(g.nodes.map((n) => [n.id, n.overlap.size ? n.overlap : null]));
    const layersOf = (id) => layerSets.get(id) || null;
    const set = createContainerSet(g, H, idToSlot);
    const cc = createCompositeCollision({ set, H, idToSlot, layersOf, covered: createCoverage(H, layersOf), Kp: 1, pad: 0 });
    clearForces(world);
    cc.apply(world);
    const f = (id) => { const o = idToSlot.get(id) * STRIDE; return [world.data[o + FX], world.data[o + FY]]; };
    return { f, rects: cc.rects };
  }

  test('par de containers: força 2·Kp·pen·0,5 por lado, inteira em cada descendente (o grupo translada como um corpo), aplicada uma vez', () => {
    // A: filhos a1, a2 (rect x de -24-… ), B: filho b1. Pesos iguais (0,5/0,5).
    const { f, rects } = build(`
A: { label: A }
B: { label: B }
a1: { parent: A, size: [40, 20] }
a2: { parent: A, size: [40, 20] }
b1: { parent: B, size: [40, 20] }
`, { a1: [0, 0, 40, 20], a2: [0, 40, 40, 20], b1: [80, 20, 40, 20] });
    const A = rects.get('A'), B = rects.get('B');
    const ox = Math.min(A.x + A.width, B.x + B.width) - Math.max(A.x, B.x);
    const oy = Math.min(A.y + A.height, B.y + B.height) - Math.max(A.y, B.y);
    assert.ok(ox > 0 && ox < oy, 'sobrepostos, menor penetração em x');
    const F = 2 * 1 * ox * 0.5; // por lado
    assert.ok(Math.abs(f('a1')[0] + F) < 1e-9, `a1 fx=${f('a1')[0]} esperado ${-F}`);
    assert.ok(Math.abs(f('a2')[0] + F) < 1e-9, `a2 fx=${f('a2')[0]}`);
    assert.ok(Math.abs(f('b1')[0] - F) < 1e-9, `b1 fx=${f('b1')[0]} esperado ${F}`);
    for (const id of ['a1', 'a2', 'b1']) assert.equal(f(id)[1], 0);
  });

  // S3: A e B podem se sobrepor (camada comum); A1 (em A) e B1 (em B) não
  // estão na camada. Folhas a e b a 30 px (não colidem entre si; o colisor de
  // folhas nem está aqui). Contornos: A1 [−24, 84], B1 [66, 174] em x →
  // sobrepostos 18 px. Só A1×B1 empurra: o contorno de A/B é dispensado
  // (unidades), mas containers mais fundos continuam se separando.
  test('containers que podem se sobrepor: só os contornos das unidades são dispensados; containers mais fundos colidem', () => {
    const { f, rects } = build(`
A: { overlap: [conts] }
B: { overlap: [conts] }
A1: { parent: A }
B1: { parent: B }
a: { parent: A1, size: [60, 40] }
b: { parent: B1, size: [60, 40] }
`, { a: [30, 20, 60, 40], b: [120, 20, 60, 40] });
    const A1 = rects.get('A1'), B1 = rects.get('B1');
    const ox = Math.min(A1.x + A1.width, B1.x + B1.width) - Math.max(A1.x, B1.x);
    assert.ok(Math.abs(ox - 18) < 1e-9, `A1 e B1 sobrepostos 18 px em x (veio ${ox})`);
    const F = 2 * 1 * ox * 0.5;
    assert.ok(Math.abs(f('a')[0] + F) < 1e-9, `a fx=${f('a')[0]}, esperado ${-F} (só A1×B1)`);
    assert.ok(Math.abs(f('b')[0] - F) < 1e-9, `b fx=${f('b')[0]}, esperado ${F} (só A1×B1)`);
  });

  test('cobertura: folha dentro de B não é empurrada direto pelo container A quando A e B colidem', () => {
    // A×B colidem (nenhuma camada de sobreposição); essa colisão já os separa.
    const { f } = build(`
A: { label: A }
B: { label: B }
a1: { parent: A, size: [40, 20] }
b1: { parent: B, size: [40, 20] }
b2: { parent: B, size: [40, 20] }
`, { a1: [0, 0, 40, 20], b1: [50, 0, 40, 20], b2: [50, 60, 40, 20] });
    // Só a força A×B: a mesma em b1 e b2.
    const [b1x] = f('b1'), [b2x] = f('b2');
    assert.ok(b1x > 0, 'B empurrado para a direita');
    assert.ok(Math.abs(b1x - b2x) < 1e-9, `b1 fx=${b1x} ≠ b2 fx=${b2x}: b1 recebeu força direta de A`);
  });
});

// Atrator-região direto: antes só morria de tabela, por testes de bancada
// ("0 violações"), e deixou de morrer quando a força composta foi corrigida.
describe('createRegionAttractor — força', () => {
  function region(alpha) {
    const g = ir(`
C: {}
c1: { parent: C, size: [20, 20] }
c2: { parent: C, size: [20, 20] }
`);
    const world = createWorld(4);
    const idToSlot = new Map([
      ['c1', addBody(world, { x: 0, y: 0, invMass: 1, halfW: 10, halfH: 10, kind: SHAPE.RECT, dof: DOF.FREE2, layers: null })],
      ['c2', addBody(world, { x: 100, y: 40, invMass: 1, halfW: 10, halfH: 10, kind: SHAPE.RECT, dof: DOF.FREE2, layers: null })],
    ]);
    const set = createContainerSet(g, createHierarchy(g), idToSlot);
    clearForces(world);
    createRegionAttractor({ set, k: 0.1 }).apply(world, { alpha });
    const f = (id) => { const o = idToSlot.get(id) * STRIDE; return [world.data[o + FX], world.data[o + FY]]; };
    return { c1: f('c1'), c2: f('c2') };
  }

  test('puxa cada membro para o centróide do grupo, proporcional à distância', () => {
    // Centróide (50, 20): c1 está a (−50, −20) dele, c2 a (+50, +20).
    const { c1, c2 } = region(1);
    assert.deepEqual(c1.map((v) => +v.toFixed(9)), [5, 2]);
    assert.deepEqual(c2.map((v) => +v.toFixed(9)), [-5, -2]);
  });

  test('escala com alpha (esfria junto com o motor)', () => {
    const { c1 } = region(0.25);
    assert.deepEqual(c1.map((v) => +v.toFixed(9)), [1.25, 0.5]);
  });
});
