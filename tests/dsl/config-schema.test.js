// O esquema e o texto dos padrões dizem as mesmas chaves (spec configuracao).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG_TEXT } from '../../src/dsl/config-default.js';
import { SCHEMA, schemaAt, knownChildrenAt } from '../../src/dsl/config-schema.js';
import { DEFAULT_RAW, REQUIRED, defaultAt } from '../../src/dsl/config.js';
import { coefficientOf } from '../../src/controls/config-editor.js';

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

  // Um padrão escrito em dois lugares diverge: o painel prometia cantos de meia
  // linha, e o app desenhava canto vivo.
  // (src/physics é o resolvedor, que não conhece a config: lá só há o valor neutro.)
  test('nenhum padrão da config é repetido no código', () => {
    const keys = [...new Set(REQUIRED.map((p) => p.at(-1)))].filter((k) => !['collision', 'style', 'mode'].includes(k));
    const again = new RegExp(`(?:^|[\\s{,.(])(?:${keys.join('|')})(?::| =| \\?\\?|\\)? \\|\\|) *(?:-?[\\d.]+|true|'[a-zA-Z]+')(?=[\\s,;)}]|$)`);
    const files = [];
    const walk = (d) => { for (const n of readdirSync(join(ROOT, d))) { const f = `${d}/${n}`; if (statSync(join(ROOT, f)).isDirectory()) walk(f); else if (f.endsWith('.js')) files.push(f); } };
    walk('src');
    const found = files.filter((f) => !/config-default|config-schema|examples|^src\/physics/.test(f)).flatMap((f) => readFileSync(join(ROOT, f), 'utf8').split('\n')
      .map((l, i) => [l.replace(/\/\/.*$/, ''), i]).filter(([l]) => again.test(l)).map(([l, i]) => `${f}:${i + 1} ${l.trim()}`));
    assert.deepEqual(found, []);
  });
});

test('o README mostra o texto dos padrões como ele é', () => {
  assert.ok(readFileSync(join(ROOT, 'README.md'), 'utf8').includes('```yaml\n' + CONFIG_TEXT + '```'));
});

test('knownChildrenAt lista as chaves de um bloco, e nada abaixo de uma folha', () => {
  assert.deepEqual(knownChildrenAt([]), ['router', 'endpoints', 'collision', 'live']);
  assert.deepEqual(knownChildrenAt(['endpoints', 'end']), ['style', 'snap', 'angle', 'stub', 'spacing']);
  assert.deepEqual(knownChildrenAt(['collision']), ['nodePad', 'avoidNodes', 'weight']);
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
