// Expressões de medida (src/dsl/expr.js; ESPECIFICACAO 3.4).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseExpr, evaluate, toTree, refsOf, AUTO, dimensionOf } from '../../src/dsl/expr.js';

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

// Análise dimensional (P8): 1 = comprimento, 0 = coeficiente, null = zero.
describe('dimensionOf', () => {
  const dims = { line: 1, col: 1, n: 0, 'a.width': 1 };
  const dimOf = (name, prop) => dims[prop ? `${name}.${prop}` : name];
  const dimOfSrc = (src) => dimensionOf(toTree(src), dimOf);
  test('número é coeficiente; line, variável de comprimento e tamanho de nó são comprimento', () => {
    assert.equal(dimOfSrc('3'), 0);
    assert.equal(dimOfSrc('line'), 1);
    assert.equal(dimOfSrc('col'), 1);
    assert.equal(dimOfSrc('a.width'), 1);
    assert.equal(dimOfSrc('n'), 0);
  });
  test('* soma e / subtrai dimensões; - unário mantém', () => {
    assert.equal(dimOfSrc('3 * line'), 1);
    assert.equal(dimOfSrc('n * col'), 1);
    assert.equal(dimOfSrc('line * line'), 2);
    assert.equal(dimOfSrc('a.width / line'), 0);
    assert.equal(dimOfSrc('-(2 * line)'), 1);
  });
  test('+, -, min e max só juntam a mesma dimensão', () => {
    assert.equal(dimOfSrc('col + 2 * line'), 1);
    assert.equal(dimOfSrc('max(a.width, 4 * line)'), 1);
    assert.throws(() => dimOfSrc('2 * line + 4'), /número solto/);
    assert.throws(() => dimOfSrc('line - 1'), /número solto/);
    assert.throws(() => dimOfSrc('min(line, 3)'), /número solto/);
  });
  test('o zero literal vale em qualquer dimensão', () => {
    assert.equal(dimOfSrc('0'), null);
    assert.equal(dimOfSrc('line + 0'), 1);
    assert.equal(dimOfSrc('0 * line'), null);
  });
});
