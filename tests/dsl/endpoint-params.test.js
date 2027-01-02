// O bloco de uma ponta: valores aceitos e quem vence quem (spec pontas-de-aresta).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readEndBlock, readEndParam, endLengths, endParams, lengthOf } from '../../src/dsl/endpoint-params.js';
import { LINE } from '../../src/dsl/text-metrics.js';
import { DEFAULT_CONFIG } from '../../src/dsl/config.js';

const read = (raw, opts) => { const w = []; return { out: readEndBlock(raw, (m) => w.push(m), opts), w }; };

describe('snap', () => {
  const snap = (v) => readEndParam('snap', v);
  test('shape, any, um tipo ou uma lista', () => {
    assert.equal(snap('shape'), 'shape');
    assert.equal(snap('any'), 'any');
    assert.deepEqual(snap('midpoint'), ['midpoint']);
    assert.deepEqual(snap(['midpoint', 'outerVertex', 'midpoint']), ['midpoint', 'outerVertex']);
  });
  test('count e from viram ângulos igualmente espaçados', () => {
    assert.deepEqual(snap({ count: 3 }), { angles: [0, 120, 240] });
    assert.deepEqual(snap({ count: 4, from: 315 }), { angles: [315, 45, 135, 225] });
  });
  test('ângulo fora de 0 a 359 avisa e é ignorado; os outros valem', () => {
    const { out, w } = read({ snap: { angles: [0, 400, 90, -10] } });
    assert.deepEqual(out.snap, { angles: [0, 90] });
    assert.equal(w.length, 2);
    assert.match(w[0], /ângulo 400 ignorado/);
  });
  test('o que não vale avisa, e a chave fica de fora', () => {
    for (const [v, re] of [['vertice', /"vertice" não vale \(shape, any, midpoint/], [[], /não vale/], [{ count: 0 }, /count deve ser um inteiro/],
      [{ count: 2, from: 360 }, /from deve ser um ângulo/], [{ angles: [] }, /lista de graus/], [{ angles: [0], count: 2 }, /não os dois/], [{ cont: 3 }, /"cont" não existe/]]) {
      const { out, w } = read({ snap: v });
      assert.deepEqual(out, {});
      assert.match(w[0], re, JSON.stringify(v));
    }
  });
});

describe('stub e spacing (P8)', () => {
  const len = (v, ...a) => lengthOf(readEndParam('stub', v), ...a);
  test('em arrow, seguem a seta; em line, a escala; os dois se somam', () => {
    assert.equal(len('2 * arrow', 12), 24);
    assert.equal(len('2 * arrow', 24), 48);
    assert.equal(len('line', 12, 0.5), LINE / 2);
    assert.equal(len('arrow + 0.5 * line', 12), 12 + LINE / 2);
    assert.equal(len(0, 12), 0);
  });
  test('`head` é o desenho da ponta: a seta ou, sem ela, a linha', () => {
    const wide = (style, thickness) => endLengths({ stub: readEndParam('stub', 0), neck: readEndParam('neck', 0), spacing: readEndParam('spacing', 'head + 0.5 * arrow'), style }, { thickness }, DEFAULT_CONFIG);
    assert.deepEqual([wide('filledArrow', 1.5).spacing, wide('none', 1.5).spacing], [12 + 6, 1.5 + 6]);
    assert.deepEqual([wide('filledArrow', 4).spacing, wide('none', 4).spacing], [32 + 16, 4 + 16]);
    assert.equal(wide('filledArrow', 1.5).beside, wide('none', 1.5).spacing, 'longe da ponta, só há a linha');
  });
  test('número solto, área, outra referência e negativo avisam', () => {
    for (const [v, re] of [[24, /comprimento sem referência/], ['2 * arrow + 4', /mistura comprimento/], ['arrow * line', /não dá um comprimento/], ['a.width', /"a\.width" não existe aqui \(só arrow, head e line\)/], ['0 - arrow', /zero ou positivo/]]) { // p8: de propósito
      assert.match(read({ stub: v }).w[0], re, String(v));
    }
  });
});

describe('quem vence quem', () => {
  const config = { angle: 0, spacing: 'c', start: { style: 'none' }, end: { style: 'filledArrow', angle: 10 } };
  test('config, depois nó, depois a ponta da aresta; em cada um, start e end vencem o comum', () => {
    assert.deepEqual(endParams(config, undefined, undefined, 'start'), { angle: 0, spacing: 'c', style: 'none' });
    assert.deepEqual(endParams(config, undefined, {}, 'end'), { angle: 10, spacing: 'c', style: 'filledArrow' });
    assert.equal(endParams(config, { angle: 20 }, {}, 'end').angle, 20, 'o comum do nó vence o end da config');
    assert.equal(endParams(config, { angle: 20, end: { angle: 30 } }, {}, 'end').angle, 30);
    assert.equal(endParams(config, { angle: 20, end: { angle: 30 } }, {}, 'start').angle, 20);
    assert.equal(endParams(config, { angle: 20, end: { angle: 30 } }, { angle: 40 }, 'end').angle, 40);
  });
});
