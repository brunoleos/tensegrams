// Contributor: cabo esticado entre dois corpos (spec posicionamento, «A aresta é um
// cabo esticado»). Puxa os dois um para o outro, em cada eixo por si, com a mesma
// força a qualquer distância: só afrouxa a menos de `slack` do alinhamento.
//
// Constante, e não proporcional à distância, porque o repouso de um nó com vários
// vizinhos passa a ser a mediana deles: alinhado com um, e não na média, onde não
// fica alinhado com ninguém. Por eixo, porque a linha desenhada é medida assim.
//
// `cables`: [{ a, b }] (slots). Força igual e oposta, que esfria com `alpha`. Encostados
// um no outro (`touching`), ela se reparte como a separação deles (`split`, os pesos):
// o contato empurra só quem cede, e, com o puxão igual nos dois, sobraria uma força sem
// reação que faria o par andar sozinho pela cena.

import { STRIDE, X, Y, FX, FY } from '../world.js';

const EVEN = [1 / 2, 1 / 2];
const clamp = (v) => (v < -1 ? -1 : v > 1 ? 1 : v);

export function createCables({ cables, tension, slack, split = null, touching = () => false }) {
  return {
    apply(world, ctx) {
      const d = world.data, f = tension * (ctx?.alpha ?? 1);
      for (const { a, b } of cables) {
        const A = a * STRIDE, B = b * STRIDE;
        const fx = f * clamp((d[B + X] - d[A + X]) / slack), fy = f * clamp((d[B + Y] - d[A + Y]) / slack);
        const [sa, sb] = split && touching(world, a, b) ? split(a, b) : EVEN;
        d[A + FX] += 2 * sa * fx; d[A + FY] += 2 * sa * fy;
        d[B + FX] -= 2 * sb * fx; d[B + FY] -= 2 * sb * fy;
      }
    },
  };
}
