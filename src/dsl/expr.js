// Expressões de medida da DSL (docs/ESPECIFICACAO.md, seção 3.4; premissa P8:
// nenhuma dimensão em pixels). Toda medida é um número na unidade do
// diagrama (1 = a borda mais fina) ou uma expressão em texto:
//
//   size: [9 * line, auto]          line = altura de uma linha de texto
//   size: [a.width, a.height]       referência ao tamanho de outro nó
//   reach: 2 * col + folga          variáveis do bloco `vars:`
//   r: max(a.width, 6 * line)       min(...) e max(...)
//
// Gramática: + − * / com parênteses, menos unário, números, nomes
// (variável ou `line`), `id.width` / `id.height` (id entre aspas se tiver
// hífen ou ponto) e as funções min e max. `auto` só vale sozinho, onde o
// chamador aceitar (tamanho de nó).
//
// Módulo puro: parse → árvore; evaluate(árvore, resolve) → número. Erros
// são exceções com mensagem em português; o chamador vira aviso.

export const AUTO = Symbol('auto');

const FUNCS = {
  min: (args) => Math.min(...args),
  max: (args) => Math.max(...args),
};

function tokenize(src) {
  const out = [];
  let i = 0;
  const s = String(src);
  while (i < s.length) {
    const c = s[i];
    if (c === ' ' || c === '\t') { i++; continue; }
    if ((c >= '0' && c <= '9') || (c === '.' && s[i + 1] >= '0' && s[i + 1] <= '9')) {
      let j = i;
      while (j < s.length && ((s[j] >= '0' && s[j] <= '9') || s[j] === '.')) j++;
      const n = Number(s.slice(i, j));
      if (!Number.isFinite(n)) throw new Error(`número inválido "${s.slice(i, j)}"`);
      out.push({ t: 'num', v: n });
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++;
      out.push({ t: 'name', v: s.slice(i, j) });
      i = j;
      continue;
    }
    if (c === '"' || c === "'") {
      const j = s.indexOf(c, i + 1);
      if (j < 0) throw new Error('aspas sem fechar');
      out.push({ t: 'name', v: s.slice(i + 1, j), quoted: true });
      i = j + 1;
      continue;
    }
    if ('+-*/(),.'.includes(c)) { out.push({ t: c }); i++; continue; }
    throw new Error(`caractere inesperado "${c}"`);
  }
  return out;
}

// Árvore: { num } | { ref: nome } | { ref: id, prop: 'width'|'height' } |
// { op, a, b } | { neg: a } | { call: nome, args } | { auto: true }
export function parseExpr(src) {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const eat = (t) => { if (toks[p] && toks[p].t === t) return toks[p++]; return null; };
  const need = (t) => { const k = eat(t); if (!k) throw new Error(`esperava "${t}"`); return k; };

  function primary() {
    const k = peek();
    if (!k) throw new Error('expressão incompleta');
    if (eat('(')) { const e = sum(); need(')'); return e; }
    if (eat('-')) return { neg: primary() };
    if (k.t === 'num') { p++; return { num: k.v }; }
    if (k.t === 'name') {
      p++;
      if (!k.quoted && eat('(')) {
        if (!FUNCS[k.v]) throw new Error(`função desconhecida "${k.v}" (min, max)`);
        const args = [];
        if (!eat(')')) { do args.push(sum()); while (eat(',')); need(')'); }
        if (!args.length) throw new Error(`${k.v}() precisa de argumentos`);
        return { call: k.v, args };
      }
      if (eat('.')) {
        const prop = peek();
        if (!prop || prop.t !== 'name' || (prop.v !== 'width' && prop.v !== 'height')) {
          throw new Error(`depois de "${k.v}." esperava width ou height`);
        }
        p++;
        return { ref: k.v, prop: prop.v };
      }
      if (k.quoted) throw new Error(`"${k.v}" entre aspas precisa de .width ou .height`);
      if (k.v === 'auto') return { auto: true };
      return { ref: k.v };
    }
    throw new Error(`símbolo inesperado "${k.t}"`);
  }
  function product() {
    let a = primary();
    for (;;) {
      if (eat('*')) a = { op: '*', a, b: primary() };
      else if (eat('/')) a = { op: '/', a, b: primary() };
      else return a;
    }
  }
  function sum() {
    let a = product();
    for (;;) {
      if (eat('+')) a = { op: '+', a, b: product() };
      else if (eat('-')) a = { op: '-', a, b: product() };
      else return a;
    }
  }
  const tree = sum();
  if (p < toks.length) throw new Error(`sobrou "${toks[p].t === 'name' || toks[p].t === 'num' ? toks[p].v : toks[p].t}"`);
  if (containsAuto(tree) && !tree.auto) throw new Error('auto só vale sozinho, não dentro de uma conta');
  return tree;
}

function containsAuto(t) {
  if (!t || typeof t !== 'object') return false;
  if (t.auto) return true;
  if (t.neg) return containsAuto(t.neg);
  if (t.op) return containsAuto(t.a) || containsAuto(t.b);
  if (t.call) return t.args.some(containsAuto);
  return false;
}

// Referências que a árvore usa: [{ name, prop|null }].
export function refsOf(tree, out = []) {
  if (!tree || typeof tree !== 'object') return out;
  if (tree.ref != null) out.push({ name: tree.ref, prop: tree.prop || null });
  if (tree.neg) refsOf(tree.neg, out);
  if (tree.op) { refsOf(tree.a, out); refsOf(tree.b, out); }
  if (tree.call) for (const a of tree.args) refsOf(a, out);
  return out;
}

// resolve(nome, prop|null) → número (ou lança). Devolve número ou AUTO.
export function evaluate(tree, resolve) {
  if (tree.auto) return AUTO;
  const ev = (t) => {
    if (t.num != null) return t.num;
    if (t.ref != null) {
      const v = resolve(t.ref, t.prop || null);
      if (!Number.isFinite(v)) throw new Error(`"${t.ref}${t.prop ? '.' + t.prop : ''}" não tem valor`);
      return v;
    }
    if (t.neg) return -ev(t.neg);
    if (t.call) return FUNCS[t.call](t.args.map(ev));
    const a = ev(t.a), b = ev(t.b);
    switch (t.op) {
      case '+': return a + b;
      case '-': return a - b;
      case '*': return a * b;
      default:
        if (b === 0) throw new Error('divisão por zero');
        return a / b;
    }
  };
  const v = ev(tree);
  if (!Number.isFinite(v)) throw new Error('resultado não é um número');
  return v;
}

// Valor cru da DSL (número do YAML ou texto) → árvore. Número vira { num }.
// null/undefined/booleano/vazio → null (ausente).
export function toTree(raw) {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) throw new Error('número inválido');
    return { num: raw };
  }
  if (typeof raw === 'string') return parseExpr(raw);
  throw new Error('esperava um número ou uma expressão');
}

// Dimensão de uma expressão (P8: número solto num comprimento é pixel com
// outro nome). 0 = número puro (coeficiente, contagem de bordas); 1 =
// comprimento; 2 = área, e assim por diante. `dimOf(nome, prop)` dá a
// dimensão de cada referência: `line` e `id.width` são 1; uma variável tem
// a dimensão da sua definição. O literal 0 vale em qualquer dimensão (zero
// é zero em qualquer unidade). Soma, subtração, min e max exigem a mesma
// dimensão dos dois lados: `2 * line + 4` é erro (o 4 seria um pixel).
// Devolve a dimensão, ou lança com a explicação.
export function dimensionOf(tree, dimOf) {
  const ZERO = Symbol('zero');
  const same = (ds, what) => {
    const real = ds.filter((d) => d !== ZERO);
    if (!real.length) return ZERO;
    if (real.some((d) => d !== real[0])) throw new Error(`${what} mistura comprimento com número solto (o número solto seria um pixel); escreva-o em line ou no tamanho de um elemento`);
    return real[0];
  };
  const dim = (t) => {
    if (t.auto) return ZERO;
    if (t.num != null) return t.num === 0 ? ZERO : 0;
    if (t.ref != null) return dimOf(t.ref, t.prop || null);
    if (t.neg) return dim(t.neg);
    if (t.call) return same(t.args.map(dim), `${t.call}(...)`);
    const a = dim(t.a), b = dim(t.b);
    if (t.op === '+' || t.op === '-') return same([a, b], `"${t.op}"`);
    if (a === ZERO || b === ZERO) return ZERO;
    return t.op === '*' ? a + b : a - b;
  };
  const d = dim(tree);
  return d === ZERO ? null : d; // null = vale em qualquer dimensão (é zero)
}
