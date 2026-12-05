// Observáveis da sessão do motor (REQUISITOS F-0002 A4, F-0005 A6, M3):
// bounds, energia cinética, limite de velocidade e forças por tag ligadas
// pela DSL. Tudo medido pela saída da sessão, sem olhar o World.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { startLayoutV2 } from '../../src/layout/compile-world.js';

const ir = (src) => buildIR(parse(src));
const center = (r) => [r.x + r.width / 2, r.y + r.height / 2];

function settle(s, maxTicks = 3000) {
  let ended = false;
  s.on('end', () => { ended = true; });
  for (let t = 0; !ended && t < maxTicks; t++) s.tick();
  return ended;
}

describe('session.bounds', () => {
  test('é a união exata dos rects de nós e containers', () => {
    const s = startLayoutV2(ir(`
connections:
  - [a, b]
  - [b, c]
box: {}
a: { parent: box, nodeLayers: [g], size: [90, 30] }
b: { parent: box, nodeLayers: [g], size: [40, 70] }
c: { nodeLayers: [g], size: [130, 20] }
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
    const s = startLayoutV2(ir(`
connections:
  - [a, b]
a: { pin: [0, 0], nodeLayers: [g], size: [40, 30] }
b: { nodeLayers: [g], size: [40, 30] }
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
    const nodes = Array.from({ length: N }, (_, i) => `n${i}: { nodeLayers: [g], size: [200, 100] }`).join('\n');
    const seedPositions = new Map(Array.from({ length: N }, (_, i) => [`n${i}`, { x: i * 0.5, y: i * 0.25, width: 200, height: 100 }]));
    const s = startLayoutV2(ir(nodes + '\n'), { live: { seedPositions, seedAlpha: 1 } });
    let vmax = 0;
    s.on('tick', () => { vmax = Math.max(vmax, s.maxSpeed); });
    for (let t = 0; t < 200; t++) s.tick();
    assert.ok(vmax > 16, `o cenário precisa empurrar forte (vmax=${vmax})`);
    assert.ok(vmax <= 32 * Math.SQRT2 + 1e-6, `vmax=${vmax}`);
  });
});

describe('attractTo da DSL chega ao motor (F-0005 A6)', () => {
  // `x` é puxado para o nó pinado com a tag `svc`; o atrator central o puxa
  // para a origem. Intensidade maior → x fica mais perto do alvo. Intensidade
  // acima de 1 não é grampeada (antes o exemplo `forces` perdia 2 e 3).
  const src = (attr) => `
t: { pin: [200, 0], viewLayers: [svc], size: [40, 30] }
x: { size: [40, 30]${attr} }
`;
  const distToTarget = (attr) => {
    const s = startLayoutV2(ir(src(attr)), { live: {} });
    settle(s);
    const [x, y] = center(s.positions.get('x'));
    return Math.hypot(x - 220, y - 15);
  };
  test('sem attractTo < intensidade 1 < intensidade 3 (distância ao alvo)', () => {
    const none = distToTarget('');
    const one = distToTarget(', attractTo: { svc: 1 }');
    const three = distToTarget(', attractTo: { svc: 3 }');
    assert.ok(one < none - 20, `1: ${one.toFixed(1)} vs nenhum: ${none.toFixed(1)}`);
    assert.ok(three < one - 20, `3: ${three.toFixed(1)} vs 1: ${one.toFixed(1)}`);
  });
});
