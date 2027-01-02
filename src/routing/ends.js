// As pontas das arestas (spec pontas-de-aresta): onde cada uma toca o nó, em que
// direção e com que toco. É a interação entre a aresta e o nó, decidida antes da
// rota e sem depender do modo dela; depois daqui, nada move uma ponta.
//
//   1. cada ponta tem os seus contatos possíveis (`snap`, shapes/snap-points.js);
//   2. escolhe-se o par que dá a rota mais curta; num vértice só cabe uma ponta, num
//      lado, as que ficam nele lado a lado, e quem sobra procura outro contato livre;
//   3. num lado, as pontas do mesmo ponto formam fila centrada nele, na ordem dos
//      seus destinos, para as arestas não se cruzarem.

import { perimeter } from '../shapes/perimeter.js';
import { snapPoints } from '../shapes/snap-points.js';
import { formOf } from '../shapes/outline.js';
import { endLengths, endParams } from '../dsl/endpoint-params.js';
import { EPS, NEAR, THIN } from '../rounding.js';
import { connect, leastOf, legsOf, stubOf } from './connect.js';
import { bodyAt, cornersOf, overlaps } from './end-body.js';
import { centerOf, cross, dot, sub } from './polyline.js';
import { landOn } from './titles.js';

// Do bloco `cost` da config: um contato sob um nó vizinho (`covered`), e passar
// do que cabe num contato (`shared`), só quando não há outro: custam mais que qualquer rota. E `keep` é
// quanto uma troca de contato tem de poupar para valer com o diagrama em movimento; menos
// que isso, a ponta ficaria pulando de um lado para o outro.
// O toco nunca é menor que o corpo da ponta (end-body.js), nem com `stub: 0`. Sem corpo
// (`neck: 0` e sem desenho), sobra o que não se vê (`view.seen`): é ele que dá o ângulo.

// Distância entre duas caixas, no eixo em que estão mais longe, e para que lado `b` fica de `a`.
const SIDES = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
const gapsOf = (a, b) => [b.x - a.x - a.width, a.x - b.x - b.width, b.y - a.y - a.height, a.y - b.y - b.height];
const apart = (a, b) => Math.max(...gapsOf(a, b));
const towards = (a, b) => { const g = gapsOf(a, b); return SIDES[g.indexOf(Math.max(...g))]; };

// → [{ e, k, A, B, label }], um por aresta entre dois nós (o laço é de loops.js,
// com as mesmas pontas). `k` é a escala em que a aresta vive. Cada ponta leva a config,
// os comprimentos dela já calculados: `stub`, `least` (até onde ele encolhe), `spacing` e
// `body`, o tamanho do corpo.
export function endsOf(ir, rects, { config, labels, titles, scaleOf, kOf, ancestors }) {
  const nodes = new Map(ir.nodes.map((n) => [n.id, n])), geos = new Map();
  const geoOf = (id) => {
    if (!geos.has(id)) {
      const n = nodes.get(id), rect = rects.get(id), form = formOf(n, config), k = kOf(id);
      // `grown`: quanto do tamanho dele é o que já cresceu pelas pontas, em cada direção
      const grown = n.fromContent ? { x: 1, y: 1 } : { x: Math.min(1, (n.width * k) / rect.width) || 1, y: Math.min(1, (n.height * k) / rect.height) || 1 };
      geos.set(id, { id, rect, grown, title: titles?.get(id), form, per: perimeter(form, rect, config.node.round * kOf(id)), snaps: new Map() });
    }
    return geos.get(id);
  };
  const within = (id, box) => ancestors.get(id)?.has(box);
  const out = [];
  for (const e of ir.edges) {
    if (!rects.has(e.source) || !rects.has(e.target)) continue;
    const k = scaleOf(e);
    const [A, B] = ['start', 'end'].map((which) => {
      const id = which === 'start' ? e.source : e.target, other = which === 'start' ? e.target : e.source, geo = geoOf(id);
      const p = endParams(config.endpoints, nodes.get(id)?.endpoints, e.ends?.[which], which);
      const long = endLengths(p, e, config, k), least = Math.max(long.body.long, config.view.seen * k);
      const E = { e, k, config, which, id, other, geo, ...long, angle: (p.angle * Math.PI) / 180, least, stub: Math.max(long.stub, least), style: p.style, inward: within(other, id) };
      E.points = pointsOf(E, p.snap);
      return E;
    });
    A.twin = B; B.twin = A;
    const label = labels.get(e.id) || null;
    if (A.id !== B.id) fitStubs(A, B, label);
    out.push({ e, k, A, B, label });
  }
  return out;
}

// Quem chega por dentro do container vê a borda do avesso, e o título antes dela.
const facing = (E, p) => (E.inward ? { ...landOn(E.geo.title, p), nx: -p.nx, ny: -p.ny } : p);

function pointsOf(E, snap) {
  const { geo } = E, key = JSON.stringify(snap);
  if (!(geo.per.length > EPS)) return [facing(E, { s: 0, ...centerOf(geo.rect), nx: 0, ny: -1, vertex: false, side: -1 })];
  if (!geo.snaps.has(key)) geo.snaps.set(key, snapPoints(geo.per, geo.form, geo.rect, snap));
  const pts = geo.snaps.get(key);
  return pts && pts.map((p) => facing(E, p));
}

// Se os dois tocos não cabem entre os nós (ou entre cada nó e o texto), encolhem juntos,
// até o corpo de cada ponta. Diante do texto, não menos que ele: a linha segue sob o texto.
// Vale para o toco que sai de frente para o outro nó (`near`: { d, stub }); os outros têm lugar.
function fitStubs(A, B, label) {
  const facing = (E, box, stub) => { E.near = { d: E.inward || (!label && E.twin.inward) ? null : towards(E.geo.rect, box), stub }; };
  const room = (E, box) => {
    const r = E.geo.rect;
    return E.inward ? Math.min(box.x - r.x, box.y - r.y - (E.geo.title?.height || 0), r.x + r.width - box.x - box.width, r.y + r.height - box.y - box.height) : apart(r, box);
  };
  // (uma fração que não se vê a menos ainda é caber)
  if (label) for (const E of [A, B]) { const free = room(E, label); facing(E, label, Math.min(E.stub, free > E.least - E.config.view.seen * E.k ? Math.max(free, E.config.view.seen * E.k) : E.least)); }
  else {
    const all = Math.max(0, A.inward ? room(A, B.geo.rect) : room(B, A.geo.rect)), a = A.least, b = B.least, more = A.stub - a + B.stub - b;
    if (all >= A.stub + B.stub) return;
    // o que sobra dos corpos se reparte pelo que cada toco ainda quer; sem lugar nem para
    // eles, encolhem por igual, até os nós se afastarem
    const la = all > a + b && more > EPS ? a + ((all - a - b) * (A.stub - a)) / more : (all * a) / (a + b || 1);
    facing(A, B.geo.rect, la); facing(B, A.geo.rect, all - la);
  }
}

// `snap: any`: o lugar do contorno mais perto de `target`. Num canto arredondado,
// a ponta fica no trecho reto.
function anyPoint(E, target) {
  const { per } = E.geo;
  let s = per.nearest(target);
  if (per.round) {
    const g = per.segments[per.sideAt(s)];
    s = g.s0 + Math.min(Math.max(s - g.s0, Math.min(per.round, g.L / 2)), g.L - Math.min(per.round, g.L / 2));
  }
  const c = per.corners.find((q) => Math.abs(q.s - s) < NEAR);
  return facing(E, c ? { s, x: c.x, y: c.y, nx: c.nx, ny: c.ny, vertex: false, side: -1 } : { s, ...per.at(s), vertex: false, side: per.ellipse ? 0 : per.sideAt(s) });
}
function settleAny({ A, B, label }) {
  if (A.points && B.points) return;
  const via = label && centerOf(label);
  const nearest = (E, p) => E.points.reduce((m, q) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(m.x - p.x, m.y - p.y) ? q : m));
  // Da borda de um à do outro, ida e volta: acha a menor distância entre os dois.
  let a = A.points ? nearest(A, via || centerOf(B.geo.rect)) : anyPoint(A, via || centerOf(B.geo.rect));
  const b = B.points ? nearest(B, via || a) : anyPoint(B, via || a);
  if (!A.points) a = anyPoint(A, via || b);
  A.points ||= [a]; B.points ||= [b];
}

// Com que traçado se mede a rota, para escolher os contatos. É um só, qualquer que
// seja o modo da aresta: o modo não muda onde ela toca o nó.
export const MEASURE = 'manhattan';

// Escolhe os contatos de todas as arestas (menos laços). `othersOf(pair)` dá quem
// a aresta contorna; `memory` guarda a escolha anterior, para ela não oscilar.
// Deixa em cada ponta `E.pt`, e no par a rota medida (`pair.route`).
export function choose(pairs, rects, { othersOf, memory, ancestors }) {
  for (const pair of pairs) {
    settleAny(pair);
    markCovered(pair.A, rects, ancestors); markCovered(pair.B, rects, ancestors);
    pair.costs = costsOf(pair, MEASURE, othersOf ? othersOf(pair) : [], memory?.get(pair.e.id));
    const { i, j, route } = pair.costs.best();
    pair.A.i = i; pair.B.i = j; pair.route = route;
  }
  share(pairs);
  for (const pair of pairs) {
    const { e, A, B, costs } = pair;
    A.pt = A.points[A.i]; B.pt = B.points[B.i];
    if (pair.route.a.index !== A.i || pair.route.b.index !== B.i) pair.route = costs.best([A.i], [B.i]).route;
    A.stub = stubOf(A, { x: A.pt.nx, y: A.pt.ny }); B.stub = stubOf(B, { x: B.pt.nx, y: B.pt.ny });
    A.toward = costs.toward(0); B.toward = costs.toward(1);
    memory?.set(e.id, [A.pt.s / (A.geo.per.length || 1), B.pt.s / (B.geo.per.length || 1)]);
  }
}

// Custo dos pares de contatos de uma aresta. `best(I, J)`: o melhor par entre os
// contatos `I` de A e `J` de B (todos, se faltam), pela rota de verdade, por fora
// de quem está no caminho: → { c, i, j, route }.
function costsOf(pair, mode, others, was) {
  const { A, B, label } = pair, via = label && centerOf(label);
  const legs = (E, toward, before) => {
    const kept = before === undefined ? -1 : E.points.findIndex((p) => Math.abs(p.s - before * E.geo.per.length) < THIN * E.geo.per.length);
    return E.points.map((p, index) => legsOf(E, p, mode, via || toward, others).map((leg) => ({ ...leg, index, cost: leg.cost + (p.cost || 0) + (kept >= 0 && index !== kept ? E.config.cost.keep * E.k : 0) })));
  };
  const La = legs(A, centerOf(B.geo.rect), was?.[0]), Lb = legs(B, centerOf(A.geo.rect), was?.[1]);
  const all = [La.flat(), Lb.flat()], memo = new Map();
  function best(I, J) {
    const key = `${I || ''}|${J || ''}`;
    if (!memo.has(key)) {
      const route = connect({ mode, A, B, label, others }, I ? I.flatMap((i) => La[i]) : all[0], J ? J.flatMap((j) => Lb[j]) : all[1]);
      memo.set(key, { c: route.cost, i: route.a.index, j: route.b.index, route });
    }
    return memo.get(key);
  }
  // Para onde a aresta vai ao sair de cada ponta: o primeiro vértice depois do
  // toco, quando ela contorna alguém; senão, o texto ou a outra ponta.
  const toward = (end) => {
    const O = end ? A : B, r = pair.route;
    if (r.around && r.points.length > 2 + 1) return end ? r.points.at(-1 - 2) : r.points[2];
    return via || O.points[O.i];
  };
  return { best, toward };
}

// Um contato em que o corpo da ponta ficaria sob um nó vizinho.
function markCovered(E, rects, ancestors) {
  const near = E.geo.near ||= [...rects].filter(([id, r]) => id !== E.id && !ancestors.get(id)?.has(E.id) && !ancestors.get(E.id)?.has(id) && apart(E.geo.rect, r) < E.body.long);
  if (!near.length) return;
  E.points = E.points.map((p) => {
    const body = bodyAt(p, { x: p.nx, y: p.ny }, E.body);
    return near.some(([id, r]) => id !== E.other && !ancestors.get(E.other)?.has(id) && overlaps(body, cornersOf(r), E.config.view.seen * E.k)) ? { ...p, cost: E.config.cost.covered } : p;
  });
}

// O comprimento que pontas lado a lado ocupam, na média de quem fica nos extremos.
function lengthOf(ends, round) {
  const sum = (f) => ends.reduce((a, E) => a + f(E), 0), n = ends.length;
  return sum((E) => E.spacing) - sum((E) => E.spacing) / n + (2 * sum((E) => Math.max(round, E.head / 2))) / n;
}
// As pontas `ends` cabem no contato `p`? Num vértice, uma; num lado, as que ficam nele lado a lado.
function holds(ends, p) {
  if (ends.length < 2 || (!p.vertex && p.side < 0)) return true;
  if (p.vertex) return false;
  const { per, grown, form } = ends[0].geo, side = per.segments[p.side];
  // conta o tamanho de antes de crescer: senão quem já cresceu atrairia mais pontas
  const part = form.shape !== 'rect' ? Math.min(grown.x, grown.y) : Math.abs(side.tx) > NEAR ? grown.x : grown.y;
  return lengthOf(ends, per.round) <= (per.ellipse ? per.length / ends[0].points.length : side.L) * part + NEAR;
}

// Em cada nó em que um contato recebe mais pontas do que cabem nele, a que perde menos vai para
// outro em que ainda cabe. Passar do que cabe só quando os lugares acabam; aí o nó cresce
// (layout/room.js).
function share(pairs) {
  const at = new Map();
  for (const pair of pairs) for (const E of [pair.A, pair.B]) {
    if (!at.has(E.id)) at.set(E.id, []);
    if (E.spacing > 0) at.get(E.id).push({ E, pair });
  }
  const on = (E, p) => at.get(E.id).map((m) => m.E).filter((F) => F !== E && F.points[F.i].s === p.s);
  const fits = (E, i) => holds([E, ...on(E, E.points[i])], E.points[i]);
  // custo de E no contato i: com a outra ponta onde está, ou num lado em que ainda cabe
  const costAt = ({ E, pair }, i) => {
    const first = E === pair.A, O = first ? pair.B : pair.A;
    const free = O.points.map((p, q) => q).filter((q) => q === O.i || (!O.points[q].vertex && (O.spacing > 0 ? fits(O, q) : true)));
    const r = first ? pair.costs.best([i], free) : pair.costs.best(free, [i]);
    return { c: r.c, j: first ? r.j : r.i };
  };
  for (const id of [...at.keys()].sort()) for (;;) {
    let best = null;
    for (const m of at.get(id)) {
      const { E } = m;
      if (fits(E, E.i)) continue;
      const now = costAt(m, E.i).c;
      E.points.forEach((p, i) => {
        if (i === E.i || !fits(E, i)) return;
        const { c, j } = costAt(m, i);
        if (!best || c - now < best.more - EPS) best = { m, i, j, more: c - now };
      });
    }
    if (!best) break;
    const { m, i, j } = best;
    m.E.i = i; (m.E === m.pair.A ? m.pair.B : m.pair.A).i = j;
  }
}

// Põe em fila as pontas de cada lado de cada nó. Muda `E.pt` de quem não está
// sozinho no seu ponto. Cada ponta diz para onde a sua aresta vai (`E.toward`).
// → os lados em que elas não cabem: [{ E, side, long }], com o comprimento que falta a ele ter.
export function queue(ends) {
  const lanes = new Map(), full = [];
  for (const E of ends) {
    if (E.pt.vertex || E.pt.side < 0) continue;
    const key = `${E.id}\u0000${E.pt.side}\u0000${E.inward ? 1 : 0}`;
    if (!lanes.has(key)) lanes.set(key, []);
    lanes.get(key).push(E);
  }
  for (const lane of lanes.values()) {
    const { per } = lane[0].geo;
    // No anel da elipse, a volta se corta no maior vão entre duas pontas.
    const cut = per.ellipse ? largestGap(lane.map((E) => E.pt.s), per.length) : 0;
    const items = lane.map((E) => {
      const p = E.pt, t = tangentAt(per, p), v = sub(E.toward, p), n = { x: p.nx, y: p.ny }, at = per.ellipse ? per.wrap(p.s - cut) : p.s;
      return { E, at, want: at + (E.shift || 0), angle: Math.atan2(dot(v, t), dot(v, n)), t };
    }).sort((a, b) => (Math.abs(a.at - b.at) > NEAR ? a.at - b.at
      : Math.abs(a.angle - b.angle) > NEAR ? a.angle - b.angle
        // duas iguais (paralelas): a mesma ordem na tela nos dois nós
        : (a.E.e.id < b.E.e.id ? -1 : 1) * ((Math.abs(a.t.x) > NEAR ? a.t.x : a.t.y) >= 0 ? 1 : -1)));
    const gaps = items.slice(1).map((x, i) => gapOf(x.E, items[i].E)), g = per.segments[lane[0].pt.side];
    // O desenho cabe inteiro no lado; num lado curto, sobra em cada extremo meio lugar da
    // fila, e a do lado vizinho não a encontra na quina.
    const pad = ({ E }) => Math.min(Math.max(per.round, Math.min(E.head / 2, g.L / lane.length / 2)), g.L / 2);
    const [lo, hi] = per.ellipse ? [-Infinity, Infinity] : [g.s0 + pad(items[0]), g.s0 + g.L - pad(items.at(-1))];
    const long = gaps.reduce((a, b) => a + b, 0) + [items[0], items.at(-1)].reduce((a, { E }) => a + Math.max(per.round, E.head / 2), 0);
    if (gaps.length && long > (per.ellipse ? per.length : g.L) + NEAR) full.push({ E: items[0].E, side: g, long });
    const at = spread(items.map((x) => x.want), gaps, lo, hi);
    items.forEach(({ E, at: was }, i) => {
      if (Math.abs(at[i] - was) < EPS) return;
      const s = per.ellipse ? per.wrap(at[i] + cut) : at[i];
      E.pt = facing(E, { ...E.pt, s, ...per.at(s) }); E.moved = true;
    });
  }
  return full;
}

// A distância entre duas vizinhas. Duas arestas que também chegam juntas do outro lado guardam
// a maior das duas distâncias, e correm paralelas.
const sameSide = (E, F) => E.id === F.id && E.inward === F.inward && !E.pt.vertex && !F.pt.vertex && E.pt.side >= 0 && E.pt.side === F.pt.side;
const gapOf = (E, F) => Math.max((E.spacing + F.spacing) / 2, sameSide(E.twin, F.twin) ? (E.twin.spacing + F.twin.spacing) / 2 : 0);

const tangentAt = (per, p) => { const g = per.segments[per.sideAt(p.s)]; return { x: g.tx, y: g.ty }; };
function largestGap(list, length) {
  const s = [...list].sort((a, b) => a - b);
  let best = 0, gap = -1;
  s.forEach((v, i) => { const next = i + 1 < s.length ? s[i + 1] : s[0] + length; if (next - v > gap) { gap = next - v; best = v + (next - v) / 2; } });
  return best;
}

// Posições o mais perto possível das desejadas (`want`, em ordem), com as
// distâncias `gaps` entre vizinhas, dentro de [lo, hi]. Sem lugar, as distâncias
// se apertam por igual.
export function spread(want, gaps, lo = -Infinity, hi = Infinity) {
  const total = gaps.reduce((a, b) => a + b, 0), f = total > 0 && total > hi - lo ? Math.max(0, hi - lo) / total : 1;
  const off = [0];
  gaps.forEach((g) => off.push(off.at(-1) + g * f));
  // Regressão isotônica: grupos encostados ficam centrados na média do que cada
  // um queria.
  const blocks = [];
  want.forEach((w, i) => {
    let b = { sum: w - off[i], n: 1 };
    while (blocks.length && blocks.at(-1).sum / blocks.at(-1).n >= b.sum / b.n) { const p = blocks.pop(); b = { sum: p.sum + b.sum, n: p.n + b.n }; }
    blocks.push(b);
  });
  const base = blocks.flatMap((b) => Array(b.n).fill(b.sum / b.n));
  const max = hi - off.at(-1);
  return base.map((v, i) => Math.min(Math.max(v, lo), Math.max(max, lo)) + off[i]);
}

// A ponta desliza pelo lado do nó quando isso custa menos que a dobra que poupa:
// uma linha de texto, somando as duas pontas. Num vértice ela não anda, a não ser a
// fração que não se vê (`view.seen`). E um toco que passaria um pouco do alvo para nele.
export function align(A, B, label) {
  const via = label && centerOf(label);
  const slides = (E) => !E.pt.vertex && E.pt.side >= 0;
  const axial = (E) => Math.abs(E.pt.nx) < NEAR || Math.abs(E.pt.ny) < NEAR;
  const slide = (E, target, share, max) => {
    const n = { x: E.pt.nx, y: E.pt.ny }, off = cross(n, sub(target, E.pt));
    if (!axial(E) || Math.abs(off) < EPS || Math.abs(off) > max + E.config.view.seen * E.k) return;
    // `cross(n, v)`: quanto o alvo está para o lado de quem olha para fora
    const side = { x: -n.y, y: n.x }, move = off * share;
    if (slides(E)) { const t = tangentAt(E.geo.per, E.pt); E.shift = move * (t.x * side.x + t.y * side.y); }
    else if (Math.abs(move) <= E.config.view.seen * E.k) { E.moved = true; E.pt = { ...E.pt, x: E.pt.x + side.x * move, y: E.pt.y + side.y * move }; }
  };
  const trim = (E, target) => {
    const f = dot(sub(target, E.pt), { x: E.pt.nx, y: E.pt.ny });
    if (axial(E) && f < E.stub - NEAR && f >= leastOf(E)) { E.stub = f; E.moved = true; }
  };
  if (via) { for (const E of [A, B]) { slide(E, via, 1, slides(E) ? E.config.cost.turn * E.k : 0); trim(E, via); } return; }
  const facing = A.pt.nx * B.pt.nx + A.pt.ny * B.pt.ny, pa = A.pt, pb = B.pt;
  if (facing < -1 + NEAR) {
    const a = slides(A), b = slides(B), max = a || b ? A.config.cost.turn * A.k : 0, share = a === b ? 1 / 2 : a ? 1 : 0;
    slide(A, pb, share, max); slide(B, pa, 1 - share, max);
  } else if (Math.abs(facing) < NEAR) { trim(A, pb); trim(B, pa); }
}

// Por onde a linha passa no texto: o centro dele, ou a altura de uma das pontas,
// se ela já cai na parte do meio. A linha some sob o texto, e um degrau de poucas
// unidades junto dele só parece um defeito. A beirada é `router.textMiddle` do lado.
export function throughText(A, B, label) {
  if (!label) return null;
  const c = centerOf(label);
  const near = (v, size, k, axis) => {
    let best = null;
    for (const E of [A, B]) {
      const off = E.pt[k] - v;
      if (Math.abs(E.pt[axis]) < NEAR && Math.abs(off) <= size * E.config.router.textMiddle && (best === null || Math.abs(off) < Math.abs(best))) best = off;
    }
    return v + (best ?? 0);
  };
  return { x: near(c.x, label.width, 'x', 'nx'), y: near(c.y, label.height, 'y', 'ny') };
}
