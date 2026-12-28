// O texto da aresta é um corpo do motor (spec arestas; autor, 2026-12-24): ocupa
// espaço como um nó, afasta quem o cobriria e fica entre os dois nós que a
// aresta liga. Não é um nó da descrição: não tem id, não recebe ligação nem
// entra em região, e o atrator central não o puxa.
//
// Aqui moram as duas regras que o prendem:
//   - entre dois nós: o texto fica no vão entre eles, na vertical ou na
//     horizontal; sem vão que baste, os dois se afastam até ele caber;
//   - no laço: fica no canto do nó por onde o laço passa, do lado de fora.

import { STRIDE, X, Y, VX, VY, FX, FY, HALF_W, HALF_H, INV_MASS } from '../physics/world.js';
import { LINE, edgeTextSize } from '../dsl/text-metrics.js';
import { LOOP_CORNERS, loopReach } from '../routing/loops.js';

// Quanto o texto puxa para o meio do vão: força linear, limitada além de duas
// linhas, e que esfria com o motor como as outras forças. Constante, ela
// empurrava os vizinhos para sempre à medida que as outras esfriavam, e a cena
// não parava.
const HOLD = 0.1, HOLD_REACH = 2 * LINE;
const hold = (d) => HOLD * Math.max(-HOLD_REACH, Math.min(HOLD_REACH, d));
// Só troca de eixo (vertical ou horizontal) quando o outro poupa mais que isto:
// sem a diferença, um par na diagonal ficaria trocando a cada passo.
const SWITCH = LINE;

// Os textos de um diagrama de um nível só: [{ id, a, b, label, width, height }].
export function textsOf(ir) {
  const has = new Set(ir.nodes.map((n) => n.id));
  return ir.edges.filter((e) => e.label && has.has(e.source) && has.has(e.target))
    .map((e) => ({ id: e.id, a: e.source, b: e.target, label: e.label, ...edgeTextSize(e.label) }));
}

// Texto entre os nós `a` e `b`. `gap` é a distância mínima entre o texto e cada
// um; `axis` ('x' | 'y') quando a ordem declarada já decide de que lado cada um
// fica; `share(a, b, axis, dir, lack)` reparte o afastamento. `near(slot)`: os
// nós a que cada um se liga.
export function createTextBetween({ a, b, t, gap, axis = null, share, push = true, near = () => [] }) {
  let current = axis === 'x' ? X : axis === 'y' ? Y : null;
  const H = (P) => (P === X ? HALF_W : HALF_H);
  const A = a * STRIDE, B = b * STRIDE, T = t * STRIDE;
  const need = (d, P) => d[A + H(P)] + d[B + H(P)] + 2 * (d[T + H(P)] + gap);
  const lack = (d, P) => Math.max(0, need(d, P) - Math.abs(d[B + P] - d[A + P]));
  const pick = (d) => {
    if (axis) return current;
    const other = lack(d, Y) <= lack(d, X) ? Y : X;
    if (current === null || lack(d, other) + SWITCH < lack(d, current)) current = other;
    return current;
  };
  // O vão, no eixo: de onde a onde o centro do texto pode ir (em ordem).
  const span = (d, P) => {
    const s = d[B + P] >= d[A + P] ? 1 : -1;
    const lo = d[A + P] + s * (d[A + H(P)] + d[T + H(P)] + gap), hi = d[B + P] - s * (d[B + H(P)] + d[T + H(P)] + gap);
    return s * (hi - lo) >= 0 ? [Math.min(lo, hi), Math.max(lo, hi)] : [(lo + hi) / 2, (lo + hi) / 2];
  };
  // Quantas arestas saem do nó para o lado `s` do eixo.
  const fan = (d, slot, P, s) => { let k = 0; for (const n of near(slot)) if ((d[n * STRIDE + P] - d[slot * STRIDE + P]) * s > 0) k++; return k; };
  // Para que nó o texto pende no outro eixo: 0 = alinhado com `a`, 1 = com `b`.
  const lean = (d, P) => {
    const s = d[B + P] >= d[A + P] ? 1 : -1, m = fan(d, a, P, s), n = fan(d, b, P, -s);
    return m > n ? 1 : m < n ? 0 : 0.5;
  };
  return {
    get axis() { return current; },
    // Quanto falta de vão, mais quanto o texto está fora dele.
    residual(world) {
      // Chamado muitas vezes por passo: sem alocar. É a soma do que falta de cada
      // lado do texto.
      const d = world.data, P = current ?? pick(d), h = H(P), s = d[B + P] >= d[A + P] ? 1 : -1, t = d[T + h] + gap;
      return Math.max(0, d[A + h] + t - s * (d[T + P] - d[A + P])) + Math.max(0, d[B + h] + t - s * (d[B + P] - d[T + P]));
    },
    // Força suave para o meio do vão e, no outro eixo, para o nó que
    // tem menos arestas daquele lado: as saídas de uma decisão se abrem, cada texto
    // junto do seu destino. Nesse outro eixo não há limite: com o vão cheio de textos, eles
    // se põem lado a lado, e a rota vai até eles.
    pull(world, alpha) {
      const d = world.data, P = pick(d), Q = P === X ? Y : X, to = lean(d, P);
      const [lo, hi] = span(d, P);
      d[T + (P === X ? FX : FY)] += alpha * hold((lo + hi) / 2 - d[T + P]);
      d[T + (Q === X ? FX : FY)] += alpha * hold(d[A + Q] * (1 - to) + d[B + Q] * to - d[T + Q]);
    },
    apply(world) {
      const d = world.data, P = pick(d), V = P === X ? VX : VY;
      const D = lack(d, P);
      if (D > 1e-9 && push) {
        const s = d[B + P] >= d[A + P] ? 1 : -1;
        const [sa, sb] = share(a, b, P, s, D);
        d[A + P] -= s * D * sa; d[B + P] += s * D * sb;
        if (sa) d[A + V] = s > 0 ? Math.min(d[A + V], 0) : Math.max(d[A + V], 0);
        if (sb) d[B + V] = s > 0 ? Math.max(d[B + V], 0) : Math.min(d[B + V], 0);
      }
      const [lo, hi] = span(d, P);
      if (d[T + P] < lo) { d[T + P] = lo; d[T + V] = Math.max(d[T + V], 0); }
      if (d[T + P] > hi) { d[T + P] = hi; d[T + V] = Math.min(d[T + V], 0); }
    },
  };
}

// Texto de um laço: preso ao canto do nó `a` por onde o laço passa. `taken` são
// os cantos dos outros laços com texto do mesmo nó; `busy(x, y, hw, hh)` diz se
// há alguém ali.
export function createTextOnLoop({ a, t, taken, busy }) {
  const A = a * STRIDE, T = t * STRIDE;
  let corner = null;
  const at = (d, c) => {
    const reach = loopReach(2 * d[A + HALF_W], 2 * d[A + HALF_H]);
    return [d[A + X] + c.sx * (d[A + HALF_W] + reach), d[A + Y] + c.sy * (d[A + HALF_H] + reach)];
  };
  const free = (d, c) => !busy(...at(d, c), d[T + HALF_W], d[T + HALF_H]);
  const choose = (d) => {
    if (corner && free(d, corner)) return;
    const open = LOOP_CORNERS.filter((c) => c === corner || !taken.has(c));
    const next = open.find((c) => free(d, c)) || corner || open[0] || LOOP_CORNERS[0];
    if (corner) taken.delete(corner);
    corner = next; taken.add(corner);
  };
  return {
    axis: null,
    pull() {},
    residual(world) {
      const d = world.data;
      if (!corner) return 0;
      const [x, y] = at(d, corner);
      return Math.hypot(x - d[T + X], y - d[T + Y]);
    },
    apply(world) {
      const d = world.data;
      choose(d);
      const [x, y] = at(d, corner), cx = x - d[T + X], cy = y - d[T + Y];
      // o par anda junto: quem é empurrado leva o outro
      const back = d[A + INV_MASS] === 0 ? 0 : 0.5;
      d[T + X] += cx * (1 - back); d[T + Y] += cy * (1 - back);
      d[A + X] -= cx * back; d[A + Y] -= cy * back;
      for (const V of [VX, VY]) { const v = back ? (d[T + V] + d[A + V]) / 2 : d[A + V]; d[T + V] = v; if (back) d[A + V] = v; }
    },
  };
}
