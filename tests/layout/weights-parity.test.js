// Peso do nó = split POR PAR (spec sobreposicao,
// ADR-0021): o lado de peso maior absorve 0,5 − diferença/2 da separação;
// sem `weight`, vale o padrão da config (collision.weight, 0,5).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { adapter } from '../../src/layout/adapters/live/index.js';
import { buildIR } from '../../src/dsl/ir.js';
import { parse } from '../../src/dsl/parser.js';

// Dois nós sobrepostos e nada mais (sem atrator central): o deslocamento de
// cada um é só a parte da separação que ele absorve. Sem limite de velocidade
// no v2, para o limite não cortar o chute do lado mais leve.
function shareOfA(src, collision = {}) {
  const ir = buildIR(parse(src));
  const seedPositions = new Map([
    ['a', { x: -50, y: -20, width: 100, height: 40 }],
    ['b', { x: -20, y: -20, width: 100, height: 40 }],
  ]);
  const s = adapter.start(ir, { collision, live: { center: 0, velocityCap: 1e9, seedPositions, seedAlpha: 1 } });
  const c = (id) => { const r = s.positions.get(id); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const a0 = c('a'), b0 = c('b');
  for (let i = 0; i < 600; i++) s.tick();
  const a1 = c('a'), b1 = c('b');
  const da = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
  const db = Math.hypot(b1[0] - b0[0], b1[1] - b0[1]);
  assert.ok(da + db > 1, 'o par se separou');
  return da / (da + db);
}

const CASES = [
  ['sem weight: padrão 0,5 dos dois lados → 50/50', 'a: { size: [6.25 * line, 2.5 * line] }\nb: { size: [6.25 * line, 2.5 * line] }\n', 0.5, {}],
  ['(1, 0): o lado de peso 0 absorve tudo', 'a: { size: [6.25 * line, 2.5 * line], weight: 1 }\nb: { size: [6.25 * line, 2.5 * line], weight: 0 }\n', 0, {}],
  ['(0,75, 0,25): diferença 0,5 → 25% / 75%', 'a: { size: [6.25 * line, 2.5 * line], weight: 0.75 }\nb: { size: [6.25 * line, 2.5 * line], weight: 0.25 }\n', 0.25, {}],
  ['(1, padrão): o de peso 1 ainda cede um quarto', 'a: { size: [6.25 * line, 2.5 * line], weight: 1 }\nb: { size: [6.25 * line, 2.5 * line] }\n', 0.25, {}],
  ['pesos iguais altos → 50/50', 'a: { size: [6.25 * line, 2.5 * line], weight: 1 }\nb: { size: [6.25 * line, 2.5 * line], weight: 1 }\n', 0.5, {}],
  // O padrão da config vale para quem não declara: a (sem weight) pesa 1.
  ['collision.weight 1 contra weight 0 → a não cede', 'a: { size: [6.25 * line, 2.5 * line] }\nb: { size: [6.25 * line, 2.5 * line], weight: 0 }\n', 0, { weight: 1 }],
];

describe('pesos dos nós — divisão da separação', () => {
  for (const [name, src, expected, collision] of CASES) {
    test(name, () => {
      const got = shareOfA(src, collision);
      assert.ok(Math.abs(got - expected) < 0.02, `fração de a ${got.toFixed(3)}, esperado ${expected}`);
    });
  }
});

describe('pesos dos nós — lado imóvel', () => {
  // Modo 'flow' (nada congela no arrasto). Nó arrastado (massa infinita)
  // contra container de peso 1 e contra folha de peso 1: o split cederia 0 ao
  // lado pesado, mas com um lado imóvel a força é igual e oposta e o pesado
  // sai da frente.
  const SRC = `
C: { weight: 1 }
c1: { parent: C, size: [4 * line, 2.5 * line] }
heavy: { size: [4 * line, 2.5 * line], weight: 1 }
d: { size: [4 * line, 2.5 * line], weight: 0 }
`;
  for (const target of ['C', 'heavy']) {
    test(`arrastar sobre ${target === 'C' ? 'container' : 'folha'} de peso 1 o empurra`, () => {
      const ir = buildIR(parse(SRC));
      const s = adapter.start(ir, { live: { interactionMode: 'flow' } });
      for (let i = 0; i < 300; i++) s.tick();
      const rectOf = (id) => s.positions.get(id) || s.containers.get(id);
      const before = { ...rectOf(target) };
      const dr = s.positions.get('d');
      const cx = before.x + before.width / 2 - dr.width / 2, cy = before.y + before.height / 2 - dr.height / 2;
      for (let i = 0; i < 120; i++) { s.update({ drag: { id: 'd', x: cx, y: cy } }); s.tick(); }
      const after = rectOf(target);
      const moved = Math.hypot(after.x - before.x, after.y - before.y);
      assert.ok(moved > 20, `${target} deveria ceder ao nó arrastado; andou ${moved.toFixed(1)} px`);
      s.update({ release: 'd' });
    });
  }
});
