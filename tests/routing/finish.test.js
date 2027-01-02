// Raio dos vértices e curva (spec arestas).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { cornerRadii as radii, curveOf as curve, sampled } from '../../src/routing/finish.js';
import { DEFAULT_CONFIG } from '../_util/config.js';
import { enters } from '../_util/routes.js';

const cornerRadii = (...a) => radii(...a, DEFAULT_CONFIG.view.seen), curveOf = (...a) => curve(...a, DEFAULT_CONFIG.curve);

const P = (x, y) => ({ x, y });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

describe('raio dos vértices', () => {
  const L = [P(0, 0), P(100, 0), P(100, 100)];
  test('o pedido, quando cabe; zero deixa vivo', () => {
    near(cornerRadii(L, 8, [12, 12], [])[0], 8);
    assert.deepEqual(cornerRadii(L, 0, [12, 12], []), [0]);
  });
  test('não alcança a seta: num canto reto, o arco começa a um raio do vértice', () => {
    near(cornerRadii(L, 500, [12, 30], [])[0], 70);
    near(cornerRadii([P(0, 0), P(20, 0), P(20, 100)], 500, [12, 12], [])[0], 8);
  });
  test('dois vértices dividem o trecho entre eles', () => {
    assert.deepEqual(cornerRadii([P(0, 0), P(100, 0), P(100, 40), P(200, 40)], 500, [0, 0], []).map(Math.round), [20, 20]);
  });
  test('num vértice aberto, o mesmo raio pede menos trecho', () => {
    // giro de 53,13 graus: o arco de raio 100 começa a 50 do vértice, que é o que cabe
    near(cornerRadii([P(0, 0), P(50, 0), P(80, 40)], 500, [0, 0], [])[0], 100);
  });
  test('diminui até não encostar num nó', () => {
    const r = cornerRadii([P(0, 0), P(100, 0), P(100, 100)], 90, [0, 0], [{ x: 20, y: 20, width: 60, height: 60 }])[0];
    assert.ok(r > 10 && r < 90, String(r));
    const arc = Array.from({ length: 31 }, (_, i) => (i * Math.PI) / 60).map((a) => P(100 - r + r * Math.sin(a), r - r * Math.cos(a)));
    assert.equal(enters(arc, { x: 20, y: 20, width: 60, height: 60 }), false);
  });
});

test('o arco só encolhe por quem ele toca, e não por quem está atrás dele', () => {
  const at = (x, y) => cornerRadii([P(0, 0), P(100, 0), P(100, 100)], 90, [0, 0], [{ x, y, width: 10, height: 10 }])[0];
  assert.ok(Math.abs(at(45, 42) - 90) < 1e-6, 'entre o arco e a corda que liga as suas pontas');
  assert.ok(at(72, 18) < 80, 'do lado de fora do arco');
});

describe('curva', () => {
  const down = P(0, 1), up = P(0, -1);
  test('sai e chega na direção dos tocos, sem trecho reto', () => {
    const c = curveOf([P(0, 0), P(0, 24), P(100, 76), P(100, 100)], down, up, [24, 24], []);
    assert.equal(c.length, 1);
    const [[c1, c2, end]] = c;
    assert.deepEqual([c1.x, c2.x, end], [0, 100, P(100, 100)]);
    assert.ok(c1.y >= 24 && c2.y <= 76);
  });
  test('numa rota com vértices, passa por eles sem quina', () => {
    const line = [P(0, 0), P(0, 24), P(80, 60), P(80, 200), P(0, 260), P(0, 284)], c = curveOf(line, down, up, [24, 24], []);
    assert.deepEqual(c.map((s) => s[2]), [P(80, 60), P(80, 200), P(0, 284)]);
    for (let i = 0; i + 1 < c.length; i++) {
      const p = c[i][2], a = P(p.x - c[i][1].x, p.y - c[i][1].y), b = P(c[i + 1][0].x - p.x, c[i + 1][0].y - p.y);
      assert.ok(Math.abs(a.x * b.y - a.y * b.x) < 1e-6 * Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y) && a.x * b.x + a.y * b.y > 0, `quina em ${JSON.stringify(p)}`);
    }
  });
  test('se encostaria num nó, fica mais perto da linha, que já o contorna', () => {
    // a linha desce rente ao nó, e o S da curva começa mais alto que ela
    const line = [P(0, 0), P(24, 0), P(276, 100), P(300, 100)], node = { x: 80, y: -30, width: 30, height: 50 };
    const [loose, tight] = [[], [node]].map((nodes) => curveOf(line, P(1, 0), P(-1, 0), [24, 24], nodes));
    assert.equal(enters(sampled(line[0], loose, 30), node), true, 'sem olhar o nó, passaria por cima');
    assert.equal(enters(sampled(line[0], tight, 30), node), false);
  });
});
