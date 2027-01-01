// O texto de aresta com corpo no motor (spec arestas), sem passar pela rota: as opções que
// já começam com espaço aberto para todo texto da cena.
export const withRoom = (ir, opts = {}) => ({ ...opts, live: { ...opts.live, textSeeds: new Map(ir.edges.filter((e) => e.label).map((e) => [e.id, null])) } });
