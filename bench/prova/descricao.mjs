// O que se confere numa descrição da coleção, sem desenhar: se ela diz tudo o
// que o original diz, e quanto custa além de nós, ligações, textos e
// containers (spec prova).

const pairOf = (a, b) => [a, b].sort().join('|');
const words = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// Diferenças entre a descrição compilada (IR) e o original gravado. [] = igual.
// Quebra de linha é apresentação: compara-se o texto com espaços simples.
export function differences(ir, original) {
  const out = [];
  const want = new Map([...original.containers, ...original.nos].map((n) => [n.id, n]));
  const have = new Map(ir.nodes.map((n) => [n.id, n]));
  for (const [id, n] of want) {
    const h = have.get(id);
    if (!h) { out.push(`falta o nó ${id}`); continue; }
    if (words(h.label || id) !== words(n.texto)) out.push(`texto de ${id}: «${words(h.label)}» em vez de «${words(n.texto)}»`);
    if ((h.parent || null) !== (n.dentro || null)) out.push(`${id} está em ${h.parent || 'raiz'}, e no original em ${n.dentro || 'raiz'}`);
  }
  for (const id of have.keys()) if (!want.has(id)) out.push(`o nó ${id} não existe no original`);
  // Ligações: o mesmo par pode se repetir, e o texto diz qual é qual.
  const key = (a, b, t) => `${pairOf(a, b)}: ${words(t)}`;
  const left = original.ligacoes.map((e) => key(e.de, e.para, e.texto));
  for (const e of ir.edges) {
    const k = key(e.source, e.target, e.label);
    const i = left.indexOf(k);
    if (i < 0) out.push(`ligação a mais: ${k}`); else left.splice(i, 1);
  }
  for (const k of left) out.push(`falta a ligação ${k}`);
  return out;
}

const MEASURES = new Set(['x', 'y', 'w', 'h', 'r', 'from', 'to', 'band', 'points', 'reach', 'size', 'padding']);
const countNumbers = (v) => {
  if (typeof v === 'number') return v === 0 ? 0 : 1;
  if (Array.isArray(v)) return v.reduce((n, x) => n + countNumbers(x), 0);
  if (typeof v === 'string') return (v.match(/(?<![\w.])\d*\.?\d+/g) || []).filter((x) => Number(x) !== 0).length;
  return 0;
};

// Custo da descrição (saída de `parse`): relações declaradas além do básico, e
// números escolhidos a olho para acertar o desenho. A posição na ordem é uma
// relação («vem depois de»), não um número escolhido.
export function cost(parsed) {
  const c = { regioes: 0, entradas: 0, posicoes: 0, outras: 0, numeros: 0 };
  const region = (attrs) => {
    c.regioes += 1;
    for (const [k, v] of Object.entries(attrs || {})) if (MEASURES.has(k) || k === 'k') c.numeros += countNumbers(v);
  };
  for (const { attrs } of parsed.regions.values()) region(attrs);
  for (const { value } of parsed.vars.values()) c.numeros += countNumbers(value);
  for (const { attrs } of parsed.nodes.values()) {
    const a = attrs || {};
    if (a.region !== undefined) {
      for (const r of Array.isArray(a.region) ? a.region : [a.region]) {
        if (r && typeof r === 'object') region(r); else c.entradas += 1;
      }
    }
    if (a.order !== undefined) c.posicoes += 1;
    for (const k of ['overlap', 'weight']) if (a[k] !== undefined) c.outras += 1;
    for (const k of ['size', 'padding', 'weight']) if (a[k] !== undefined) c.numeros += countNumbers(a[k]);
  }
  for (const { attrs } of parsed.edges.values()) if (attrs?.overlap !== undefined) c.outras += 1;
  c.relacoes = c.regioes + c.entradas + c.posicoes + c.outras;
  return c;
}
