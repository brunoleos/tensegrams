// Sistema único de colisão — broad-phase (spatial hash) + narrow-phase
// (AABB×AABB) + contato proporcional (P puro, ADR-0011).
//
// - Contato P: força = Kp·penetração no eixo de menor sobreposição, sem
//   memória entre passos. O termo integral (PI) saiu: mantinha ciclo-limite e
//   o motor já o usava desligado (Ki 0); ver o ADR-0011.
//   Colisão não escala por alpha: precisa ficar firme no repouso.
// - Sem `split`, a força é igual e oposta nos dois corpos e o integrador a
//   converte pela massa inversa: o pinado (invMass 0) não cede.
//
// Split por par (ADR-0021, opcional): `split(a, b)` devolve [fa, fb] com
// fa + fb = 1, a fração da separação que cada corpo absorve (os pesos de
// `weight`, calculados pelo compilador). O corpo a recebe 2·fa·f e o b
// 2·fb·f: a taxa de separação do par é a mesma do 50/50, só a divisão muda.
//
// Gate por camada de sobreposição (spec sobreposicao): todo par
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
  const Kp = opts.Kp ?? 1;
  const pad = opts.pad ?? 0;
  const pairFilter = opts.pairFilter ?? null;
  const split = opts.split ?? null;
  // Folga por corpo: um número para todos, ou uma função do slot.
  const padOf = typeof pad === 'function' ? pad : () => pad;
  // O vão de um par, se não é a soma das duas folgas; `widest`: metade do maior deles, para a
  // busca de vizinhos alcançá-lo.
  const pairPad = opts.pairPad ?? ((a, b) => padOf(a) + padOf(b)), widest = opts.widest ?? 0;
  // Eixo de separação imposto pelo compilador (X ou Y), ou null: o de menor
  // sobreposição.
  const axisOf = opts.axisOf ?? null;

  function apply(world) {
    const grid = buildGrid(world, { pad: (slot) => Math.max(padOf(slot), widest) });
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
      const pads = pairPad(a, b);
      const sx = data[oa + HALF_W] + data[ob + HALF_W] + pads;
      const sy = data[oa + HALF_H] + data[ob + HALF_H] + pads;
      const ox = sx - Math.abs(dx);
      const oy = sy - Math.abs(dy);
      if (ox <= 0 || oy <= 0) return; // separados

      const forced = axisOf ? axisOf(a, b) : null;
      const axisX = forced === null ? ox < oy : forced === X;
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
