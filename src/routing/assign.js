// Atribuição de menor custo total (método húngaro, O(linhas² · colunas)): cada
// linha fica com uma coluna só dela. `cost[linha][coluna]`, com ao menos tantas
// colunas quantas linhas. → a coluna de cada linha.
export function assign(cost) {
  const n = cost.length, m = n ? cost[0].length : 0;
  const u = new Float64Array(n + 1), v = new Float64Array(m + 1), row = new Int32Array(m + 1), way = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    row[0] = i;
    let j0 = 0;
    const min = new Float64Array(m + 1).fill(Infinity), used = new Uint8Array(m + 1);
    do {
      used[j0] = 1;
      const i0 = row[j0];
      let delta = Infinity, j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const c = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (c < min[j]) { min[j] = c; way[j] = j0; }
        if (min[j] < delta) { delta = min[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) if (used[j]) { u[row[j]] += delta; v[j] -= delta; } else min[j] -= delta;
      j0 = j1;
    } while (row[j0] !== 0);
    do { const j1 = way[j0]; row[j0] = row[j1]; j0 = j1; } while (j0);
  }
  const out = new Array(n).fill(-1);
  for (let j = 1; j <= m; j++) if (row[j]) out[row[j] - 1] = j - 1;
  return out;
}
