// Quem pede espaço (specs arestas e pontas-de-aresta; autor, 2027-01-01): a ponta que não
// cabe em nenhum contato do seu nó e o texto que não cabe em nenhum lugar da sua linha.
// Quem está no caminho se afasta.
//
// As pontas pedem todas juntas, e cada uma só o que falta. Os textos esperam por elas, porque
// a linha muda, e em cada nó um pede por vez, o da linha mais curta antes: ela tem menos onde
// pôr o texto, e muitos dos outros passam a caber quando os nós se afastam por ele. Pedindo
// todos juntos, 142 textos ganhavam espaço em 44 cenas; assim, 118.

// Quando pedir: com a cena parada e, enquanto alguém é atendido, a cada `every` passos
// (`live.roomEvery`). Esperar a cena parar de novo a cada pedido custava três vezes mais
// passos. `ask()` → os pedidos de agora. Chamado a cada passo; diz se alguém foi atendido.
export function createRooms(session, every, ask) {
  let since = null;   // passos desde o último atendido; null, ninguém na vez passada
  return () => {
    if (!session.settled && (since === null || ++since < every)) return false;
    const opened = session.room(ask());
    since = opened ? 0 : null;
    return opened;
  };
}

// routes: o que routeAll devolve. → [{ text: id da aresta } | { edge, a, b, gap, side } | { edge, a, text, gap }]
export function asksForRoom(ir, routes) {
  const gaps = ir.edges.flatMap((e) => routes.get(e.id)?.crowded || []);
  const waiting = ir.edges.filter((e) => routes.get(e.id)?.homeless !== undefined).sort((a, b) => routes.get(a.id).homeless - routes.get(b.id).homeless);
  const busy = new Set(), out = [...gaps, ...(routes.used || []).map((g) => ({ ...g, used: true }))];
  for (const { id, source, target } of waiting) {
    if (!busy.has(source) && !busy.has(target)) out.push({ text: id });
    busy.add(source).add(target);
  }
  return out;
}
