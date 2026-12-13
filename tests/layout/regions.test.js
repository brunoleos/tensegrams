// Geometria das zonas e perfil de força das regiões (ESPECIFICACAO 6, R1–R4).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { queryZone, regionForce, rigidTarget, shrinkForNode } from '../../src/layout/regions.js';

const near = (a, b, m = '') => assert.ok(Math.abs(a - b) < 1e-9, `${m} ${a} ≠ ${b}`);

describe('queryZone — ponto mais próximo do núcleo e distância', () => {
  test('ponto', () => {
    const q = queryZone({ type: 'point', x: 10, y: 0 }, 13, 4);
    assert.equal(q.inside, false); near(q.nx, 10); near(q.ny, 0); near(q.d, 5);
  });
  test('reta infinita e segmento (o segmento corta nas pontas)', () => {
    const line = { type: 'line', ax: 0, ay: 0, bx: 10, by: 0 };
    const q1 = queryZone(line, 50, 7);
    near(q1.nx, 50); near(q1.d, 7);
    const q2 = queryZone({ ...line, type: 'segment' }, 50, 7);
    near(q2.nx, 10); near(q2.d, Math.hypot(40, 7));
  });
  test('círculo: dentro, a saída é a borda; fora, a distância até ela', () => {
    const c = { type: 'circle', x: 0, y: 0, r: 10 };
    const qi = queryZone(c, 3, 0);
    assert.equal(qi.inside, true); near(qi.nx, 10); near(qi.d, 0);
    const qo = queryZone(c, 0, -25);
    assert.equal(qo.inside, false); near(qo.ny, -10); near(qo.d, 15);
  });
  test('anel: no miolo vazio está fora (perto da borda de dentro)', () => {
    const r = { type: 'ring', x: 0, y: 0, r0: 10, r1: 20 };
    const q = queryZone(r, 4, 0);
    assert.equal(q.inside, false); near(q.nx, 10); near(q.d, 6);
    assert.equal(queryZone(r, 15, 0).inside, true);
  });
  test('retângulo: a saída de dentro é o lado mais próximo', () => {
    const z = { type: 'rect', x: 0, y: 0, w: 100, h: 40 };
    const q = queryZone(z, 90, 20);
    assert.equal(q.inside, true); near(q.nx, 100); near(q.ny, 20);
    const qo = queryZone(z, 130, 60);
    near(qo.nx, 100); near(qo.ny, 40); near(qo.d, Math.hypot(30, 20));
  });
  test('moldura: a faixa é o núcleo; o miolo está fora', () => {
    const z = { type: 'frame', x: 0, y: 0, w: 100, h: 100, band: 10 };
    assert.equal(queryZone(z, 5, 50).inside, true);
    const q = queryZone(z, 50, 50);
    assert.equal(q.inside, false); near(q.d, 40);
  });
  test('âncora desloca a zona', () => {
    const q = queryZone({ type: 'point', x: 10, y: 0 }, 113, 4, 100, 0);
    near(q.nx, 110); near(q.d, 5);
  });
});

describe('regionForce — perfil linear limitado (ADR-0011)', () => {
  const pt = { type: 'point', x: 0, y: 0 };
  const f = (effect, px, reach = 100, k = 4) => regionForce(effect, k, reach, queryZone(pt, px, 0), px, 0);
  test('atrair: zero no núcleo, sobe em linha reta na rampa, k além do alcance', () => {
    assert.deepEqual(f('attract', 0), [0, 0]);
    near(f('attract', 50)[0], -2, 'metade da rampa');
    near(f('attract', 100)[0], -4);
    near(f('attract', 900)[0], -4, 'limitada');
  });
  test('repelir: k no núcleo, cai em linha reta, zero na borda do alcance', () => {
    const disk = { type: 'circle', x: 0, y: 0, r: 20 };
    const g = (px) => regionForce('repel', 4, 100, queryZone(disk, px, 0), px, 0);
    near(g(5)[0], 4, 'dentro, para a saída');
    near(g(70)[0], 2, 'meio da rampa');
    assert.deepEqual(g(130), [0, 0]);
  });
  test('atrair: dentro de um núcleo com área (retângulo), nenhuma força — não puxa para a borda', () => {
    const z = { type: 'rect', x: 0, y: 0, w: 100, h: 100 };
    assert.deepEqual(regionForce('attract', 4, 50, queryZone(z, 90, 50), 90, 50), [0, 0]);
  });
  test('reach 0 é degrau: atrai com k fora do núcleo; repele só dentro', () => {
    near(f('attract', 3, 0)[0], -4);
    assert.deepEqual(f('repel', 3, 0), [0, 0]);
  });
});

describe('rigidTarget e shrinkForNode — regra rígida', () => {
  test('atrair: leva ao núcleo; já dentro, nada', () => {
    const z = { type: 'line', ax: 0, ay: 100, bx: 1, by: 100 };
    assert.deepEqual(rigidTarget('attract', 0, queryZone(z, 30, 40), 30, 40), [30, 100]);
    assert.equal(rigidTarget('attract', 0, queryZone(z, 30, 100), 30, 100), null);
  });
  test('repelir: empurra para fora do alcance pela saída mais curta', () => {
    const z = { type: 'rect', x: 0, y: 0, w: 100, h: 100 };
    const t = rigidTarget('repel', 20, queryZone(z, 95, 50), 95, 50);
    near(t[0], 120); near(t[1], 50);
    assert.equal(rigidTarget('repel', 20, queryZone(z, 130, 50), 130, 50), null);
    const ramp = rigidTarget('repel', 20, queryZone(z, 110, 50), 110, 50);
    assert.ok(ramp, 'na rampa (10 px do núcleo, alcance 20): também é empurrado');
    near(ramp[0], 120); near(ramp[1], 50);
  });
  test('retângulo e círculo encolhem para o nó caber inteiro', () => {
    assert.deepEqual(shrinkForNode({ type: 'rect', x: 0, y: 0, w: 100, h: 50 }, 20, 10), { type: 'rect', x: 20, y: 10, w: 60, h: 30 });
    assert.equal(shrinkForNode({ type: 'circle', x: 0, y: 0, r: 50 }, 20, 10).r, 30);
  });
});

describe('polígono (R4, contorno livre)', () => {
  // L (côncavo): o quadrado 0..200 sem o quarto de cima à direita
  const L = { type: 'polygon', points: [[0, 0], [100, 0], [100, 100], [200, 100], [200, 200], [0, 200]] };
  test('dentro: d 0, e a saída é a borda mais próxima', () => {
    const q = queryZone(L, 50, 20);
    assert.equal(q.inside, true);
    assert.equal(q.d, 0);
    assert.deepEqual([q.nx, q.ny], [50, 0]);
  });
  test('no recorte côncavo é fora; o mais próximo é a borda do recorte', () => {
    // (a 70 da borda vertical do recorte, a 60 da horizontal)
    const q = queryZone(L, 170, 40);
    assert.equal(q.inside, false);
    assert.deepEqual([q.nx, q.ny], [170, 100]);
    assert.ok(Math.abs(q.d - 60) < 1e-9);
  });
  test('fora: o ponto mais próximo pode ser um vértice', () => {
    const q = queryZone(L, -30, -40);
    assert.equal(q.inside, false);
    assert.deepEqual([q.nx, q.ny], [0, 0]);
    assert.ok(Math.abs(q.d - 50) < 1e-9);
  });
  test('relativo à âncora', () => {
    const q = queryZone(L, 1050, 1020, 1000, 1000);
    assert.equal(q.inside, true);
    assert.deepEqual([q.nx, q.ny], [1050, 1000]);
  });
  test('regra rígida: atrair leva ao contorno; repelir leva para fora do alcance', () => {
    assert.deepEqual(rigidTarget('attract', 0, queryZone(L, 170, 40), 170, 40), [170, 100]);
    assert.equal(rigidTarget('attract', 0, queryZone(L, 50, 20), 50, 20), null);
    const t = rigidTarget('repel', 10, queryZone(L, 50, 20), 50, 20);
    assert.deepEqual(t, [50, -10]);
  });
});
