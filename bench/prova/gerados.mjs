// 24 diagramas gerados, sempre os mesmos: oito fluxogramas com ordem, oito
// arquiteturas (metade com um container) e oito máquinas de estados. Servem para
// conferir que um ajuste feito nas doze cenas da prova vale fora delas: não se ajusta
// nada olhando para eles.
import { mulberry32 } from '../layout/lib/scenarios.mjs';

const WORDS = ['pedido', 'validar', 'conta do cliente', 'fila', 'enviar aviso', 'relatório', 'pagamento', 'estoque', 'revisar dados', 'cache', 'banco de dados', 'sessão', 'aprovar', 'portal', 'busca', 'arquivo'];

export function gerados() {
  return Object.fromEntries(Array.from({ length: 24 }, (_, i) => {
    const kind = ['fluxo', 'arquitetura', 'estados'][Math.floor(i / 8)];
    return [`${kind}-${(i % 8) + 1}`, diagram(kind, mulberry32(1000 + i * 77), kind === 'arquitetura' && i % 2 === 1)];
  }));
}

function diagram(kind, random, boxed) {
  const n = 8 + Math.floor(random() * 12), word = () => WORDS[Math.floor(random() * WORDS.length)];
  const edges = [], seen = new Set(), level = [0];
  const link = (a, b) => {
    if (a === b || seen.has(`${a}-${b}`) || seen.has(`${b}-${a}`)) return;
    seen.add(`${a}-${b}`); edges.push([a, b]);
  };
  for (let v = 1; v < n; v++) {
    const from = Math.max(0, v - 1 - Math.floor(random() * (kind === 'fluxo' ? 3 : 5)));
    link(from, v); level[v] = level[from] + 1;
  }
  const extra = Math.round(n * (kind === 'fluxo' ? 0.2 : 0.35));
  for (let t = 0; t < extra * 3 && edges.length < n - 1 + extra; t++) link(Math.floor(random() * n), Math.floor(random() * n));
  const exits = Array(n).fill(0);
  for (const [a] of edges) exits[a]++;

  const out = kind === 'fluxo' ? ['regions:', '  fluxo: { shape: line, x: 0, anchor: members, k: 1, order: y }'] : [];
  out.push('connections:', ...edges.map(([a, b]) => `  - [n${a}, n${b}]`));
  for (let v = 0; v < n; v++) {
    const attrs = [`label: "${word()} ${v}"`];
    if (kind === 'fluxo') attrs.push('region: fluxo', `order: ${level[v] + 1}`, ...(exits[v] > 1 ? ['shape: diamond'] : []));
    if (boxed && v >= n - 5) attrs.push('parent: caixa');
    out.push(`n${v}: { ${attrs.join(', ')} }`);
  }
  if (boxed) out.push('caixa: { label: Interno }');
  for (const [a, b] of edges) {
    const chance = kind === 'estados' ? 0.85 : kind === 'arquitetura' ? 0.4 : exits[a] > 1 ? 1 : 0;
    if (random() < chance) out.push(`? [n${a}, n${b}]`, `: { label: "${kind === 'fluxo' ? (random() < 0.5 ? 'sim' : 'não') : word()}" }`);
  }
  return `${out.join('\n')}\n`;
}
