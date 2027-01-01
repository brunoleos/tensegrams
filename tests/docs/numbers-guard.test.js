// Nenhum número mágico no código (spec configuracao; autor, 2026-12-31: «Nao deve haver
// nenhum numero magico fixo no codigo. Transporte tudo para a config»). Todo número que
// decide o desenho é uma chave de src/dsl/config-default.js. Aqui, cada número que
// sobra no código está na lista FORA, com o motivo de não ser uma escolha sobre o desenho.
// 0, 1 e 2 passam: são contas (nada, inteiro, dobro e metade).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SRC = new URL('../../src/', import.meta.url).pathname;
const GEOMETRIA = 'conta de geometria: graus de uma volta, lados de uma caixa, potências da curva';
const FORMATO = 'formato de texto ou de memória';
const TELA = 'moldura do app (o painel do editor) e espera do navegador: nada do diagrama';

// arquivo → [números, motivo]
const FORA = {
  'rounding.js': [[1e-9, 1e-6, 1e-3, 1000, 320, 1e4], 'tolerância de arredondamento: diz o que é o mesmo número'],
  'dsl/line.js': [[16], 'a unidade: uma linha de texto tem 16 bordas finas; os comprimentos são medidos nela'],
  'dsl/attr-set.js': [[3, 24], 'limites da linguagem: o que `sides` e `snap` aceitam'],
  'dsl/text-metrics.js': [[0.28, 0.36, 0.86, 0.57, 0.68, 0.56, 1.03, 0x2e80], 'medidas da fonte, para quando não há navegador que a meça'],
  'dsl/endpoint-params.js': [[360, 4], GEOMETRIA],
  'dsl/parser.js': [[3], 'a aresta escrita com chave tem três itens'],
  'dsl/regions-ir.js': [[3], 'um polígono tem ao menos três pontos'],
  'physics/world.js': [[3, 4, 5, 6, 7, 8, 9, 64], FORMATO],
  'physics/spatial-grid.js': [[32], FORMATO],
  'layout/compile-world.js': [[0x811c9dc5, 0x01000193, 32], 'constantes do hash FNV-1a, que só precisa espalhar'],
  'routing/connect.js': [[180], GEOMETRIA],
  'routing/ends.js': [[180], GEOMETRIA],
  'routing/finish.js': [[3], GEOMETRIA],
  'shapes/outline.js': [[180], GEOMETRIA],
  'shapes/snap-points.js': [[90, 180, 270], GEOMETRIA],
  'renderer/edge-end-styles.js': [[9, 5, 10, 1.5], 'o desenho de cada ponta, num quadro de 10 por 10 que `edge.arrow` estica'],
  'renderer/debug.js': [[137.508, 180, 360], 'graus: a cor de cada camada de sobreposição, longe da anterior, e o giro de uma marca'],
  'app/boot.js': [[50], TELA],
  'app/console-buffer.js': [[300], TELA],
  'app/debug-export.js': [[1280, 800], TELA],
  'app/download.js': [[1000], TELA],
  'app/file-info.js': [[60], 'tamanho do nome de um arquivo'],
  'app/text-measurer.js': [[500, 5000], 'o peso da fonte do tema, e o tamanho da memória das medidas'],
  'app/wiring.js': [[36, 80, 40, 200, 280, 360, 10], TELA],
  'controls/config-editor.js': [[6], TELA],
  'controls/yaml-highlight.js': [[3, 4], FORMATO],
  'editor.js': [[150], TELA],
  'store.js': [[360, 280], TELA],
};
// Estes são a própria config: os padrões, os limites de cada chave e os exemplos da DSL.
const CONFIG = ['dsl/config-default.js', 'dsl/config-schema.js', 'dsl/examples.js'];
// Quem mede em linhas de texto: a leitura dos comprimentos e a altura de cada linha de um
// rótulo. No motor e nas rotas, um `LINE` seria um comprimento escondido.
const EM_LINHAS = ['rounding.js', 'dsl/config.js', 'dsl/endpoint-params.js', 'dsl/measures.js', 'dsl/text-metrics.js', 'dsl/line.js', 'renderer/nodes.js', 'renderer/debug.js'];

function walk(dir, out = []) {
  for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) walk(p, out); else if (p.endsWith('.js')) out.push(p.slice(SRC.length)); }
  return out;
}

// O código sem comentário, texto nem expressão regular. Dentro de um texto com `${}`, a conta
// continua valendo.
export function codeOf(src) {
  let out = '', i = 0;
  const stack = [];            // chaves abertas dentro de cada `${`
  const text = (q) => { for (i++; i < src.length && src[i] !== q; i++) if (src[i] === '\\') i++; i++; out += ' "" '; };
  const template = () => {
    for (; i < src.length; i++) {
      if (src[i] === '\\') { i++; continue; }
      if (src[i] === '`') { i++; out += ' '; return; }
      if (src[i] === '$' && src[i + 1] === '{') { i += 2; stack.push(0); out += ' ('; return; }
    }
  };
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; }
    else if (c === '/' && d === '*') { const end = src.indexOf('*/', i) + 2; out += '\n'.repeat(src.slice(i, end).split('\n').length - 1); i = end; }
    else if (c === '"' || c === "'") text(c);
    else if (c === '`') { i++; template(); }
    else if (c === '/' && /(?:[(,=:[!&|?{};\n]|\breturn)\s*$/.test(out)) {
      let set = false;
      for (i++; src[i] !== '/' || set; i++) { if (src[i] === '\\') i++; else if (src[i] === '[') set = true; else if (src[i] === ']') set = false; }
      i++;
      while (/[a-z]/.test(src[i])) i++;
      out += ' "" ';
    } else {
      if (stack.length && c === '{') stack[stack.length - 1]++;
      if (stack.length && c === '}' && stack[stack.length - 1]-- === 0) { stack.pop(); i++; out += ') '; template(); continue; }
      out += c; i++;
    }
  }
  return out;
}
export const numbersIn = (code) => code.split('\n').flatMap((l, i) => [...l.matchAll(/(?<![\w$.])(?:0x[\da-f]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+)(?![\w$])/gi)].map((m) => ({ value: Number(m[0]), line: i + 1, text: l.trim() })));

test('todo número que decide o desenho está na config', () => {
  const found = [], used = new Set();
  for (const f of walk(SRC)) {
    if (CONFIG.includes(f)) continue;
    for (const { value, line, text } of numbersIn(codeOf(readFileSync(SRC + f, 'utf8')))) {
      if ([0, 1, 2].includes(value)) continue;
      if (FORA[f]?.[0].includes(value)) used.add(`${f} ${value}`); else found.push(`${f}:${line} ${value}: ${text}`);
    }
  }
  assert.deepEqual(found, [], 'leve o número para src/dsl/config-default.js');
  const stale = Object.entries(FORA).flatMap(([f, [list]]) => list.map((v) => `${f} ${v}`)).filter((k) => !used.has(k));
  assert.deepEqual(stale, [], 'exceção que não existe mais');
});

test('uma constante de módulo não esconde um número, nem 0, 1 ou 2', () => {
  const found = walk(SRC).filter((f) => !CONFIG.includes(f) && !['rounding.js', 'dsl/line.js', 'physics/world.js'].includes(f)).flatMap((f) => codeOf(readFileSync(SRC + f, 'utf8')).split('\n')
    .flatMap((l, i) => (/^(?:export )?const [A-Z][A-Z_]*\s*=\s*-?[\d.]+\s*[;,*/]/.test(l) && !(FORA[f] && numbersIn(l).every(({ value }) => FORA[f][0].includes(value))) ? [`${f}:${i + 1} ${l.trim()}`] : [])));
  assert.deepEqual(found, []);
});

test('nenhum comprimento em linhas fora da config', () => {
  const found = walk(SRC).filter((f) => !CONFIG.includes(f) && !EM_LINHAS.includes(f) && /\bLINE\b/.test(codeOf(readFileSync(SRC + f, 'utf8'))));
  assert.deepEqual(found, []);
});

test('a leitura do código acha o número e não se engana com texto, comentário e expressão regular', () => {
  const of = (s) => numbersIn(codeOf(s)).map((n) => n.value);
  assert.deepEqual(of("const a = 7; // 8\n/* 9\n10 */ const b = '11', c = \"12\";"), [7]);
  assert.deepEqual(of('const s = `x 13 ${a * 14} y ${`${15}`} 16`;'), [14, 15]);
  assert.deepEqual(of('if (/^[/3]{4}$/.test(s)) x = y / 5 / .5;'), [5, 0.5]);
  assert.deepEqual(of('const x1 = p.y2 + 1e-6 + 0x1f;'), [1e-6, 31]);
});
