// Laço: aresta de um nó para ele mesmo (spec arestas).
//
// O laço contorna um canto do nó por fora, de um ponto de contato ao vizinho. Os
// pontos são os mesmos das outras arestas, e as pontas entram nas mesmas filas.
// Vários laços no mesmo nó se espalham: cada um vai para um canto, primeiro os
// cantos onde o laço não encosta em outro nó, depois os de contatos livres e os
// sem vizinhos; a partir do quinto, os laços crescem em anéis em volta dos
// anteriores. O laço com texto usa o canto e o anel onde o motor pôs o texto.
//
// O laço vive na folga do nó (`pad`): num nó pequeno, é uma fração dele; num grande,
// como um container, não passa de `loop.pads` folgas. Com um vizinho mais perto que isso,
// encolhe para caber no vão, mas nunca para dentro do corpo das suas pontas: aí o vizinho
// se afasta (`loop.tight`, lido por crowded.js).

import { EPS, NEAR } from '../rounding.js';
import { along, cross, dist, dot, holds, simplify, sub } from './polyline.js';
import { legsOf } from './connect.js';

// Cantos em ordem fixa de desempate: (sx, sy) = direção do canto a partir
// do centro do nó (y cresce para baixo).
export const LOOP_CORNERS = [
  { id: 'ne', sx: 1, sy: -1 },
  { id: 'se', sx: 1, sy: 1 },
  { id: 'sw', sx: -1, sy: 1 },
  { id: 'nw', sx: -1, sy: -1 },
];

// Distância do nó ao trecho de fora do laço, para um nó de lados w e h na escala k. `loop`:
// o bloco da config.
export const loopReach = (w, h, pad, loop, k = 1, ring = 0) => Math.min(Math.min(w, h) * loop.reach, Math.max(loop.pads * pad, loop.least) * k) + ring * loop.ring * k;

export const isLoop = (e) => e.source === e.target;

// Escolhe o canto e os dois contatos de cada laço: deixa `pair.loop` e o `pt` de
// cada ponta. `pairs`: os laços; `taken(id)`: os vértices já usados no nó; `pad`: a
// folga de um nó.
export function chooseLoops(pairs, ir, rects, taken, config) {
  const { loop: how, collision: { nodePad } } = config;
  // com texto, a ponta também tem de caber entre ele e o nó (layout/compile-world.js)
  const padOf = ({ A, B, label, k }) => Math.max(nodePad, ...(label ? [A, B].map((E) => E.fold / k) : []));
  const byNode = new Map();
  for (const p of pairs) { if (!byNode.has(p.A.id)) byNode.set(p.A.id, []); byNode.get(p.A.id).push(p); }
  for (const [id, loops] of byNode) {
    const r = rects.get(id), used = taken(id);
    const cornerOfText = ({ label: l }) => {
      if (!l) return null;
      const right = l.x + l.width / 2 >= r.x + r.width / 2, below = l.y + l.height / 2 >= r.y + r.height / 2;
      return LOOP_CORNERS.find((c) => (c.sx > 0) === right && (c.sy > 0) === below);
    };
    // O anel de um laço com texto: até onde o motor levou o texto.
    const ringOfText = (pair) => {
      const { label: l, k } = pair, pad = padOf(pair);
      const step = loopReach(r.width, r.height, pad, how, k, 1) - loopReach(r.width, r.height, pad, how, k);
      const off = Math.abs(l.x + l.width / 2 - r.x - r.width / 2) - r.width / 2;
      return Math.max(0, Math.round((off - loopReach(r.width, r.height, pad, how, k)) / step));
    };
    const rings = new Map(LOOP_CORNERS.map((c) => [c, 0]));   // canto → quantos anéis já tem
    const put = (pair, corner, ring) => {
      pair.loop = { corner, ring, k: pair.k, pad: padOf(pair), how, least: Math.max(pair.A.least, pair.B.least), fold: Math.max(pair.A.fold, pair.B.fold) };
      // com texto, o laço não encolhe: passa por onde o motor pôs o texto
      const room = roomAt(id, r, rects, { ...pair.loop, tight: (pair.loop.tight = []), whole: !!pair.label });
      if (!pair.label) pair.loop.room = room;
      rings.set(corner, Math.max(rings.get(corner), ring + 1));
      [pair.A.pt, pair.B.pt] = contactsAt(pair, r, corner, used, config.cost.over);
      for (const { pt } of [pair.A, pair.B]) if (pt.vertex) used.add(pt.s);
    };
    for (const pair of loops) { const c = cornerOfText(pair); if (c) put(pair, c, ringOfText(pair)); }
    const free = cornersByFreedom(id, r, ir, rects, loops[0].k, nodePad, how);
    for (const pair of loops) if (!pair.loop) {
      // o canto com menos laços; entre iguais, o que não aperta o laço, o de contatos
      // livres e o mais longe dos vizinhos
      const busy = (c) => inCorner(pair.A.points || [], r, c).filter((p) => p.vertex && used.has(p.s)).length;
      const [{ c: corner }] = free.map(({ c, tight, n }, i) => ({ c, key: [rings.get(c), tight, busy(c), n, i] }))
        .sort((a, b) => { const i = a.key.findIndex((v, j) => v !== b.key[j]); return a.key[i] - b.key[i]; });
      put(pair, corner, rings.get(corner));
    }
  }
}

// Os contatos do quadrante do nó que o canto olha.
const inCorner = (pts, r, { sx, sy }) => pts.filter((p) => (p.x - r.x - r.width / 2) * sx >= -NEAR && (p.y - r.y - r.height / 2) * sy >= -NEAR);

// Os contatos de um lado e do outro do canto: o que mais olha para cima (ou para baixo) e
// o que mais olha para o lado. Um vértice já usado, só quando não há outro (spec
// pontas-de-aresta).
function contactsAt({ A, B, label }, r, corner, used, over) {
  const { sx, sy } = corner, at = { x: sx > 0 ? r.x + r.width : r.x, y: sy > 0 ? r.y + r.height : r.y };
  const open = (p) => !(p.vertex && used.has(p.s));
  // sem ponto (`snap: any`), o meio do lado
  const mid = (E, x, y) => { const s = E.geo.per.nearest({ x: r.x + r.width / 2 + x * r.width, y: r.y + r.height / 2 + y * r.height }); return { s, ...E.geo.per.at(s), vertex: false, side: E.geo.per.ellipse ? 0 : E.geo.per.sideAt(s) }; };
  // Sem contato livre no quadrante, o que custa menos (`far`) no resto do nó.
  const pick = (E, x, y, pts, far) => {
    if (!E.points) return mid(E, x, y);
    const near = inCorner(pts, r, corner), list = near.some(open) ? near.filter(open) : pts.some(open) ? [] : near;
    if (list.length) return list.reduce((m, p) => (p.nx * x + p.ny * y > m.nx * x + m.ny * y + EPS ? p : m));
    const rest = pts.some(open) ? pts.filter(open) : pts;
    return rest.length ? rest.reduce((m, p) => (far(p) < far(m) - EPS ? p : m)) : E.points[0];
  };
  const a = pick(A, 0, sy, A.points, (p) => dist(p, at));
  // Volta sem que a linha deixe de passar pelo texto, que fica no canto.
  const misses = (p) => label && isFlat(p, r, corner) && Math.abs(a.x - at.x) > label.width / 2;
  const b = pick(B, sx, 0, B.points?.filter((p) => !a.vertex || p.s !== a.s), (p) => dist(p, a) + (misses(p) ? over : 0));
  return [a, b];
}

// O contato `p` fica do outro lado do nó, na mesma altura do canto? A linha então segue por
// cima ou por baixo dele, em vez de dobrar no canto.
const isFlat = (p, r, { sx, sy }) => sx * (p.x - r.x - r.width / 2) < -NEAR && sy * (p.y - r.y - r.height / 2) > NEAR;

// Cada canto, com `tight`, se o laço ali encostaria em outro nó, e `n`, quantas arestas do
// nó têm o outro extremo para o lado dele.
function cornersByFreedom(id, r, ir, rects, k, pad, how) {
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const used = new Map(LOOP_CORNERS.map((c) => [c.id, 0]));
  for (const e of ir.edges) {
    if (isLoop(e)) continue;
    const other = e.source === id ? e.target : e.target === id ? e.source : null;
    const o = other != null ? rects.get(other) : null;
    if (!o) continue;
    const dx = o.x + o.width / 2 - cx, dy = o.y + o.height / 2 - cy;
    for (const c of LOOP_CORNERS) {
      // o vizinho "ocupa" os cantos do lado dele (meio-plano), mais o do
      // quadrante exato
      if (dx * c.sx > 0) used.set(c.id, used.get(c.id) + 1);
      if (dy * c.sy > 0) used.set(c.id, used.get(c.id) + 1);
    }
  }
  return LOOP_CORNERS.map((c) => {
    const loop = { corner: c, ring: 0, k, pad, how }, full = loopReach(r.width, r.height, pad, how, k), room = roomAt(id, r, rects, loop);
    return { c, tight: room.x < full || room.y < full ? 1 : 0, n: used.get(c.id) };
  });
}

// Até onde o laço pode se afastar do nó, de lado e de pé, sem encostar em outro.
function roomAt(id, r, rects, loop) {
  const { sx, sy } = loop.corner, reach = loopReach(r.width, r.height, loop.pad, loop.how, loop.k, loop.ring), room = { x: reach, y: reach };
  for (const [oid, o] of rects) {
    // os containers do nó e o que está dentro dele não estão no caminho
    if (oid === id || holds(o, r) || holds(r, o)) continue;
    const gx = sx > 0 ? o.x - r.x - r.width : r.x - o.x - o.width, gy = sy > 0 ? o.y - r.y - r.height : r.y - o.y - o.height;
    const q = outerCorner(r, { ...loop, room }), m = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    if (Math.min(q.x, m.x) >= o.x + o.width || Math.max(q.x, m.x) <= o.x || Math.min(q.y, m.y) >= o.y + o.height || Math.max(q.y, m.y) <= o.y) continue;
    const side = gx > 0 && (gy <= 0 || gx > gy) ? 'x' : 'y', gap = side === 'x' ? gx : gy;
    if (gap <= 0) continue;
    room[side] = Math.min(room[side], loop.how.fit * gap);
    const need = (loop.whole ? reach : loop.fold) / loop.how.fit;
    if (gap < need) loop.tight?.push({ node: oid, lack: need - gap });
  }
  return room;
}

// O canto de fora do laço.
export const outerCorner = (r, { corner: { sx, sy }, ring, k, pad, how, room, least = 0 }) => {
  const d = loopReach(r.width, r.height, pad, how, k, ring);
  return { x: (sx > 0 ? r.x + r.width : r.x) + sx * Math.max(least, Math.min(d, room?.x ?? d)), y: (sy > 0 ? r.y + r.height : r.y) + sy * Math.max(least, Math.min(d, room?.y ?? d)) };
};

// A linha do laço: sai de frente, contorna o canto e chega de frente.
// → { a, b, points }
export function routeLoop({ A, B, loop, label }) {
  const r = A.geo.rect, o = outerCorner(r, loop), { sx, sy } = loop.corner;
  // Num vértice, cabem duas direções: a que olha para o lado do laço.
  const leg = (E, x, y) => legsOf(E, E.pt, 'manhattan').reduce((m, l) => (l.d.x * x + l.d.y * y > m.d.x * x + m.d.y * y ? l : m));
  const a = leg(A, 0, sy), b = leg(B, sx, 0);
  for (const [l, E, up] of [[a, A, true], [b, B, false]]) {
    // de frente para o lado do laço, o toco vai até ele; atravessado, só até ele ou, para
    // a linha ainda passar pelo texto, até a metade
    const upright = Math.abs(l.d.y) > Math.abs(l.d.x), room = upright ? Math.abs(o.y - l.p.y) : Math.abs(o.x - l.p.x);
    l.at = along(l.p, l.d, Math.max(E.config.view.seen, Math.min(E.stub, label && upright !== up ? room / 2 : room)));
  }
  // Por fora do canto; ou, com os dois contatos do mesmo lado, em cima ou embaixo, ao
  // longo dele.
  const around = isFlat(b.p, r, loop.corner) ? [{ x: b.at.x, y: o.y }] : [o, { x: o.x, y: b.at.y }];
  const line = simplify([a.p, a.at, { x: a.at.x, y: o.y }, ...around, b.at, b.p]);
  // quem já está na linha de fora não vai ao canto para voltar
  for (let i = line.length - 2; i > 0; i--) {
    const u = sub(line[i], line[i - 1]), v = sub(line[i + 1], line[i]);
    if (Math.abs(cross(u, v)) < NEAR && dot(u, v) < 0) line.splice(i, 1);
  }
  return { a, b, points: simplify(line) };
}
