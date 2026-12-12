// Expressões de medida (src/dsl/expr.js; ESPECIFICACAO 3.4).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseExpr, evaluate, toTree, refsOf, AUTO } from '../../src/dsl/expr.js';

const env = { line: 16, col: 9, 'a.width': 140, 'a.height': 48, 'my-node.width': 200 };
const resolve = (name, prop) => {
  const v = env[prop ? `${name}.${prop}` : name];
  if (v === undefined) throw new Error(`"${name}" não existe`);
  return v;
};
const calc = (src) => evaluate(parseExpr(src), resolve);

describe('expressões de medida', () => {
  test('contas com precedência, parênteses e menos unário', () => {
    assert.equal(calc('1 + 2 * 3'), 7);
    assert.equal(calc('(1 + 2) * 3'), 9);
    assert.equal(calc('10 / 4 - 1'), 1.5);
    assert.equal(calc('-2 * -3'), 6);
    assert.equal(calc('2 - -1'), 3);
    assert.equal(calc('.5 * 4'), 2);
  });
  test('variáveis, line e referências a tamanho de nó', () => {
    assert.equal(calc('9 * line'), 144);
    assert.equal(calc('2 * col + 1'), 19);
    assert.equal(calc('a.width + a.height'), 188);
    assert.equal(calc('"my-node".width / 2'), 100);
  });
  test('min e max', () => {
    assert.equal(calc('max(a.width, 6 * line)'), 140);
    assert.equal(calc('min(3, 2, 5)'), 2);
  });
  test('auto só vale sozinho', () => {
    assert.equal(evaluate(parseExpr('auto'), resolve), AUTO);
    assert.throws(() => parseExpr('auto + 1'), /auto só vale sozinho/);
    assert.throws(() => parseExpr('max(auto, 2)'), /auto só vale sozinho/);
  });
  test('erros com mensagem', () => {
    assert.throws(() => calc('2 +'), /incompleta/);
    assert.throws(() => calc('2 $ 3'), /caractere inesperado/);
    assert.throws(() => calc('nada * 2'), /"nada" não existe/);
    assert.throws(() => calc('a.depth'), /esperava width ou height/);
    assert.throws(() => calc('1 / 0'), /divisão por zero/);
    assert.throws(() => calc('foo(1)'), /função desconhecida/);
    assert.throws(() => calc('1 2'), /sobrou/);
    assert.throws(() => calc('(1 + 2'), /esperava "\)"/);
  });
  test('toTree: número do YAML, texto, ausente', () => {
    assert.deepEqual(toTree(12), { num: 12 });
    assert.equal(toTree(null), null);
    assert.equal(toTree(''), null);
    assert.equal(evaluate(toTree('2 * line'), resolve), 32);
    assert.throws(() => toTree([1]), /esperava um número ou uma expressão/);
  });
  test('refsOf lista as referências usadas', () => {
    assert.deepEqual(refsOf(parseExpr('a.width + max(col, line) * 2')),
      [{ name: 'a', prop: 'width' }, { name: 'col', prop: null }, { name: 'line', prop: null }]);
  });
});
