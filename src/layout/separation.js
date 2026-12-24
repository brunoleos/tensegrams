// Ninguém cobre ninguém, seja qual for a regra declarada (specs sobreposicao e
// precedencia; autor, 2026-12-24).
//
// Entre corpos livres basta o contato (physics/collision.js), que é uma força.
// Quando uma regra prende um dos dois — região rígida, ordem, o texto entre os
// seus nós —, ela é aplicada depois das forças e desfaz o que o contato
// separou. Aqui, por último em cada passo, os dois são afastados de fato.
//
// De que lado: o que menos fere as regras dos dois. Se um está preso e o outro
// não, anda o livre; se os dois estão presos a uma reta, andam ao longo dela; se
// nada disso serve, os dois saem do lugar, o mínimo que baste, e o aviso diz
// qual regra cedeu (conflicts.js).
//
// O afastamento vale UMA vez por passo, não a cada repassada das regras: uma
// regra impossível conserta no mesmo sub-passo o que ele acabou de separar, e
// repetir isso punha o conjunto a andar sozinho para sempre (medido: a cena
// saía milhares de unidades em 480 passos e não parava). O que as regras
// desfizeram volta a ficar como estava: a cena para, com o aviso de qual regra
// não pôde valer.
//
// Afastar dois corpos entre si não muda o meio do par: com os dois móveis, o
// que um anda o outro anda ao contrário. É o que impede o par de caminhar pela
// cena quando a regra é impossível.

import { STRIDE, X, Y, VX, VY, HALF_W, HALF_H, INV_MASS } from '../physics/world.js';
import { layersIntersect } from '../physics/collision.js';
import { LINE } from '../dsl/text-metrics.js';

const PASSES = 4;
// Peso de ferir uma regra diante de andar um pouco mais.
const RULE = 8;
// Diferença que não conta: o arredondamento não pode decidir para que lado vai um
// nó, ou a mesma cena daria outro desenho num outro lugar do plano (P7).
const TIE = LINE / 1000;

// `bound`: Map slot → [() => quanto falta para a regra valer]. `split(a, b)`: a
// divisão pelos pesos. `skip(a, b)`: pares que outra regra já separa. `reach`: o
// máximo que um corpo é levado num sub-passo, para ninguém saltar pela tela.
export function createSeparation({ slots, bound, padOf, split, skip = () => false, reach = LINE }) {
  const missing = (list, d) => { let s = 0; for (const f of list || []) s += f(d); return s; };
  const from = new Map(slots.map((s) => [s, [0, 0]])); // onde cada um começou o sub-passo
  const within = (slot, P, v) => { const p = from.get(slot)[P === X ? 0 : 1]; return Math.max(p - reach, Math.min(p + reach, v)); };
  // Pares que as regras do mesmo passo desfizeram. Insistir num par assim, passo
  // após passo, injeta energia: a regra conserta o que o afastamento fez e a cena
  // anda sozinha, sem parar (medido: milhares de unidades em 480 passos). O par
  // fica de fora enquanto o resíduo das regras dele não mudar; quando a cena se
  // mexer o bastante para a regra ter outra saída, ele volta a ser afastado.
  const pairs = [];
  slots.forEach((a, i) => slots.slice(i + 1).forEach((b) => {
    if ((bound.has(a) || bound.has(b)) && !skip(a, b)) pairs.push([a, b, padOf(a) + padOf(b)]);
  }));

  function part(world, a, b, pad) {
    const d = world.data, A = a * STRIDE, B = b * STRIDE;
    const dx = d[B + X] - d[A + X], dy = d[B + Y] - d[A + Y];
    const ox = d[A + HALF_W] + d[B + HALF_W] + pad - Math.abs(dx), oy = d[A + HALF_H] + d[B + HALF_H] + pad - Math.abs(dy);
    if (ox <= TIE || oy <= TIE) return false;
    const ma = d[A + INV_MASS] !== 0, mb = d[B + INV_MASS] !== 0;
    if (!ma && !mb) return false;
    if (layersIntersect(world.layers[a], world.layers[b])) return false;
    const shares = ma && mb ? [split(a, b), [1, 0], [0, 1]] : [[ma ? 1 : 0, mb ? 1 : 0]];
    const ra = bound.get(a), rb = bound.get(b), before = missing(ra, world) + missing(rb, world);
    // Do lado mais curto para o mais longo: quem não fere regra nenhuma no
    // primeiro já é o melhor.
    const alongY = [Y, VY, oy, dy >= 0 ? 1 : -1], alongX = [X, VX, ox, dx >= 0 ? 1 : -1];
    let best = null;
    for (const [P, V, depth, s] of oy <= ox + TIE ? [alongY, alongX] : [alongX, alongY]) {
      for (const [sa, sb] of shares) {
        if (best && best.cost <= depth + TIE) break;
        const pa = d[A + P], pb = d[B + P];
        d[A + P] = pa - s * depth * sa; d[B + P] = pb + s * depth * sb;
        const hurt = Math.max(0, missing(ra, world) + missing(rb, world) - before);
        d[A + P] = pa; d[B + P] = pb;
        const cost = depth + RULE * hurt;
        if (!best || cost < best.cost - TIE) best = { cost, P, V, s, depth, sa, sb };
      }
    }
    const { P, V, s, depth, sa, sb } = best;
    let da = -s * depth * sa, db = s * depth * sb;   // deslocamento pedido
    if (ma && mb) {
      // Com os dois móveis, o par anda simétrico: o máximo que um cabe é o que o
      // outro cede, e nunca além do alcance do sub-passo. Sem isto o par
      // empurrado contra uma regra impossível caminha pela cena arrastando a
      // âncora da regra (medido: a cena saía milhares de unidades em 480 passos
      // e não parava).
      const step = Math.min(Math.abs(da), Math.abs(db), reach);
      da = Math.sign(da) * step; db = -da;
    } else {
      if (sa) da = within(a, P, d[A + P] + da) - d[A + P];
      if (sb) db = within(b, P, d[B + P] + db) - d[B + P];
    }
    if (sa) d[A + P] += da;
    if (sb) d[B + P] += db;
    // não continua andando para dentro um do outro
    if (sa) d[A + V] = s > 0 ? Math.min(d[A + V], 0) : Math.max(d[A + V], 0);
    if (sb) d[B + V] = s > 0 ? Math.max(d[B + V], 0) : Math.min(d[B + V], 0);
    return true;
  }

  return {
    // As regras são repassadas várias vezes por passo; insistir até o fim só faz
    // diferença na última.
    apply(world, ctx) {
      const d = world.data;
      if (ctx?.first !== false) for (const [s, p] of from) { p[0] = d[s * STRIDE + X]; p[1] = d[s * STRIDE + Y]; }
      for (let pass = 0; pass < (ctx?.last === false ? 1 : PASSES); pass++) {
        let moved = false;
        for (const [a, b, pad] of pairs) {
          if (!part(world, a, b, pad)) continue;
          moved = true;
        }
        if (!moved) break;
      }
    },
  };
}
