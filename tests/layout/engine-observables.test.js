// Observáveis da sessão do motor (specs posicionamento e regioes):
// bounds, energia cinética, limite de velocidade e forças por tag ligadas
// pela DSL. Tudo medido pela saída da sessão, sem olhar o World.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { startLayoutV2 } from '../../src/layout/compile-world.js';
import { startNested } from '../../src/layout/nested.js';
import { pinnedIR, startPinned } from '../_util/session-pins.js';

const ir = (src) => pinnedIR(src);
const center = (r) => [r.x + r.width / 2, r.y + r.height / 2];

function settle(s, maxTicks = 3000) {
  let ended = false;
  s.on('end', () => { ended = true; });
  for (let t = 0; !ended && t < maxTicks; t++) s.tick();
  return ended;
}

describe('session.bounds', () => {
  test('é a união exata dos rects de nós e containers', () => {
    const s = startPinned(startNested, ir(`
connections:
  - [a, b]
  - [b, c]
box: {}
a: { parent: box, size: [5.5 * line, 2 * line] }
b: { parent: box, size: [2.5 * line, 4.5 * line] }
c: { size: [8 * line, 1 * line] }
`), { live: {} });
    settle(s);
    const rects = [...s.positions.values(), ...s.containers.values()];
    const x0 = Math.min(...rects.map((r) => r.x)), y0 = Math.min(...rects.map((r) => r.y));
    const x1 = Math.max(...rects.map((r) => r.x + r.width)), y1 = Math.max(...rects.map((r) => r.y + r.height));
    const b = s.bounds;
    for (const [k, v] of [['x', x0], ['y', y0], ['width', x1 - x0], ['height', y1 - y0]]) {
      assert.ok(Math.abs(b[k] - v) < 1e-9, `bounds.${k}=${b[k]} esperado ${v}`);
    }
  });
});

describe('energia cinética e repouso', () => {
  test('com nó pinado, a energia cinética é finita e vai a ~0 no end', () => {
    const s = startPinned(startLayoutV2, ir(`
connections:
  - [a, b]
a: { size: [2.5 * line, 2 * line] }   # @20,15
b: { size: [2.5 * line, 2 * line] }
`), { live: {} });
    assert.ok(settle(s), 'end emitido');
    assert.ok(Number.isFinite(s.kineticEnergy), `KE=${s.kineticEnergy}`);
    assert.ok(s.kineticEnergy < 0.05, `KE=${s.kineticEnergy}`);
  });
});

describe('limite de velocidade (32 px/tick por eixo, sem mola)', () => {
  test('12 nós grandes nascendo empilhados no mesmo ponto não passam do limite', () => {
    // Empilhados DE VERDADE (semente explícita): a semente por stress já os
    // espalharia e o limite nunca seria exercido.
    const N = 12;
    const nodes = Array.from({ length: N }, (_, i) => `n${i}: { size: [12.5 * line, 6.25 * line] }`).join('\n');
    const seedPositions = new Map(Array.from({ length: N }, (_, i) => [`n${i}`, { x: i * 0.5, y: i * 0.25, width: 200, height: 100 }]));
    const s = startPinned(startLayoutV2, ir(nodes + '\n'), { live: { seedPositions, seedAlpha: 1 } });
    let vmax = 0;
    s.on('tick', () => { vmax = Math.max(vmax, s.maxSpeed); });
    for (let t = 0; t < 200; t++) s.tick();
    assert.ok(vmax > 16, `o cenário precisa empurrar forte (vmax=${vmax})`);
    assert.ok(vmax <= 32 * Math.SQRT2 + 1e-6, `vmax=${vmax}`);
  });
});

describe('região ancorada numa camada chega ao motor (spec regioes)', () => {
  // `x` é puxado para o centro da camada `svc` (o nó fixo t); o atrator
  // central o puxa para o centro da cena, que fica entre t e u (fixo, longe).
  // k maior → x fica mais perto do alvo.
  const src = (attr) => `
t: { viewLayers: [svc], size: [2.5 * line, 2 * line] }   # @220,15
u: { size: [2.5 * line, 2 * line] }   # @-400,15
x: { size: [2.5 * line, 2 * line]${attr} }
`;
  const distToTarget = (attr) => {
    const s = startPinned(startLayoutV2, ir(src(attr)), { live: {} });
    settle(s);
    const [x, y] = center(s.positions.get('x'));
    return Math.hypot(x - 220, y - 15);
  };
  test('sem região < k 2 < k 6 (distância ao alvo)', () => {
    const reg = (k) => `, region: { shape: point, k: ${k}, reach: 25 * line, anchor: { layer: svc } }`;
    const none = distToTarget('');
    const one = distToTarget(reg(2));
    const three = distToTarget(reg(6));
    assert.ok(one < none - 20, `1: ${one.toFixed(1)} vs nenhum: ${none.toFixed(1)}`);
    assert.ok(three < one - 20, `3: ${three.toFixed(1)} vs 1: ${one.toFixed(1)}`);
  });
});
