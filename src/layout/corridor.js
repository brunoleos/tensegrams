// O corredor por onde passam linhas lado a lado (spec arestas): dois nós que ficam a `gap` um do
// outro no eixo dele. Não é a folga do par, que se cumpre em qualquer eixo: os dois podem estar
// um acima do outro, e as linhas descem entre um e outro.
//
// Vale enquanto os dois continuam de frente um para o outro, ou quase (`within`): quem a pessoa
// leva para outro lugar fica livre.

import { STRIDE, X, Y, VX, VY, HALF_W, HALF_H } from '../physics/world.js';
import { EPS } from '../rounding.js';

// `a` vem antes de `b` no eixo `axis`; `share(a, b, eixo, direção, falta)` reparte o afastamento.
export function createCorridor({ a, b, axis, gap, within, share }) {
  const [P, V, H, Q, K] = axis === 'x' ? [X, VX, HALF_W, Y, HALF_H] : [Y, VY, HALF_H, X, HALF_W], A = a * STRIDE, B = b * STRIDE;
  const lack = ({ data: d }) => {
    if (d[B + P] <= d[A + P] || Math.abs(d[B + Q] - d[A + Q]) - d[A + K] - d[B + K] > within) return 0;
    return Math.max(0, d[A + H] + d[B + H] + gap - (d[B + P] - d[A + P]));
  };
  return {
    residual: lack,
    apply(world) {
      const d = world.data, D = lack(world);
      if (D <= EPS) return;
      const [sa, sb] = share(a, b, P, 1, D);
      d[A + P] -= D * sa; d[B + P] += D * sb;
      if (sa) d[A + V] = Math.min(d[A + V], 0);
      if (sb) d[B + V] = Math.max(d[B + V], 0);
    },
  };
}
