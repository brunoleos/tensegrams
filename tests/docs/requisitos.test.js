// Guarda contra deriva entre docs/REQUISITOS.md (e DECISOES.md) e o código.
//
// No dia seguinte à criação, o REQUISITOS já citava um teste apagado. Este
// teste falha quando:
//   - um arquivo citado entre crases (`tests/…`, `e2e/…`, `src/…`, `bench/…`,
//     ou só o nome de um *.test.js / *.spec.js) não existe;
//   - uma funcionalidade com critério ✅ não lista nenhum teste existente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOCS = ['docs/REQUISITOS.md', 'docs/DECISOES.md'];

function walk(dir, out = []) {
  for (const name of readdirSync(join(ROOT, dir))) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const rel = join(dir, name);
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}
const TEST_BASENAMES = new Set([...walk('tests'), ...walk('e2e')].map(p => basename(p)));

// Caminhos citados entre crases. Ignora padrões com glob e trechos que não
// são arquivo (`a.b`, chaves de config).
function citedFiles(md) {
  const out = [];
  for (const [, raw] of md.matchAll(/`([^`\s]+)`/g)) {
    const ref = raw.replace(/:\d+(-\d+)?$/, '');   // `arq.js:12` → `arq.js`
    if (ref.includes('*')) continue;
    if (/^(tests|e2e|src|bench)\//.test(ref) && /\.[a-z]+$/.test(ref)) out.push({ ref, kind: 'path' });
    else if (/^[\w.-]+\.(test|spec)\.js$/.test(ref)) out.push({ ref, kind: 'basename' });
  }
  return out;
}

for (const doc of DOCS) {
  test(`${doc}: todo arquivo citado existe`, () => {
    const md = readFileSync(join(ROOT, doc), 'utf8');
    const missing = citedFiles(md)
      .filter(({ ref, kind }) => kind === 'path' ? !existsSync(join(ROOT, ref)) : !TEST_BASENAMES.has(ref))
      .map(c => c.ref);
    assert.deepEqual([...new Set(missing)], [], `citados e inexistentes em ${doc}`);
  });
}

test('REQUISITOS: funcionalidade com critério ✅ lista ao menos um teste existente', () => {
  const md = readFileSync(join(ROOT, 'docs/REQUISITOS.md'), 'utf8');
  const sections = md.split(/^## /m).slice(1).filter(s => s.startsWith('F-'));
  assert.ok(sections.length >= 15, `esperava as funcionalidades F-00NN; achei ${sections.length}`);
  const bad = [];
  for (const s of sections) {
    if (!/^- ✅/m.test(s)) continue;
    const tests = citedFiles(s).filter(c =>
      c.kind === 'basename' || /^(tests|e2e)\//.test(c.ref));
    if (!tests.length) bad.push(s.split('\n')[0]);
  }
  assert.deepEqual(bad, []);
});

test('o verificador pega citação morta (controle negativo)', () => {
  const fake = '`tests/layout/nao-existe.test.js` e `fantasma.spec.js` e `src/app/pipeline.js`';
  const missing = citedFiles(fake)
    .filter(({ ref, kind }) => kind === 'path' ? !existsSync(join(ROOT, ref)) : !TEST_BASENAMES.has(ref))
    .map(c => c.ref);
  assert.deepEqual(missing, ['tests/layout/nao-existe.test.js', 'fantasma.spec.js']);
});
