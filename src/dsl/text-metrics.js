// Medida de texto para o tamanho automático do nó (ESPECIFICACAO P8, N3).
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

export const LINE = 16;        // altura de uma linha de texto (unidades)
export const FONT = 13;        // tamanho da fonte do rótulo (unidades)
export const NODE_PAD = LINE;  // margem do texto à borda do nó, de cada lado
// Tamanho mínimo do nó automático: rótulos curtos dão nós iguais.
export const NODE_MIN = { width: 140, height: 3 * LINE };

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
export function autoNodeSize(label) {
  const lines = String(label ?? '').split('\n');
  let tw = 0;
  for (const l of lines) tw = Math.max(tw, textWidth(l));
  const w = Math.ceil((tw + 2 * NODE_PAD) / 2) * 2;
  const h = lines.length * LINE + 2 * NODE_PAD;
  return { width: Math.max(NODE_MIN.width, w), height: Math.max(NODE_MIN.height, h) };
}

// Tamanho automático de um container com filhos, no diagrama de cima
// (ESPECIFICACAO P10): depende só de QUANTOS filhos diretos ele tem, nunca
// de onde eles estão — o conteúdo é reduzido para caber. Cresce com a raiz
// do número de filhos, proporção 5:3 mais o cabeçalho, e nunca é mais
// estreito que o título.
export const CONTAINER_HEADER = 22;
export function autoContainerSize(childCount, label = '') {
  const n = Math.max(1, childCount | 0);
  const byCount = NODE_MIN.width * (1 + Math.sqrt(n));
  const byTitle = textWidth(String(label).toUpperCase(), 11) + 2 * NODE_PAD;
  const width = Math.ceil(Math.max(byCount, byTitle) / 2) * 2;
  const height = Math.ceil((byCount * 0.6 + CONTAINER_HEADER) / 2) * 2;
  return { width, height };
}

