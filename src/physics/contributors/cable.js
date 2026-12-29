// Contributor: cabo esticado entre dois corpos (spec posicionamento, «A aresta é um
// cabo esticado»). Puxa os dois um para o outro, em cada eixo por si, com a mesma
// força a qualquer distância: só afrouxa a menos de `slack` do alinhamento.
//
// Constante, e não proporcional à distância, porque o repouso de um nó com vários
// vizinhos passa a ser a mediana deles: alinhado com um, e não na média, onde não
// fica alinhado com ninguém. Por eixo, porque a linha desenhada é medida assim.
//
// `cables`: [{ a, b }] (slots). Força igual e oposta, que esfria com `alpha`.

import { STRIDE, X, Y, FX, FY } from '../world.js';

const clamp = (v) => (v < -1 ? -1 : v > 1 ? 1 : v);

export function createCables({ cables, tension, slack }) {
  return {
    apply(world, ctx) {
      const d = world.data, f = tension * (ctx?.alpha ?? 1);
      for (const { a, b } of cables) {
        const A = a * STRIDE, B = b * STRIDE;
        const fx = f * clamp((d[B + X] - d[A + X]) / slack), fy = f * clamp((d[B + Y] - d[A + Y]) / slack);
        d[A + FX] += fx; d[A + FY] += fy;
        d[B + FX] -= fx; d[B + FY] -= fy;
      }
    },
  };
}
