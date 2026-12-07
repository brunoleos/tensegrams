// Sistema único de colisão — broad-phase (spatial hash) + narrow-phase
// (AABB×AABB) + contato proporcional (P puro, ADR-0011).
//
// - Contato P: força = Kp·penetração no eixo de menor sobreposição, sem
//   memória entre passos. O termo integral (PI) saiu: mantinha ciclo-limite e
//   o motor já o usava desligado (Ki 0); ver docs/DECISOES.md (ADR-0011).
//   Colisão não escala por alpha: precisa ficar firme no repouso.
// - Sem `split`, a força é igual e oposta nos dois corpos e o integrador a
//   converte pela massa inversa: o pinado (invMass 0) não cede.
//
// Split por par (ADR-0021, opcional): `split(a, b)` devolve [fa, fb] com
// fa + fb = 1, a fração da separação que cada corpo absorve (os pesos de
// nodeLayers, calculados pelo compilador). O corpo a recebe 2·fa·f e o b
// 2·fb·f: a taxa de separação do par é a mesma do 50/50, só a divisão muda.
//
// Gate por camada de sobreposição (docs/ESPECIFICACAO.md, S1–S3): todo par
// colide, salvo se os dois compartilham uma camada de sobreposição
// (`layers` do corpo). Exclusões de domínio (nó × seu container ancestral, aresta ×
// seus endpoints) são injetadas pelo compilador via `pairFilter` — a física
// permanece agnóstica de domínio.

import { STRIDE, X, Y, FX, FY, HALF_W, HALF_H } from './world.js';
import { buildGrid, eachCandidatePair } from './spatial-grid.js';

export function layersIntersect(a, b) {
  if (!a || !b || a.size === 0 || b.size === 0) return false;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const l of small) if (big.has(l)) return true;
  return false;
}

// Factory: cria um contributor de colisão (sem estado).
// `pairFilter(world, a, b) => boolean` (opcional) aplica exclusões de domínio
// após o gate de camada.
export function createCollision(opts = {}) {
  const Kp = opts.Kp ?? 0.5;
  const pad = opts.pad ?? 0;
  const pairFilter = opts.pairFilter ?? null;
  const split = opts.split ?? null;

  function apply(world) {
    const grid = buildGrid(world, { pad });
    const { data, layers } = world;

    eachCandidatePair(grid, (a, b) => {
      if (layersIntersect(layers[a], layers[b])) return; // mesma camada: pode sobrepor
      if (pairFilter && !pairFilter(world, a, b)) return;

      const oa = a * STRIDE, ob = b * STRIDE;
      const dx = data[ob + X] - data[oa + X];
      const dy = data[ob + Y] - data[oa + Y];
      // Contrato = PADDED BBox: `pad` é o gap POR LADO (cada corpo contribui o
      // seu) → separação alvo = 2·pad. A broad-phase (buildGrid) infla cada
      // corpo por `pad`, então é consistente.
      const sx = data[oa + HALF_W] + data[ob + HALF_W] + 2 * pad;
      const sy = data[oa + HALF_H] + data[ob + HALF_H] + 2 * pad;
      const ox = sx - Math.abs(dx);
      const oy = sy - Math.abs(dy);
      if (ox <= 0 || oy <= 0) return; // separados

      const axisX = ox < oy;
      const f = Kp * (axisX ? ox : oy);
      let fa = f, fb = f;
      if (split) { const sp = split(a, b); fa = 2 * f * sp[0]; fb = 2 * f * sp[1]; }
      if (axisX) {
        const dir = dx >= 0 ? 1 : -1;          // direção a→b
        data[oa + FX] -= fa * dir;
        data[ob + FX] += fb * dir;
      } else {
        const dir = dy >= 0 ? 1 : -1;
        data[oa + FY] -= fa * dir;
        data[ob + FY] += fb * dir;
      }
    });
  }

  return { apply };
}
