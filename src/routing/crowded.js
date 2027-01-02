// Onde o corpo de uma ponta não cabe (spec pontas-de-aresta): sobre um nó, um título, a
// parede de um container, o corpo de uma ponta de outro nó ou um texto que já tem o seu. Diz
// quem tem de se afastar e que vão resolve. Entre pontas do mesmo nó quem decide é a fila
// (`spacing`).
//
// Quem se afasta são dois corpos do mesmo nível do motor: os nós, ou os containers deles; ou
// um nó e a parede de um container em que ele está.
//
// A camada de sobreposição libera: dois nós que podem ficar um sobre o outro não se afastam
// por uma ponta, nem um nó sobre o qual a aresta pode passar.
//
// bodies: [{ E, d, at, box }] (end-body.js); loops: as arestas de um nó para ele mesmo, com a linha;
// rects, titles e labels: Map<id, retângulo>;
// homeOf(id): os containers em que o texto da aresta está; loopOf(id): o nó dela, se é laço;
// least: o que pode faltar sem ser defeito (`rules.tolerance`).
// → [{ edge, end, a, b, gap, side }]: a ponta (`start` ou `end` da aresta) e o vão entre `a` e
//   `b`, na escala em que eles vivem; com `side` (left, right, top, bottom), entre `a` e esse
//   lado do container `b`. `b` pode ser o texto de uma aresta. Com `axis` (x ou y), é um corredor:
//   o vão vale naquele eixo, enquanto os dois estão de frente um para o outro.

import { boxOf, cornersOf, nearby, overlaps, spanOf } from './end-body.js';
import { crosses } from './search.js';
import { grow } from './polyline.js';
import { shareOverlap } from '../layout/collision.js';
import { NEAR } from '../rounding.js';

const RIGHT = { x: 1, y: 0 }, DOWN = { x: 0, y: 1 }, LEFT = { x: -1, y: 0 }, UP = { x: 0, y: -1 };
const SIDES = { left: LEFT, right: RIGHT, top: UP, bottom: DOWN };
const sideOf = (u) => Object.keys(SIDES).reduce((m, s) => (SIDES[s].x * u.x + SIDES[s].y * u.y > SIDES[m].x * u.x + SIDES[m].y * u.y ? s : m));

// Até onde `r` vai na direção `u` (para trás, com o sinal trocado).
const edge = (r, u) => spanOf(cornersOf(r), u)[1];

export function crowded({ bodies, loops, narrow = [], full = [], pairOf, rects, titles, labels, homeOf, loopOf, ancestors, overlapOf, kOf, least }) {
  const out = [], used = new Map();
  const inside = (id, box) => !!ancestors.get(id)?.has(box);
  // O nó, ou o maior dos containers dele que não está em `above`.
  const unitOf = (id, above) => [...ancestors.get(id)].filter((x) => !above.has(x)).sort((p, q) => ancestors.get(p).size - ancestors.get(q).size)[0] ?? id;
  const unit = (id, other) => unitOf(id, new Set([other, ...ancestors.get(other)]));
  // Num container de `size` declarado, o conteúdo encolhe para caber. Uma aresta que vem de
  // fora não encolhe com ele: afastar os de dentro por ela só os encolheria mais.
  const ask = (E, a, to, gap) => E.k <= kOf(a) + NEAR && out.push({ edge: E.e.id, end: E.which, a, ...to, gap: gap / kOf(a) });

  // Entre o nó `ua` e o corpo `C` falta `lack(u)`, no eixo `u` em que os dois já têm mais vão.
  const apart = (E, ua, to, C, lack) => {
    const A = rects.get(ua);
    const [u, gap] = [RIGHT, LEFT, DOWN, UP].map((v) => [v, -edge(C, { x: -v.x, y: -v.y }) - edge(A, v)]).reduce((m, x) => (x[1] > m[1] ? x : m));
    ask(E, ua, to, gap + lack(u));
  };
  // `P` está sobre `Q`: falta o que um entra no outro.
  const over = (P, Q) => (u) => spanOf(P, u)[1] - spanOf(Q, u)[0];
  const nodes = (E, a, c, lack) => {
    const ua = unit(a, c), b = unit(c, a);
    if (!shareOverlap(overlapOf(ua), overlapOf(b)) && !shareOverlap(E.e.overlap, overlapOf(b))) apart(E, ua, { b }, rects.get(b), lack);
  };
  // `P`, do nó `a`, passa do limite `to` do lado `side` do container `c`, onde ele está.
  const within = (E, a, P, c, side, to) => {
    const u = SIDES[side], ua = unit(a, c), past = spanOf(P, u)[1] - to;
    if (past > least * E.k) ask(E, ua, { b: c, side }, edge(rects.get(c), u) - edge(rects.get(ua), u) + past);
  };

  // Os dois corpos do mesmo nível que fazem um corredor, `lo` de um lado e `hi` do outro: nós,
  // containers ou textos; ou um nó e a parede (`side`) de um container em que ele está.
  const known = new Map();
  const sidesOf = (c, lo, hi) => {
    const p = lo.text ?? lo.node ?? lo.wall, q = hi.text ?? hi.node ?? hi.wall, key = [p, q, c].join('\u0000');
    if (!known.has(key)) known.set(key, find(c, lo, hi, p, q));
    return known.get(key);
  };
  const find = (c, lo, hi, p, q) => {
    if (!p || !q || p === q) return null;
    if (!lo.text && !hi.text && (inside(p, q) || inside(q, p))) {
      const [n, b, side] = inside(p, q) ? [p, q, c === 'x' ? 'right' : 'bottom'] : [q, p, c === 'x' ? 'left' : 'top'], u = SIDES[side], a = unit(n, b);
      return { a, b, side, k: kOf(a), gap: edge(rects.get(b), u) - edge(rects.get(a), u) };
    }
    const level = lo.text ? homeOf(p) : hi.text ? homeOf(q) : null, there = (n) => !level.has(n) && [...level].every((x) => inside(n, x));
    const body = (o, n, other) => (o.text ? labels.has(n) && homeOf(n).size === level.size && n : !level ? unit(n, other) : there(n) && unitOf(n, level));
    const a = body(lo, p, q), b = body(hi, q, p), A = rects.get(a) ?? labels.get(a), B = rects.get(b) ?? labels.get(b);
    if (!A || !B || a === b || (!level && shareOverlap(overlapOf(a), overlapOf(b)))) return null;
    const [size, t, long] = c === 'x' ? ['width', 'y', 'height'] : ['height', 'x', 'width'], gap = B[c] - A[c] - A[size], k = lo.text ? pairOf(a).k : kOf(a);
    if (gap < -least * k) return null;
    // do nó da própria aresta, o texto guarda distância no eixo em que já está; o do laço, sempre a mesma
    const own = [[lo, a, b], [hi, b, a]].find(([o, text, node]) => o.text && [pairOf(text).A.id, pairOf(text).B.id].some((n) => n === node || inside(n, node)));
    if (own) return pairOf(own[1]).loop ? null : { a: own[2], b: own[1], k, gap };
    return { a, b, axis: c, k, gap, apart: Math.max(A[t] - B[t] - B[long], B[t] - A[t] - A[long], 0) };
  };

  bodies.forEach(({ E, d, at, box, turn }, i) => {
    const a = E.id, spare = least * E.k, wide = boxOf(turn);
    for (const [c, r] of rects) {
      if (c === a || inside(c, a) !== E.inward) continue;
      if (inside(a, c)) {
        for (const side of Object.keys(SIDES)) within(E, a, at, c, side, edge(r, SIDES[side]));
        const t = titles.get(c);
        if (t && nearby(box, t) && overlaps(at, cornersOf(t), spare)) within(E, a, at, c, 'top', -(t.y + t.height));
      } else if (nearby(wide, r) && overlaps(turn, cornersOf(r), spare)) {
        if (!E.inward) nodes(E, a, c, over(turn, cornersOf(r)));
        else within(E, c, cornersOf(r), a, sideOf({ x: -d.x, y: -d.y }), -spanOf(at, d)[1]);
      }
    }
    for (const [text, r] of labels) {
      // o do laço anda com o nó dele, a uma distância que já conta as pontas
      if (!nearby(box, r) || E.inward || loopOf(text) === a) continue;
      const above = homeOf(text), Q = cornersOf(r);
      if (!above.has(a) && [...above].every((x) => inside(a, x)) && overlaps(at, Q, spare)) apart(E, unitOf(a, above), { b: text }, r, over(at, Q));
    }
    for (let j = i + 1; j < bodies.length; j++) {
      const { E: F, d: f, at: on, box: other } = bodies[j], c = F.id;
      if (a === c || !nearby(box, other) || !overlaps(at, on, spare)) continue;
      if (inside(c, a)) { if (E.inward && !F.inward) within(E, c, on, a, sideOf({ x: -d.x, y: -d.y }), -spanOf(at, d)[1]); }
      else if (inside(a, c)) { if (F.inward && !E.inward) within(F, a, at, c, sideOf({ x: -f.x, y: -f.y }), -spanOf(on, f)[1]); }
      else if (!E.inward && !F.inward) nodes(E, a, c, over(at, on));
    }
  });
  // O lado de um nó em que as pontas não cabem: ele cresce nessa direção. Numa forma que não é
  // retângulo, cresce por igual, e o lado com ele.
  for (const { E, side, long } of full) {
    const r = E.geo.rect, rect = E.geo.form.shape === 'rect', k = kOf(E.id), f = long / (E.geo.per.ellipse ? E.geo.per.length : side.L);
    for (const [size, along] of [['width', side.tx], ['height', side.ty]]) if (!rect || Math.abs(along) > NEAR) out.push({ edge: E.e.id, end: E.which, a: E.id, size, gap: (r[size] * f) / k });
  }
  // Os trechos que não cabem lado a lado: quem aperta o corredor se afasta.
  for (const { edge: id, c, pairs, reach } of narrow) {
    const E = pairOf(id).A;
    for (const { lo, hi, lack } of pairs) {
      const found = sidesOf(c, lo, hi);
      // entre dois desencontrados por mais que isso, a linha pode dobrar
      if (!found || E.k > found.k + NEAR || found.apart > reach) continue;
      const { k, apart: _, ...ask } = { ...found, edge: id, gap: (found.gap + lack) / found.k, ...(found.axis && { within: reach / found.k + least }) };
      if (lack > least * E.k) out.push(ask);
      if (ask.axis) { const key = [ask.a, ask.b, ask.axis].join('\u0000'); if (!(used.get(key)?.gap >= ask.gap)) used.set(key, ask); }
    }
  }
  // O laço que se encolheria para dentro do corpo das suas pontas (loops.js).
  for (const { A, loop, points } of loops) {
    for (const { node, lack } of loop.tight || []) nodes(A, A.id, node, () => lack);
    // Ele não tem outro caminho: quem tem uma ponta debaixo da linha dele também se afasta.
    for (const { E: F, at, box } of bodies) if (F.id !== A.id && !F.inward && !inside(F.id, A.id) && !inside(A.id, F.id) && crosses(points, grow(box, -least * A.k))) nodes(A, A.id, F.id, over(points, at));
  }
  out.used = [...used.values()];
  return out;
}
