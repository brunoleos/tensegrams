// Quem pede espaço (spec arestas; autor, 2027-01-01): o texto que não cabe em nenhum lugar
// da sua linha. Os dois nós da aresta se afastam, e a linha passa por ele entre os dois.
//
// Em cada nó, um pedido por vez, o da linha mais curta: ela tem menos onde pôr o texto, e
// muitos dos outros passam a caber quando os nós se afastam por ele. Pedindo todos juntos,
// 142 textos ganhavam espaço em 44 cenas; assim, 118.

// routes: o que routeAll devolve. → [id da aresta]
export function asksForRoom(ir, routes) {
  const waiting = ir.edges.filter((e) => routes.get(e.id)?.homeless !== undefined).sort((a, b) => routes.get(a.id).homeless - routes.get(b.id).homeless);
  const busy = new Set(), out = [];
  for (const { id, source, target } of waiting) {
    if (!busy.has(source) && !busy.has(target)) out.push(id);
    busy.add(source).add(target);
  }
  return out;
}
