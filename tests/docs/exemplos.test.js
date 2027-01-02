// A pasta exemplos/: todo arquivo abre no app sem aviso, desenha o que as specs
// prometem, e está no guia. Os `20-com-avisos` têm erros de propósito.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parseConfig, completeConfig } from '../../src/dsl/config.js';
import { CONFIG_TEXT } from '../../src/dsl/config-default.js';
import { desenhar } from '../../bench/desenhar.mjs';
import { conferir } from '../../bench/dsl/regras.mjs';
import { fileURLToPath } from 'node:url';
import { indexOf } from '../../scripts/example-index.js';

const dir = new URL('../../exemplos/', import.meta.url), read = (p) => readFileSync(new URL(p, dir), 'utf8');
const diagramas = readdirSync(new URL('diagramas/', dir)).sort(), configs = readdirSync(new URL('configs/', dir)).sort();
const wrong = (f) => f === '20-com-avisos.yaml';
// Uma regra que não cabe é o assunto destes dois.
const CONFLITO = ['11-todos-no-mesmo-lugar.yaml', '15-sobrepor-e-ceder.yaml'];

describe('exemplos: diagramas', () => {
  for (const f of diagramas) test(f, () => {
    const text = read(`diagramas/${f}`), d = desenhar(text);
    assert.match(text, /^# /, 'começa dizendo o que olhar');
    assert.equal(d.avisos.length > 0, wrong(f), JSON.stringify(d.avisos));
    assert.equal(d.sessao.conflicts().length > 0, CONFLITO.includes(f), JSON.stringify(d.sessao.conflicts()));
    assert.deepEqual(conferir(d).filter((r) => r.regra !== 'sem aviso'), []);
  });
});

test('exemplos: cada config muda alguma coisa, sem aviso, e a 01 é a padrão', () => {
  const base = JSON.stringify(parseConfig(CONFIG_TEXT).options);
  for (const f of configs) {
    const text = read(`configs/${f}`), c = parseConfig(completeConfig(text));
    assert.deepEqual(c.errors, [], f);
    assert.equal(c.warnings.length > 0, wrong(f), `${f}: ${JSON.stringify(c.warnings)}`);
    assert.equal(JSON.stringify(c.options) === base, f === '01-padrao.yaml' || wrong(f), f);
  }
  assert.ok(read('configs/01-padrao.yaml').endsWith(CONFIG_TEXT));
});

// As configs que o guia sugere para cada diagrama.
const pares = read('LEIA-ME.md').split('\n').flatMap((l) => { const d = l.match(/\]\((diagramas\/[^)]+)\)/)?.[1]; return d ? [...l.matchAll(/\]\((configs\/[^)]+)\)/g)].map((m) => [d, m[1]]) : []; });
describe('exemplos: cada diagrama com a config que o guia sugere', () => {
  // As regras de bench/dsl/limites.json, que um ou outro par ainda descumpre, contam no fim.
  const { exemplos: limites } = JSON.parse(readFileSync(new URL('../../bench/dsl/limites.json', import.meta.url), 'utf8')), toleradas = new Map();
  for (const [d, c] of pares) test(`${d} com ${c}`, () => {
    const falhas = conferir(desenhar(read(d), { config: read(c) }));
    for (const { regra } of falhas) toleradas.set(regra, [...(toleradas.get(regra) || []), `${d} com ${c}`]);
    assert.deepEqual(falhas.filter(({ regra }) => !limites[regra]), []);
  });
  test('as que ainda descumprem uma regra não aumentam', () => { for (const [regra, n] of Object.entries(limites)) assert.ok((toleradas.get(regra) || []).length <= n, String(toleradas.get(regra))); });
  test('há sugestões', () => assert.ok(pares.length > 10));
});

test('exemplos: na lista de abrir, cada um tem título próprio e descrição', () => {
  const index = indexOf(fileURLToPath(dir));
  assert.deepEqual([index.diagramas.map((x) => x.file), index.configs.map((x) => x.file)], [diagramas, configs]);
  for (const list of Object.values(index)) {
    assert.equal(new Set(list.map((x) => x.title)).size, list.length);
    for (const { file, title, about } of list) assert.ok(title && title !== file.replace('.yaml', '') && about, file);
  }
});

test('exemplos: o guia fala de todos, e só deles', () => {
  const said = [...read('LEIA-ME.md').matchAll(/\]\(((?:diagramas|configs)\/[^)]+)\)/g)].map((m) => m[1]);
  const all = [...diagramas.map((f) => `diagramas/${f}`), ...configs.map((f) => `configs/${f}`)];
  assert.deepEqual(all.filter((f) => !said.includes(f)), []);
  assert.deepEqual(said.filter((f) => !all.includes(f)), []);
});
