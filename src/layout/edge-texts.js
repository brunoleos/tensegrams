// O texto da aresta é um corpo do motor (spec arestas; autor, 2026-12-24): ocupa
// espaço como um nó, afasta quem o cobriria e fica entre os dois nós que a
// aresta liga. Não é um nó da descrição: não tem id, não recebe ligação nem
// entra em região, e o atrator central não o puxa.
//
// Aqui moram as regras que o prendem:
//   - entre dois nós: o texto guarda lugar no vão entre eles, na vertical ou na
//     horizontal; sem vão que baste, os dois se afastam até ele caber. No desenho,
//     ele desliza na linha, e só volta para cá se não couber nela (routing/texts.js);
//   - no laço: fica no canto do nó por onde o laço passa, do lado de fora;
//   - entre um nó e o próprio container: fica ao lado do nó, e a caixa cresce.

import { STRIDE, X, Y, VX, VY, FX, FY, HALF_W, HALF_H, INV_MASS } from '../physics/world.js';
import { LINE, edgeTextSize } from '../dsl/text-metrics.js';
import { DEFAULT_THICKNESS } from '../dsl/attr-set.js';
import { DEFAULT_CONFIG } from '../dsl/config.js';
import { ARROW_PER_THICKNESS, endParams } from '../dsl/endpoint-params.js';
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

// O texto da aresta `e` como corpo, entre `a` e `b`. `arrow` é a maior seta dela: o vão
// de cada lado do texto a deixa à vista.
export function textOf(e, a, b, nodes, endpoints = DEFAULT_CONFIG.endpoints) {
  const drawn = [['start', e.source], ['end', e.target]].some(([which, id]) => endParams(endpoints, nodes.get(id)?.endpoints, e.ends?.[which], which).style !== 'none');
  return { id: e.id, a, b, label: e.label, ...edgeTextSize(e.label), arrow: drawn ? ARROW_PER_THICKNESS * (e.thickness ?? DEFAULT_THICKNESS) : 0 };
}
// Os textos de um diagrama de um nível só.
export function textsOf(ir, endpoints) {
  const nodes = new Map(ir.nodes.map((n) => [n.id, n]));
  return ir.edges.filter((e) => e.label && nodes.has(e.source) && nodes.has(e.target)).map((e) => textOf(e, e.source, e.target, nodes, endpoints));
}

// Texto entre os nós `a` e `b`. `gap` é a distância mínima entre o texto e cada
// um; `axis` ('x' | 'y') quando a ordem declarada já decide de que lado cada um
// fica; `share(a, b, axis, dir, lack)` reparte o afastamento.
export function createTextBetween({ a, b, t, gap, axis = null, share, push = true }) {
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
  return {
    get axis() { return current; },
    // Nem com `least` da folga o texto cabe entre os dois?
    squeezed(world, least) { const d = world.data; return lack(d, current ?? pick(d)) > 2 * gap * (1 - least) + 1e-6; },
    // Quanto falta de vão, mais quanto o texto está fora dele.
    residual(world) {
      // Chamado muitas vezes por passo: sem alocar. É a soma do que falta de cada
      // lado do texto.
      const d = world.data, P = current ?? pick(d), h = H(P), s = d[B + P] >= d[A + P] ? 1 : -1, t = d[T + h] + gap;
      return Math.max(0, d[A + h] + t - s * (d[T + P] - d[A + P])) + Math.max(0, d[B + h] + t - s * (d[B + P] - d[T + P]));
    },
    // Força suave para o meio do vão. No outro eixo não há limite: com o vão cheio
    // de textos, eles se põem lado a lado.
    pull(world, alpha) {
      const d = world.data, P = pick(d), Q = P === X ? Y : X;
      const [lo, hi] = span(d, P);
      d[T + (P === X ? FX : FY)] += alpha * hold((lo + hi) / 2 - d[T + P]);
      d[T + (Q === X ? FX : FY)] += alpha * hold((d[A + Q] + d[B + Q]) / 2 - d[T + Q]);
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

// Texto preso a um lugar em volta de um nó só: no laço, o canto por onde ele passa; na
// aresta entre um nó e o próprio container, um dos lados, no caminho até a parede.
// `taken` são os textos em cada lugar (Map lugar → [t]), do de dentro para o de fora;
// `busy(x, y, hw, hh)` diz se há alguém ali; `at(d, lugar, i)`, onde fica o i-ésimo.
const SIDES = [{ sx: 1, sy: 0 }, { sx: -1, sy: 0 }, { sx: 0, sy: 1 }, { sx: 0, sy: -1 }];
export function createTextOnLoop({ pad, ...o }) {
  const A = o.a * STRIDE;
  return holdText({ ...o, places: LOOP_CORNERS, at: (d, c, ring) => {
    const reach = loopReach(2 * d[A + HALF_W], 2 * d[A + HALF_H], pad, 1, ring);
    return [d[A + X] + c.sx * (d[A + HALF_W] + reach), d[A + Y] + c.sy * (d[A + HALF_H] + reach)];
  } });
}
export function createTextBeside({ gap, ...o }) {
  const A = o.a * STRIDE, T = o.t * STRIDE;
  return holdText({ ...o, places: SIDES, at: (d, c, i) => {
    const far = (H) => d[A + H] + gap + (1 + 2 * i) * d[T + H] + i * gap;
    return [d[A + X] + c.sx * far(HALF_W), d[A + Y] + c.sy * far(HALF_H)];
  } });
}
function holdText({ a, t, taken, busy, places, at }) {
  const A = a * STRIDE, T = t * STRIDE;
  let place = null;
  const inPlace = (c) => taken.get(c) || taken.set(c, []).get(c);
  const spot = (d, c) => { const here = inPlace(c), i = here.indexOf(t); return at(d, c, i < 0 ? here.length : i); };
  const free = (d, c) => !busy(...spot(d, c), d[T + HALF_W], d[T + HALF_H]);
  const choose = (d) => {
    if (place && free(d, place)) return;
    // o lugar com menos textos; entre iguais, o que está livre
    const others = (c) => inPlace(c).filter((s) => s !== t).length, few = Math.min(...places.map(others));
    const open = places.filter((c) => others(c) === few);
    const next = open.find((c) => free(d, c)) || place || open[0];
    if (next === place) return;
    if (place) taken.set(place, inPlace(place).filter((s) => s !== t));
    place = next; inPlace(place).push(t);
  };
  return {
    axis: null,
    pull() {},
    residual(world) {
      const d = world.data;
      if (!place) return 0;
      const [x, y] = spot(d, place);
      return Math.hypot(x - d[T + X], y - d[T + Y]);
    },
    apply(world) {
      const d = world.data;
      choose(d);
      const [x, y] = spot(d, place), cx = x - d[T + X], cy = y - d[T + Y];
      // o par anda junto: quem é empurrado leva o outro
      const back = d[A + INV_MASS] === 0 ? 0 : 0.5;
      d[T + X] += cx * (1 - back); d[T + Y] += cy * (1 - back);
      d[A + X] -= cx * back; d[A + Y] -= cy * back;
      for (const V of [VX, VY]) { const v = back ? (d[T + V] + d[A + V]) / 2 : d[A + V]; d[T + V] = v; if (back) d[A + V] = v; }
    },
  };
}
