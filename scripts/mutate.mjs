#!/usr/bin/env node
// Teste de mutação sem dependências.
//
// Para cada mutante de scripts/mutants.mjs: aplica a troca de texto no
// arquivo (o trecho `find` tem de aparecer exatamente uma vez), roda os testes
// e restaura o original (confere com `git diff --quiet`). MORTO = algum teste
// falhou (ou estourou o tempo); SOBREVIVENTE = a suíte passou com o mutante.
//
// Uso (da raiz do repo):
//   node scripts/mutate.mjs                      # todos, suíte unit inteira
//   node scripts/mutate.mjs --filter '^CW'       # só ids que casam a regex
//   node scripts/mutate.mjs --e2e                # roda também os E2E dos mutantes que têm `e2e`
//   node scripts/mutate.mjs --json out.json      # grava o resultado
//   node scripts/mutate.mjs --apply CW-01        # só aplica o mutante (para provar um teste); desfazer com git checkout -- <arquivo>
//   node scripts/mutate.mjs --list               # lista os mutantes
//
// E2E: o Playwright do projeto precisa de um config com o navegador local;
// passe-o em PW_CONFIG (caminho absoluto). Ver o cabeçalho de mutants.mjs.

import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MUTANTS } from './mutants.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const has = (name) => args.includes(name);

const filter = opt('--filter') ? new RegExp(opt('--filter')) : null;
const selected = MUTANTS.filter((m) => !filter || filter.test(m.id));

function allUnitTests() {
  return execFileSync('find', ['tests', '-name', '*.test.js'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n').filter(Boolean).sort();
}

function mutate(m) {
  const path = resolve(ROOT, m.file);
  const src = readFileSync(path, 'utf8');
  const parts = src.split(m.find);
  if (parts.length !== 2) throw new Error(`${m.id}: trecho aparece ${parts.length - 1} vezes em ${m.file}`);
  return { path, src, mutated: parts[0] + m.replace + parts[1] };
}

if (has('--list')) {
  for (const m of selected) console.log(`${m.id}\t${m.file}\t${m.note}${m.equivalent ? '\t[equivalente]' : ''}`);
  process.exit(0);
}

if (opt('--apply')) {
  const m = MUTANTS.find((x) => x.id === opt('--apply'));
  if (!m) { console.error('mutante desconhecido'); process.exit(2); }
  const { path, mutated } = mutate(m);
  writeFileSync(path, mutated);
  console.log(`aplicado ${m.id} em ${m.file} (${m.note}); desfazer: git checkout -- ${m.file}`);
  process.exit(0);
}

const unitFiles = allUnitTests();
const results = [];
const t0 = Date.now();
for (const m of selected) {
  const { path, src, mutated } = mutate(m);
  writeFileSync(path, mutated);
  let status, detail = '';
  try {
    const files = m.tests || unitFiles;
    const r = spawnSync('node', ['--test', ...files], { cwd: ROOT, encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 28 });
    const out = (r.stdout || '') + (r.stderr || '');
    const fail = /# fail (\d+)/.exec(out);
    const tests = /# tests (\d+)/.exec(out);
    if (r.error && r.error.code === 'ETIMEDOUT') { status = 'MORTO'; detail = 'timeout'; }
    else if (r.status !== 0) {
      status = 'MORTO';
      detail = `fail ${fail ? fail[1] : '?'}`;
      const failing = [...out.matchAll(/^\s*not ok \d+ - (.*)$/gm)].map((x) => x[1]).filter((n) => !/\.test\.js$/.test(n));
      if (failing.length) detail += ': ' + failing.slice(0, 3).join(' | ');
    } else if (!tests || tests[1] === '0') { status = 'ERRO'; detail = 'nenhum teste rodou'; }
    else status = 'SOBREVIVENTE';

    if (status === 'SOBREVIVENTE' && m.e2e && has('--e2e')) {
      const cfg = process.env.PW_CONFIG;
      if (!cfg) throw new Error('PW_CONFIG não definido');
      const e = spawnSync('npx', ['playwright', 'test', '-c', cfg, '--project=chromium', '--reporter=line', ...m.e2e],
        { cwd: ROOT, encoding: 'utf8', timeout: 600_000, maxBuffer: 1 << 28 });
      const eo = (e.stdout || '') + (e.stderr || '');
      if (e.status !== 0) { status = 'MORTO'; detail = 'e2e: ' + ((/(\d+) failed/.exec(eo) || [])[0] || `exit ${e.status}`); }
      else detail = 'e2e: ' + ((/(\d+) passed/.exec(eo) || [])[0] || 'ok');
    }
  } finally {
    writeFileSync(path, src);
    try { execFileSync('git', ['diff', '--quiet', '--', m.file], { cwd: ROOT }); }
    catch { console.error(`!! ${m.file} não voltou ao original após ${m.id}`); process.exit(3); }
  }
  if (m.equivalent && status === 'SOBREVIVENTE') status = 'EQUIVALENTE';
  results.push({ id: m.id, file: m.file, note: m.note, status, detail, equivalent: m.equivalent || null });
  console.log(`${status.padEnd(12)} ${m.id.padEnd(7)} ${m.note}${detail ? `  [${detail}]` : ''}`);
}

const by = {};
for (const r of results) {
  const k = r.file;
  by[k] ||= { gerados: 0, mortos: 0, sobreviventes: 0, equivalentes: 0, erros: 0 };
  by[k].gerados++;
  if (r.status === 'MORTO') by[k].mortos++;
  else if (r.status === 'SOBREVIVENTE') by[k].sobreviventes++;
  else if (r.status === 'EQUIVALENTE') by[k].equivalentes++;
  else by[k].erros++;
}
console.log('\nPlacar por arquivo:');
for (const [k, v] of Object.entries(by)) console.log(`${k.padEnd(40)} ${JSON.stringify(v)}`);
console.log(`\n${results.length} mutantes em ${Math.round((Date.now() - t0) / 1000)} s`);
if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify({ results, by }, null, 2));
