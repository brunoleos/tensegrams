// Tamanho automático do nó pelo texto (src/dsl/text-metrics.js; P8).
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { autoNodeSize, textWidth, setTextMeasurer, LINE } from '../../src/dsl/text-metrics.js';
import { NODE_MIN } from '../_util/config.js';

afterEach(() => setTextMeasurer(null));

describe('tamanho automático do nó', () => {
  test('rótulo curto: o tamanho mínimo', () => {
    assert.deepEqual(autoNodeSize('A'), { width: NODE_MIN.width, height: NODE_MIN.height });
    assert.deepEqual(autoNodeSize(''), { width: NODE_MIN.width, height: NODE_MIN.height });
  });
  test('rótulo longo: o nó cresce para o texto caber com a margem', () => {
    const label = 'Serviço de conciliação de pagamentos';
    const s = autoNodeSize(label);
    assert.ok(s.width >= textWidth(label) + 2 * LINE, `largura ${s.width}`);
    assert.ok(s.width > NODE_MIN.width);
    assert.equal(s.width % 2, 0);
    assert.equal(s.height, NODE_MIN.height);
  });
  test('texto mais longo nunca dá nó mais estreito', () => {
    let prev = 0;
    for (let n = 1; n < 60; n += 3) {
      const w = autoNodeSize('m'.repeat(n)).width;
      assert.ok(w >= prev);
      prev = w;
    }
  });
  test('várias linhas: a altura cresce uma linha por linha', () => {
    assert.equal(autoNodeSize('a\nb\nc').height, 3 * LINE + 2 * LINE);
  });
  test('medidor instalado (navegador) substitui a tabela; inválido volta a ela', () => {
    const table = textWidth('abcdef');
    setTextMeasurer((t) => t.length * 100);
    assert.equal(textWidth('abcdef'), 600);
    assert.equal(autoNodeSize('abcdef').width, 600 + 2 * LINE);
    setTextMeasurer(() => NaN);
    assert.equal(textWidth('abcdef'), table);
  });
});
