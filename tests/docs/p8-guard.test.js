// Checador das premissas P7 e P8 (AGENTS.md, regra 4): toda
// DSL do repositório — exemplos do app, blocos e trechos do README e das specs,
// testes, E2E e bancada — escreve comprimento citando uma referência de tamanho
// (`line`, `id.width`, uma variável) e nunca ancora na cena.
//
// Duas camadas:
//   1. O que dá para compilar (exemplos, blocos ```yaml dos documentos)
//      passa pelo IR, e nenhum aviso de P7/P8 pode sair.
//   2. Texto de DSL dentro de testes e de trechos inline dos documentos é
//      varrido por padrão: um atributo de comprimento seguido de número
//      solto (diferente de 0) numa linha com cara de DSL. Teste que usa
//      número solto DE PROPÓSITO (para conferir o aviso) marca a linha com
//      `p8: de propósito`.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { EXAMPLES } from '../../src/dsl/examples.js';

const ROOT = new URL('../../', import.meta.url).pathname;
const P8_WARN = /comprimento sem referência|mistura comprimento|não dá um comprimento|espessura é contada/;
const P7_WARN = /sem anchor|anchor deve ser/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const compiles = (src, where) => {
  const ir = buildIR(parse(src));
  const bad = ir.warnings.filter((w) => P8_WARN.test(w.msg) || P7_WARN.test(w.msg));
  assert.deepEqual(bad.map((w) => w.msg), [], `${where}: avisos de P7/P8`);
};

const LENGTH_KEYS = 'size|x|y|r|w|h|from|to|band|reach|padding|points|nodePad|cornerRadius|centerReach';
// chave de comprimento seguida de número solto, sozinho ou abrindo lista/par
const BARE = new RegExp(`(?:^|[\\s{,])(?:${LENGTH_KEYS}):\\s*\\[*\\s*-?(?:[1-9]\\d*|0?\\.\\d*[1-9])\\d*(?:\\.\\d+)?\\s*(?:[,\\]}]|$)`);
// linha com cara de DSL: YAML em bloco (sem vírgula de objeto JS no fim) ou
// mapa YAML inline com chaves sem aspas típicas da DSL
const DSL_LINE = /^\s*['"`]?\s*[\w-]+:\s*\{[^}]*\b(shape|anchor|region|size|parent|label)\b|^\s+(size|padding|reach|nodePad|cornerRadius|centerReach):\s*.*[^,\s]\s*$/;
// comprimento vindo de interpolação de JS (`x: ${x}`) sem citar referência
// depois: o número chega solto à DSL
const INTERP = new RegExp(`(?:^|[\\s{,])(?:${LENGTH_KEYS}):\\s*\\[*\\s*-?\\$\\{(?!inLines\\()[^}]*\\}(?!\\s*\\*\\s*(?:line|[\\w-]+\\.(?:width|height)))`);

// Na ponta da aresta (`start:`/`end:`, `endpoints:` da config), `size` não
// é comprimento: é coeficiente do tamanho da ponta de seta, que já acompanha
// a espessura (README, Endpoints).
const END_SIZE = /\b((?:endpoints|start|end):\s*\{[^}]*?)\bsize:\s*[\d.]+/g;

function bareLengthLines(text) {
  const hits = [];
  text.split('\n').forEach((raw, i) => {
    if (/p8: de propósito/.test(raw)) return;
    const line = raw.replace(END_SIZE, '$1');
    if (/\banchor:\s*scene\b/.test(line)) hits.push(`${i + 1}: ${raw.trim()} (P7: anchor: scene)`);
    if (DSL_LINE.test(line) && BARE.test(line)) hits.push(`${i + 1}: ${raw.trim()}`);
    else if (/\b(shape|anchor):/.test(line) && INTERP.test(line)) hits.push(`${i + 1}: ${raw.trim()} (interpolação sem referência)`);
  });
  return hits;
}

// DSL montada dentro de texto JS ('a: { size: [40, 30] }\\n'): cada linha de
// cada string, com o mesmo padrão de número solto.
const STRING = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\\n]|\\.)*`/g;
function bareInStrings(text) {
  const hits = [];
  text.split('\n').forEach((raw, i) => {
    if (/p8: de propósito/.test(raw) || /^\s*\/\//.test(raw)) return;
    for (const [str] of raw.matchAll(STRING)) {
      for (const l of str.slice(1, -1).split('\\n')) {
        const line = l.replace(END_SIZE, '$1');
        if ((/^\s*[\w-]+(?:\$\{\w+\})?:\s*\{/.test(line) || /\b(?:shape|anchor|region):/.test(line)) && BARE.test(line)) hits.push(`${i + 1}: ${l.trim()}`);
      }
    }
  });
  return hits;
}
// Trechos entre crases num documento. `anchor: scene` sozinho é citação do
// nome; dentro de um mapa, é DSL que viola P7.
const inlineHits = (text) => [...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1])
  .filter((t) => /\b(shape|size|anchor|region|padding|reach):/.test(t))
  .filter((t) => BARE.test(t.replace(END_SIZE, '$1')) || /\{.*\banchor:\s*scene\b/.test(t));

describe('P7/P8 em toda DSL do repositório', () => {
  for (const [name, src] of Object.entries(EXAMPLES)) {
    test(`exemplo ${name} compila sem aviso de P7/P8`, () => compiles(src, `exemplo ${name}`));
    test(`exemplo ${name}: nenhum comprimento com número solto`, () => {
      assert.deepEqual(bareLengthLines(src), []);
    });
  }

  // README e o que está em vigor ou proposto no OpenSpec; o arquivo morto
  // (changes/archive) é história e fica de fora.
  const docs = ['README.md', ...walk(join(ROOT, 'openspec')).filter((f) => f.endsWith('.md') && !f.includes('/changes/archive/')).map((f) => f.slice(ROOT.length))];
  for (const doc of docs) {
    const text = readFileSync(join(ROOT, doc), 'utf8');
    test(`${doc}: blocos yaml compilam sem aviso de P7/P8`, () => {
      const blocks = [...text.matchAll(/```yaml\n([\s\S]*?)```/g)].map((m) => m[1]);
      blocks.forEach((b, i) => {
        // blocos de config não são DSL
        if (/^(live|router|collision):/m.test(b) && !/^connections:/m.test(b)) return;
        compiles(b, `${doc}, bloco ${i + 1}`);
      });
    });
    test(`${doc}: nenhum trecho de DSL com comprimento em número solto`, () => {
      const hits = [...bareLengthLines(text.replace(/`[^`\n]+`/g, '')), ...inlineHits(text)];
      assert.deepEqual(hits, []);
    });
  }

  const files = ['tests', 'e2e', 'e2e-prod', 'bench'].flatMap((d) => walk(join(ROOT, d)))
    .filter((f) => /\.(js|mjs)$/.test(f) && !f.endsWith('p8-guard.test.js'));
  for (const f of files) {
    test(`${f.slice(ROOT.length)}: DSL sem comprimento em número solto`, () => {
      const text = readFileSync(f, 'utf8');
      assert.deepEqual([...bareLengthLines(text), ...bareInStrings(text)], []);
    });
  }

  // exemplos de DSL nos comentários do código também saem da sessão
  for (const f of walk(join(ROOT, 'src')).filter((x) => /\.(js|mjs)$/.test(x))) {
    test(`${f.slice(ROOT.length)}: comentários sem DSL com comprimento em número solto`, () => {
      const comments = readFileSync(f, 'utf8').split('\n').map((l) => (/^\s*\/\//.test(l) ? l.replace(/^\s*\/\/ ?/, '') : ''));
      assert.deepEqual(bareLengthLines(comments.join('\n')), []);
    });
  }

  test('o padrão pega número solto e deixa passar o que cita referência', () => {
    const bad = ['  size: [150, 52]', 'const point = (x) => `{ shape: point, x: ${x}, anchor: o }`;', 'p: { shape: point, x: 300, anchor: a, k: rigid }', '  padding: 28', 'r: { shape: ring, r: [200, 240], anchor: hub }'];
    const good = ['  size: [10 * line, 3.5 * line]', 'p: { shape: point, x: 3 * line, anchor: a, k: rigid }', 'p: { shape: point, x: 0, y: -a.height, anchor: a }', '  padding: 1.75 * line', 'const point = (x) => `{ shape: point, x: ${x} * line, anchor: o }`;', '  a: { x: 10, y: 20, width: 140, height: 48 },'];
    for (const l of bad) assert.equal(bareLengthLines(l).length, 1, l);
    for (const l of good) assert.equal(bareLengthLines(l).length, 0, l);
  });

  test('pega número solto em DSL montada em texto, e âncora na cena entre crases', () => {
    assert.equal(bareInStrings("const s = BASE + 'z: { size: [40, 30] }\\n';").length, 1); // p8: de propósito
    assert.equal(bareInStrings("const s = BASE + 'z: { size: [2 * line, 3 * line] }\\n';").length, 0);
    assert.equal(bareInStrings('const r = { size: [40, 30] };').length, 0);
    assert.equal(inlineHits('use `r: { shape: point, x: 3 * line, anchor: scene }`').length, 1);
    assert.equal(inlineHits('a âncora `anchor: scene` saiu').length, 0);
  });
});
