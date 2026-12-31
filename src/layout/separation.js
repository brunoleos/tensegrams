// Ninguém cobre ninguém, seja qual for a regra declarada (specs sobreposicao e
// precedencia; autor, 2026-12-24).
//
// Entre corpos livres basta o contato (physics/collision.js), que é uma força.
// Quando uma regra prende um dos dois — região rígida, ordem, o texto entre os
// seus nós —, ela é aplicada depois das forças e desfaz o que o contato
// separou. Aqui, por último em cada passo, os dois são afastados de fato, na ordem
// da precedência:
//
//   - um corpo sobre o outro, nunca: os dois se afastam mesmo que uma regra fique
//     de fora, pelo lado que menos a fere, e o aviso diz qual (conflicts.js). Sem uma
//     região rígida no par, só depois de o contato ter a sua vez (LOST repassadas);
//   - a folga entre eles, só se nenhuma região rígida sair ferida: ela aperta, até
//     TIGHT, antes de a região ceder. Mas, se nem apertada a região vale, não há por
//     que apertar, e a folga volta. (A ordem e o texto já contam a folga.)
//
// E a regra não pode refazer a pilha a cada repassada. Quem ela pôs em cima de
// alguém fica em `wary` por um tempo, e a regra rígida só o leva aos poucos
// (region-engine.js). Sem isso, com vários nós presos ao mesmo lugar, todos voltavam
// ao mesmo ponto a cada repassada, e não havia tempo de separá-los.
//
// O par se reparte pelos pesos, e com pesos iguais anda simétrico: o meio dele não
// sai do lugar, e um par preso a uma regra impossível não caminha pela cena. Com pesos
// diferentes o meio anda, aqui e na regra rígida; as duas correções, uma contra a outra,
// levariam a cena inteira junto. Enquanto as duas brigam, o que o conjunto andou (`drift`)
// é descontado de todos: deslocar todos por igual não muda o diagrama (P7).

import { STRIDE, X, Y, VX, VY, HALF_W, HALF_H, INV_MASS } from '../physics/world.js';
import { layersIntersect } from '../physics/collision.js';
import { LINE } from '../dsl/text-metrics.js';

const PASSES = 4;
// Até que fração a folga aperta para uma regra valer.
const TIGHT = 0.25;
// Por quantas repassadas quem foi posto em cima de alguém anda aos poucos.
const WARY = 12;
// Depois de quantas repassadas uma regra que não vale nem com a folga no fim está
// perdida, e dois corpos sobrepostos não se separam sozinhos.
const LOST = 120;
// Quanto pode faltar numa regra que vale.
const HOLDS = LINE / 8;
// Peso de ferir uma regra diante de andar um pouco mais.
const RULE = 8;
// Diferença que não conta: o arredondamento não pode decidir para que lado vai um
// nó, ou a mesma cena daria outro desenho num outro lugar do plano (P7).
const TIE = LINE / 1000;

// `bound`: Map slot → [() => quanto falta para a regra valer]; `rigid`, só as regiões
// rígidas. `share(a, b)`: quanto
// cada um anda. `skip(a, b)`: pares que outra regra já separa. `reach`: o máximo que um
// corpo é levado de cada vez, para ninguém saltar pela tela. `wary`: Map slot →
// repassadas que faltam, lido pelas regras rígidas. `drift`: [x, y], somado também por elas.
// `between`: [{ a, b, squeezed(world, least) }], os pares com um texto no meio, que os afasta
// sozinho.
export function createSeparation({ slots, bound, rigid = new Map(), padOf, share, skip = () => false, reach = LINE, wary = new Map(), drift = [0, 0], between = [] }) {
  const missing = (world, rules, a, b) => {
    let s = 0;
    for (const slot of [a, b]) for (const f of rules.get(slot) || []) s += f(world);
    return s;
  };
  const alarm = (a, b) => {
    const [sa, sb] = share(a, b);   // quem não cede não é o intruso
    if (sa) wary.set(a, WARY);
    if (sb) wary.set(b, WARY);
  };
  const pressed = between.filter(({ a, b }) => rigid.has(a) || rigid.has(b));
  const pairs = [];
  slots.forEach((a, i) => slots.slice(i + 1).forEach((b) => {
    if ((bound.has(a) || bound.has(b)) && !skip(a, b)) pairs.push({ a, b, pad: padOf(a) + padOf(b), held: rigid.has(a) || rigid.has(b), tight: 0, over: 0 });
  }));

  // Quanto falta em cada eixo para o par ficar a `pad` um do outro, ou null.
  function lack(world, a, b, pad) {
    const d = world.data, A = a * STRIDE, B = b * STRIDE;
    const x = d[A + HALF_W] + d[B + HALF_W] + pad - Math.abs(d[B + X] - d[A + X]);
    if (x <= TIE) return null;
    const y = d[A + HALF_H] + d[B + HALF_H] + pad - Math.abs(d[B + Y] - d[A + Y]);
    return y <= TIE || layersIntersect(world.layers[a], world.layers[b]) ? null : { x, y };
  }

  // Afasta o par até `pad`, pelo lado que menos fere as regras dos dois. Sem `force`,
  // fica como está se isso feriria uma região rígida, ou se bastava um dos dois andar:
  // ele só para de entrar no outro, e a força do contato o leva aos poucos.
  function part(world, a, b, pad, force) {
    const need = lack(world, a, b, pad);
    if (!need) return false;
    const both = share(a, b), [sa, sb] = both;
    if (!sa && !sb) return false;
    const d = world.data, A = a * STRIDE, B = b * STRIDE;
    const before = missing(world, bound, a, b), firm = force ? 0 : missing(world, rigid, a, b);
    const alongX = [X, VX, need.x], alongY = [Y, VY, need.y];
    let best = null;
    // Do eixo mais curto para o mais longo: quem não fere regra nenhuma no primeiro já
    // é o melhor.
    for (const [P, V, depth] of need.y <= need.x + TIE ? [alongY, alongX] : [alongX, alongY]) {
      for (const way of !force && sa && sb ? [both, [1, 0], [0, 1]] : [both]) {
        if (best && best.cost <= depth + TIE) break;
        const pa = d[A + P], pb = d[B + P], s = pb >= pa ? 1 : -1;
        d[A + P] = pa - s * depth * way[0]; d[B + P] = pb + s * depth * way[1];
        const hurt = Math.max(0, missing(world, bound, a, b) - before), breaks = !force && missing(world, rigid, a, b) > firm + TIE;
        d[A + P] = pa; d[B + P] = pb;
        const cost = depth + RULE * hurt;
        if (!best || cost < best.cost - TIE) best = { cost, P, V, s, depth, way, breaks };
      }
    }
    if (best.breaks) return false;
    const { P, V, s, depth, way } = best, step = way === both ? Math.min(depth, reach / Math.max(sa, sb)) : 0;
    d[A + P] -= s * step * sa; d[B + P] += s * step * sb;
    drift[P === X ? 0 : 1] += s * step * (sb - sa);
    // não continua andando para dentro um do outro
    if (way[0]) d[A + V] = s > 0 ? Math.min(d[A + V], 0) : Math.max(d[A + V], 0);
    if (way[1]) d[B + V] = s > 0 ? Math.max(d[B + V], 0) : Math.min(d[B + V], 0);
    return step > 0;
  }

  return {
    // As regras são repassadas várias vezes por passo; insistir até o fim só faz
    // diferença na última.
    apply(world, ctx) {
      for (const [s, n] of wary) if (n > 1) wary.set(s, n - 1); else wary.delete(s);
      for (const p of pairs) if (!p.held) p.over = lack(world, p.a, p.b, 0) ? p.over + 1 : 0;
      else {
        const { a, b, pad } = p, broken = missing(world, rigid, a, b) > HOLDS;
        if (lack(world, a, b, pad * TIGHT)) { alarm(a, b); if (broken) p.tight++; }
        if (!broken || !lack(world, a, b, pad * 1.5)) p.tight = 0;
      }
      for (const { a, b, squeezed } of pressed) if (squeezed(world, TIGHT)) alarm(a, b);
      for (let pass = 0; pass < (ctx?.last === false ? 1 : PASSES); pass++) {
        let moved = false;
        for (const { a, b, pad, held, tight, over } of pairs) {
          if (part(world, a, b, pad, tight > LOST)) moved = true;
          if ((held || over > LOST) && part(world, a, b, pad * TIGHT, true)) moved = true;
        }
        if (!moved) break;
      }
      const d = world.data, [x, y] = drift;
      drift[0] = drift[1] = 0;
      if (wary.size && Math.abs(x) + Math.abs(y) > 1e-6 && slots.every((s) => d[s * STRIDE + INV_MASS] !== 0)) for (const s of slots) { d[s * STRIDE + X] -= x / slots.length; d[s * STRIDE + Y] -= y / slots.length; }
    },
  };
}
