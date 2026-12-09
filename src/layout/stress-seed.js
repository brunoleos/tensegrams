// Semente de cold start por stress (SMACOF sobre distâncias de grafo).
//
// Nós ligados nascem perto e o layout de partida já reflete a topologia: na
// bancada, cortou 43% dos cruzamentos (syn:30 e syn:100, 3 seeds) sem custo
// de estabilidade, contra 13–37% de molas fortes que desestabilizam
// (docs/DECISOES.md, bake-off). A hierarquia entra como aresta filho→pai
// (irmãos ficam a 2 saltos), então containers também nascem agrupados.
//
// Determinística e independente da ordem do YAML: parte das posições de
// `initial` (a semente em círculo por BFS ordenada por id) e itera sobre os
// ids em ordem.

export function stressSeed(ids, edges, { initial, length = 160, iterations } = {}) {
  const order = [...ids].sort();
  const N = order.length;
  const out = new Map();
  if (!N) return out;
  const idx = new Map(order.map((id, i) => [id, i]));
  const adj = order.map(() => []);
  for (const [a, b] of edges) {
    const i = idx.get(a), j = idx.get(b);
    if (i === undefined || j === undefined || i === j) continue;
    adj[i].push(j); adj[j].push(i);
  }

  // Distâncias de grafo (BFS de cada nó); desconexos ficam a maxd + 1.
  const D = new Array(N);
  let maxd = 1;
  for (let s = 0; s < N; s++) {
    const d = new Float64Array(N).fill(Infinity);
    d[s] = 0;
    const q = [s];
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      for (const v of adj[u]) if (d[v] === Infinity) { d[v] = d[u] + 1; q.push(v); }
    }
    for (const x of d) if (x !== Infinity && x > maxd) maxd = x;
    D[s] = d;
  }
  for (const d of D) for (let i = 0; i < N; i++) if (d[i] === Infinity) d[i] = maxd + 1;

  let X = order.map((id, i) => {
    const p = initial && initial.get(id);
    if (p) return [p[0], p[1]];
    const a = (i / N) * Math.PI * 2;
    return [Math.cos(a) * length, Math.sin(a) * length];
  });
  // Iterações: 60 bastam até algumas centenas de nós; o custo é O(N²) cada.
  const iters = iterations ?? (N <= 400 ? 60 : N <= 1000 ? 25 : 10);
  for (let it = 0; it < iters; it++) {
    const Y = new Array(N);
    for (let i = 0; i < N; i++) {
      let wsum = 0, sx = 0, sy = 0;
      const xi = X[i], Di = D[i];
      for (let j = 0; j < N; j++) {
        if (i === j) continue;
        const dij = Di[j] * length;
        const w = 1 / (dij * dij);
        const dx = xi[0] - X[j][0], dy = xi[1] - X[j][1];
        const dist = Math.hypot(dx, dy) || 1e-6;
        sx += w * (X[j][0] + (dij * dx) / dist);
        sy += w * (X[j][1] + (dij * dy) / dist);
        wsum += w;
      }
      // Nó sozinho (N = 1): sem outro termo, fica onde está (0/0 dava NaN).
      Y[i] = wsum > 0 ? [sx / wsum, sy / wsum] : xi;
    }
    X = Y;
  }
  order.forEach((id, i) => out.set(id, X[i]));
  return out;
}
