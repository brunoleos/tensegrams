// O esquema e o texto dos padrões dizem as mesmas chaves (spec configuracao).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG_TEXT } from '../../src/dsl/config-default.js';
import { SCHEMA, blockHelp, schemaAt, knownChildrenAt } from '../../src/dsl/config-schema.js';
import { DEFAULT_RAW, REQUIRED, defaultAt } from '../../src/dsl/config.js';
import { coefficientOf, listOf } from '../../src/controls/config-editor.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const leaves = (v, path = []) => (v && typeof v === 'object' && !Array.isArray(v) && !schemaAt(path)
  ? Object.entries(v).flatMap(([k, x]) => leaves(x, [...path, k])) : [path.join('.')]);

describe('esquema da config', () => {
  test('toda chave do painel tem padrão no texto, e todo padrão do texto está no painel', () => {
    assert.deepEqual(leaves(DEFAULT_RAW).sort(), REQUIRED.map((p) => p.join('.')).sort());
  });

  test('chave opcional não tem padrão: vale a comum de que ela é a exceção', () => {
    for (const s of SCHEMA.filter((x) => x.optional)) assert.equal(defaultAt(s.path), undefined, s.path.join('.'));
  });

  test('toda chave tem ajuda, e todo número tem mínimo e máximo', () => {
    for (const s of SCHEMA) {
      assert.ok(s.help, s.path.join('.'));
      if (s.type === 'number' || s.type === 'length') assert.ok(Number.isFinite(s.min) && Number.isFinite(s.max), s.path.join('.'));
    }
  });

  // Sem outra ajuda, o painel mostra o comentário da chave no texto dos padrões.
  test('a ajuda de uma chave é o comentário dela', () => {
    assert.equal(schemaAt(['cost', 'turn']).help, 'uma dobra');
    for (const b of knownChildrenAt([])) assert.ok(blockHelp(b), b);
  });
});

test('o README mostra o texto dos padrões como ele é', () => {
  assert.ok(readFileSync(join(ROOT, 'README.md'), 'utf8').includes('```yaml\n' + CONFIG_TEXT + '```'));
});

test('knownChildrenAt lista as chaves de um bloco, e nada abaixo de uma folha', () => {
  assert.deepEqual(knownChildrenAt([]), ['router', 'cost', 'lanes', 'curve', 'loop', 'endpoints', 'edge', 'node', 'container', 'text', 'region', 'collision', 'live', 'rules', 'seed', 'view', 'debug']);
  assert.deepEqual(knownChildrenAt(['endpoints', 'end']), ['style', 'snap', 'angle', 'stub', 'neck', 'spacing']);
  assert.deepEqual(knownChildrenAt(['collision']), ['nodePad', 'avoidNodes', 'weight', 'tight']);
  assert.deepEqual(knownChildrenAt(['live', 'damping']), []);
});

test('o editor de comprimento lê «c * unidade» e recusa o resto', () => {
  assert.equal(coefficientOf('0.75 * line', 'line'), 0.75);
  assert.equal(coefficientOf(' 2*line ', 'line'), 2);
  assert.equal(coefficientOf('-.5 * line', 'line'), -0.5);
  assert.equal(coefficientOf(0, 'line'), 0);
  assert.equal(coefficientOf('2 * line', 'arrow'), null);
  assert.equal(coefficientOf('line', 'line'), null);
  assert.equal(coefficientOf('12', 'line'), null);
  assert.equal(coefficientOf('2 * a.width', 'line'), null);
});

test('o editor de lista lê números separados por vírgula, e o que não lê fica como estava', () => {
  assert.deepEqual(listOf('0.9, 0.5', [1]), [0.9, 0.5]);
  assert.deepEqual(listOf('[0.9]', [1]), [0.9]);
  assert.deepEqual(listOf('0.9, x', [1]), [1]);
  assert.deepEqual(listOf('', [1]), [1]);
});
