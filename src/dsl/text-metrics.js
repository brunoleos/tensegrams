// Medida de texto para o tamanho automático do nó (spec medidas).
//
// A unidade do diagrama é a espessura da borda mais fina; `LINE` é a altura
// de uma linha de texto nessa unidade (o tema decide a razão texto/borda).
// Os tamanhos de fonte e as margens vêm dos blocos `text`, `node` e `container` da config.
//
// Largura: no navegador, a app instala um medidor real (canvas) com
// setTextMeasurer; sem ele (Node: testes, bancada), vale a tabela abaixo, de
// larguras médias de uma sem serifa de sistema (em frações do tamanho da
// fonte). A tabela é determinística: a mesma descrição dá o mesmo tamanho em
// qualquer máquina que não instale outro medidor.

import { LINE } from './line.js';
import { DEFAULT_CONFIG } from './config.js';
import { SIDES_RANGE } from './attr-set.js';
import { SHAPES, fitScale, formOf } from '../shapes/outline.js';

export { LINE };

const NARROW = new Set("iljI.,:;'|!".split(''));
const SEMI = new Set('ftr()[]{}- "/\\*'.split(''));
const WIDE = new Set('mwMW@%'.split(''));

function tableWidth(text, font) {
  let em = 0;
  for (const ch of String(text)) {
    const code = ch.codePointAt(0);
    if (NARROW.has(ch)) em += 0.28;
    else if (SEMI.has(ch)) em += 0.36;
    else if (WIDE.has(ch)) em += 0.86;
    else if (ch >= '0' && ch <= '9') em += 0.57;
    else if (ch >= 'A' && ch <= 'Z') em += 0.68;
    else if (code >= 0x2e80) em += 1.0;   // CJK, emoji e afins
    else em += 0.56;                      // minúsculas e acentuadas
  }
  return em * font * 1.03; // peso médio é um pouco mais largo que o regular
}

let measurer = null;

// fn(text, fontSize) → largura em unidades (com a fonte do rótulo), ou null
// para voltar à tabela.
export function setTextMeasurer(fn) { measurer = typeof fn === 'function' ? fn : null; }

export function textWidth(text, font = DEFAULT_CONFIG.text.node) {
  if (measurer) {
    const w = measurer(String(text), font);
    if (Number.isFinite(w) && w >= 0) return w;
  }
  return tableWidth(text, font);
}

const even = (v) => Math.ceil(v / 2) * 2;

// Tamanho automático de um nó pelo rótulo: texto + margem, nunca menor que
// o mínimo. Largura arredondada para cima, par (o centro cai em meia unidade
// no máximo).
export function autoNodeSize(label, shape = 'rect', sides, config = DEFAULT_CONFIG) {
  const { node, text } = config, lines = String(label ?? '').split('\n');
  let tw = 0;
  for (const l of lines) tw = Math.max(tw, textWidth(l, text.node));
  // Forma (spec nos): a caixa cresce até o texto, com a margem, caber dentro do
  // contorno. Círculo é quadrado: o diâmetro é a diagonal do texto.
  if (shape && shape !== 'rect' && SHAPES.includes(shape)) {
    const w0 = tw + 2 * node.shapePadding, h0 = lines.length * LINE + 2 * node.shapePadding, min = node.height;
    if (shape === 'circle') { const d = Math.max(min, even(Math.hypot(w0, h0))); return { width: d, height: d }; }
    const valid = Number.isInteger(sides) && sides >= SIDES_RANGE[0] && sides <= SIDES_RANGE[1];
    const s = fitScale(formOf({ shape, sides: valid ? sides : undefined }, config));
    return { width: Math.max(min, even(w0 * s)), height: Math.max(min, even(h0 * s)) };
  }
  return { width: Math.max(node.width, even(tw + 2 * node.padding)), height: Math.max(node.height, lines.length * LINE + 2 * node.padding) };
}

// Caixa do texto de uma aresta: uma linha, na fonte menor.
export function edgeTextSize(text, { text: t } = DEFAULT_CONFIG) {
  return { width: Math.ceil(textWidth(String(text).replace(/\s+/g, ' '), t.edge)), height: Math.ceil(t.edge * t.edgeHeight) };
}

// Container (spec containers). O automático com filhos tem o tamanho que o
// conteúdo pede, e quem o sabe é o motor (layout/nested.js). Aqui, a caixa do
// título: o mínimo de largura dele e o tamanho dele recolhido ou sem nada à
// vista, quando é um nó como os outros.
// Até onde o título escrito vai, a partir do canto do container: a margem sobra também no fim.
export const titleWidth = (label = '', { text, container } = DEFAULT_CONFIG) => Math.ceil(2 * container.titleInset + textWidth(String(label).toUpperCase(), text.title) + text.titleSpacing * text.title * String(label).length);
const FOLD_MARK = '\u25b8 '; // o ▸ do container recolhido
export function containerTitleSize(label = '', { text, node } = DEFAULT_CONFIG) {
  return { width: Math.max(node.width, even(textWidth(FOLD_MARK + String(label).toUpperCase(), text.title) + 2 * node.padding)), height: node.height };
}
