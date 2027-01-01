// O título de um container é um nó para as arestas (spec desvio-de-nos; autor,
// 2026-12-30): ninguém o cruza, e quem termina no container pode terminar nele. É a
// caixa do texto escrito, no canto de cima à esquerda, e não o cabeçalho inteiro.

import { titleWidth } from '../dsl/text-metrics.js';
import { DEFAULT_CONFIG } from '../dsl/config.js';
import { NEAR } from '../rounding.js';

// Os títulos dos containers abertos: Map<id, retângulo>. Recolhido, o container é um nó
// opaco, com o título no meio.
export function titlesOf(ir, containers, kOf, config = DEFAULT_CONFIG) {
  const out = new Map();
  for (const n of ir.nodes) {
    const r = !n.collapsed && n.hasChildren && containers?.get(n.id), k = kOf(n.id);
    if (r) out.set(n.id, { x: r.x, y: r.y, width: Math.min(r.width, titleWidth(n.label ?? n.id, config) * k), height: Math.min(r.height, config.container.header * k) });
  }
  return out;
}

// Onde pousa uma ponta que chega por dentro ao contato `p` da borda: se o título está
// no caminho, no lado de dentro dele.
export function landOn(title, p) {
  if (!title || p.x > title.x + title.width || p.y > title.y + title.height) return p;
  return { ...p, x: Math.abs(p.nx) > NEAR ? title.x + title.width : p.x, y: Math.abs(p.ny) > NEAR ? title.y + title.height : p.y };
}
