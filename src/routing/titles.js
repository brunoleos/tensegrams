// O título de um container é um nó para as arestas (spec desvio-de-nos; autor,
// 2026-12-30): ninguém o cruza, e quem termina no container pode terminar nele. É a
// caixa do texto escrito, no canto de cima à esquerda, e não o cabeçalho inteiro.

import { CONTAINER_HEADER, titleWidth } from '../dsl/text-metrics.js';

// Os títulos dos containers abertos: Map<id, retângulo>. Recolhido, o container é um nó
// opaco, com o título no meio.
export function titlesOf(ir, containers, kOf) {
  const out = new Map();
  for (const n of ir.nodes) {
    const r = !n.collapsed && n.hasChildren && containers?.get(n.id), k = kOf(n.id);
    if (r) out.set(n.id, { x: r.x, y: r.y, width: Math.min(r.width, titleWidth(n.label ?? n.id) * k), height: Math.min(r.height, CONTAINER_HEADER * k) });
  }
  return out;
}

// Onde pousa uma ponta que chega por dentro ao contato `p` da borda: se o título está
// no caminho, no lado de dentro dele.
export function landOn(title, p) {
  if (!title || p.x > title.x + title.width || p.y > title.y + title.height) return p;
  return { ...p, x: Math.abs(p.nx) > 1e-6 ? title.x + title.width : p.x, y: Math.abs(p.ny) > 1e-6 ? title.y + title.height : p.y };
}
