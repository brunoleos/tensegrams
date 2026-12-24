// Medida de texto para o tamanho automático do nó (spec medidas).
//
// A unidade do diagrama é a espessura da borda mais fina; `LINE` é a altura
// de uma linha de texto nessa unidade (o tema decide a razão texto/borda).
// O texto do nó tem altura de fonte FONT (em unidades) e peso médio.
//
// Largura: no navegador, a app instala um medidor real (canvas) com
// setTextMeasurer; sem ele (Node: testes, bancada), vale a tabela abaixo, de
// larguras médias de uma sem serifa de sistema (em frações do tamanho da
// fonte). A tabela é determinística: a mesma descrição dá o mesmo tamanho em
// qualquer máquina que não instale outro medidor.

import { SHAPES, SIDES_RANGE, fitScale } from '../shapes/outline.js';

// A única razão fixa do tema: uma linha de texto vale 16 bordas finas.
// Todo outro comprimento interno é escrito a partir dela (P8).
export const LINE = 16;        // altura de uma linha de texto, em bordas
export const FONT = (13 / 16) * LINE; // tamanho da fonte do rótulo
export const NODE_PAD = LINE;  // margem do texto à borda do nó, de cada lado
// Tamanho mínimo do nó automático: rótulos curtos dão nós iguais.
export const NODE_MIN = { width: 9 * LINE, height: 3 * LINE };

// Folga padrão de cada lado do nó (`collision.nodePad`): no vão entre dois
// nós cabem a dobra da aresta, um trecho de linha e a seta (spec nos).
export const NODE_GAP = 1.5 * LINE;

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

export function textWidth(text, font = FONT) {
  if (measurer) {
    const w = measurer(String(text), font);
    if (Number.isFinite(w) && w >= 0) return w;
  }
  return tableWidth(text, font);
}

// Tamanho automático de um nó pelo rótulo: texto + margem, nunca menor que
// o mínimo. Largura arredondada para cima, par (o centro cai em meia unidade
// no máximo).
export function autoNodeSize(label, shape = 'rect', sides) {
  const lines = String(label ?? '').split('\n');
  let tw = 0;
  for (const l of lines) tw = Math.max(tw, textWidth(l));
  // Forma (spec nos): a caixa cresce até o texto, com meia linha de margem, caber
  // dentro do contorno. Círculo é quadrado: o diâmetro é a diagonal do texto.
  if (shape && shape !== 'rect' && SHAPES.includes(shape)) {
    const w0 = tw + LINE, h0 = lines.length * LINE + LINE;
    const even = (v) => Math.ceil(v / 2) * 2;
    const min = NODE_MIN.height;
    if (shape === 'circle') { const d = Math.max(min, even(Math.hypot(w0, h0))); return { width: d, height: d }; }
    const n = Number.isInteger(sides) && sides >= SIDES_RANGE[0] && sides <= SIDES_RANGE[1] ? sides : undefined;
    const s = fitScale(shape, n);
    return { width: Math.max(min, even(w0 * s)), height: Math.max(min, even(h0 * s)) };
  }
  const w = Math.ceil((tw + 2 * NODE_PAD) / 2) * 2;
  const h = lines.length * LINE + 2 * NODE_PAD;
  return { width: Math.max(NODE_MIN.width, w), height: Math.max(NODE_MIN.height, h) };
}

// Caixa do texto de uma aresta: uma linha, na fonte menor (`.edge-label`).
export const EDGE_FONT = (11 / 16) * LINE;
export function edgeTextSize(text) {
  return { width: Math.ceil(textWidth(String(text).replace(/\s+/g, ' '), EDGE_FONT)), height: Math.ceil(EDGE_FONT * 1.25) };
}

// Tamanho automático de um container com filhos, no diagrama de cima
// (spec containers): depende só de QUANTOS filhos diretos ele tem, nunca
// de onde eles estão — o conteúdo é reduzido para caber. Cresce com a raiz
// do número de filhos, proporção 5:3 mais o cabeçalho, e nunca é mais
// estreito que o título.
export const CONTAINER_HEADER = 1.5 * LINE;
export const CONTAINER_PADDING = 1.5 * LINE; // folga interna padrão do container
export const TITLE_FONT = (11 / 16) * LINE; // fonte do título do container
export function autoContainerSize(childCount, label = '') {
  const n = Math.max(1, childCount | 0);
  const byCount = NODE_MIN.width * (1 + Math.sqrt(n));
  const byTitle = textWidth(String(label).toUpperCase(), TITLE_FONT) + 2 * NODE_PAD;
  const width = Math.ceil(Math.max(byCount, byTitle) / 2) * 2;
  const height = Math.ceil((byCount * 0.6 + CONTAINER_HEADER) / 2) * 2;
  return { width, height };
}

