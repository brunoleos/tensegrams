// Escala em que uma ARESTA vive (ESPECIFICACAO P10): a do subdiagrama que
// contém as duas pontas — o nível do ancestral comum mais próximo. Uma
// aresta entre dois nós do mesmo container está na escala do conteúdo dele;
// uma que sai de um container para a raiz está na escala da raiz.
//
// `scales` é Map<id, escala do nível em que o nó vive> (session.scales).
// Sem `scales` (motor sem escala aninhada), tudo vale 1.

export function edgeScaleFn(ir, scales) {
  if (!scales || !scales.size) return () => 1;
  const parentOf = new Map(ir.nodes.map((n) => [n.id, n.parent || null]));
  const memo = new Map();
  return (edge) => {
    const key = `${edge.source}\u0000${edge.target}`;
    if (memo.has(key)) return memo.get(key);
    // Cadeia da origem até a raiz; o primeiro ancestral do destino que
    // estiver nela é o ancestral comum. A escala do nível dele é a de
    // qualquer filho direto: o nó da cadeia logo abaixo.
    const chain = [];
    for (let id = edge.source; id != null; id = parentOf.get(id) ?? null) chain.push(id);
    const index = new Map(chain.map((id, i) => [id, i]));
    let s = 1;
    let below = edge.target, found = false;
    for (let id = parentOf.get(edge.target) ?? null; id != null; below = id, id = parentOf.get(id) ?? null) {
      if (index.has(id)) { s = scales.get(below) ?? 1; found = true; break; }
    }
    if (!found) {
      // Ancestral comum é a raiz — ou uma ponta contém a outra.
      if (index.has(edge.target)) s = scales.get(chain[index.get(edge.target) - 1] ?? edge.target) ?? 1;
      else s = scales.get(chain[chain.length - 1]) ?? 1;
    }
    memo.set(key, s);
    return s;
  };
}
