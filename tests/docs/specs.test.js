// Guarda das specs do OpenSpec (openspec/specs e os changes abertos). O
// `openspec validate` confere o formato; aqui se confere o que ele não vê:
//   - todo requisito diz a fonte, num dos formatos aceitos;
//   - todo cenário liga um teste que existe, ou diz «sem teste»;
//   - nenhum nome de requisito se repete entre specs (o nome é o
//     identificador da regra);
//   - toda spec citada no código e nos testes existe.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SOURCE = /^(autor|especificação aprovada|ADR-\d{4}|herdada, aceita em bloco|proposta do agente|registrada em)/;

function walk(dir, keep, out = []) {
  if (!existsSync(join(ROOT, dir))) return out;
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, keep, out);
    else if (keep(rel)) out.push(rel);
  }
  return out;
}

const isSpec = (f) => f.endsWith('/spec.md');
const MAIN = walk('openspec/specs', isSpec);
const OPEN = walk('openspec/changes', isSpec).filter((f) => !f.startsWith('openspec/changes/archive/'));

// Problemas de uma spec, como texto: [] quando está tudo certo.
function problems(md) {
  const out = [];
  for (const block of md.split(/^### Requirement: /m).slice(1)) {
    const name = block.split('\n')[0].trim();
    const [head, ...scenarios] = block.split(/^#### Scenario: /m);
    const source = /^Fonte: (.+)$/m.exec(head);
    if (!source) out.push(`${name}: sem «Fonte:»`);
    else if (!SOURCE.test(source[1])) out.push(`${name}: fonte fora do formato («${source[1]}»)`);
    for (const s of scenarios) {
      const where = `${name} / ${s.split('\n')[0].trim()}`;
      const line = /^- Teste: (.+)$/m.exec(s);
      if (!line) { out.push(`${where}: sem «- Teste:»`); continue; }
      if (line[1].trim() === 'sem teste') continue;
      const files = [...line[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]);
      if (!files.length) out.push(`${where}: «- Teste:» não cita arquivo nem diz «sem teste»`);
      for (const f of files) if (!existsSync(join(ROOT, f))) out.push(`${where}: ${f} não existe`);
    }
  }
  return out;
}
const names = (md) => [...md.matchAll(/^### Requirement: (.+)$/gm)].map((m) => m[1].trim());

// Specs citadas num arquivo: «(spec nos)», «; specs a e b», «'spec arrasto'».
// Fora desse formato, «spec» costuma ser um teste do Playwright.
// O código de um change é escrito antes de ele ser arquivado: vale a spec dele.
const KNOWN = new Set([...MAIN, ...OPEN].map((f) => f.split('/').at(-2)));
const ID = '[a-z]+(?:-[a-z]+)*';
function cited(text) {
  const flat = text.replace(/\n\s*\/\/ ?/g, ' ');
  return [...flat.matchAll(new RegExp(`[(;,:'] ?specs? (${ID})(?: e (${ID}))?`, 'g'))]
    .flatMap((m) => [m[1], / e /.test(m[0]) ? m[2] : null].filter(Boolean));
}

describe('specs', () => {
  test('as specs principais estão no lugar', () => {
    assert.ok(MAIN.length >= 19, `esperava ao menos 19 specs; achei ${MAIN.length}`);
  });

  for (const f of [...MAIN, ...OPEN]) {
    test(`${f}: fonte e teste`, () => {
      assert.deepEqual(problems(readFileSync(join(ROOT, f), 'utf8')), []);
    });
  }

  test('nenhum nome de requisito se repete entre as specs principais', () => {
    const seen = new Map();
    const twice = [];
    for (const f of MAIN) {
      for (const n of names(readFileSync(join(ROOT, f), 'utf8'))) {
        if (seen.has(n)) twice.push(`${n}: ${seen.get(n)} e ${f}`);
        seen.set(n, f);
      }
    }
    assert.deepEqual(twice, []);
  });

  test('toda spec citada no código e nos testes existe', () => {
    const missing = [];
    const code = (f) => /\.(js|mjs|md|css)$/.test(f) && f !== 'tests/docs/specs.test.js';
    for (const f of ['src', 'tests', 'e2e', 'bench'].flatMap((d) => walk(d, code))) {
      for (const id of cited(readFileSync(join(ROOT, f), 'utf8'))) if (!KNOWN.has(id)) missing.push(`${f}: spec ${id}`);
    }
    assert.deepEqual(missing, []);
  });

  test('a guarda pega cada falha (controle negativo)', () => {
    const spec = (fonte, teste) => `### Requirement: R\nTexto.\n\n${fonte}\n\n#### Scenario: C\n- **WHEN** a\n- **THEN** b\n${teste}\n`;
    const ok = spec('Fonte: autor, 2026-12-24.', '- Teste: `tests/docs/specs.test.js`');
    assert.deepEqual(cited('// Laço (spec arestas; spec nao-existe): x\n// (specs a e\n// b)'), ['arestas', 'nao-existe', 'a', 'b']);
    assert.deepEqual(cited('// This spec exercises the overlay'), []);
    assert.deepEqual(problems(ok), []);
    assert.equal(problems(spec('', '- Teste: sem teste')).length, 1);
    assert.equal(problems(spec('Fonte: F-0011.', '- Teste: sem teste')).length, 1);
    assert.equal(problems(spec('Fonte: autor, 2026-12-24.', '')).length, 1);
    assert.equal(problems(spec('Fonte: autor, 2026-12-24.', '- Teste: `tests/nao-existe.test.js`')).length, 1);
  });
});
