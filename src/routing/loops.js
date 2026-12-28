// Laço: aresta de um nó para ele mesmo (spec arestas).
//
// O laço contorna um canto do nó por fora, de um ponto de contato ao vizinho. Os
// pontos são os mesmos das outras arestas, e as pontas entram nas mesmas filas.
// Vários laços no mesmo nó se espalham: cada um vai para um canto, primeiro os
// cantos onde o laço não encosta em outro nó, depois os de contatos livres e os
// sem vizinhos; a partir do quinto, os laços crescem em anéis em volta dos
// anteriores. O laço com texto usa o canto onde o motor pôs o texto.
//
// As medidas são frações do próprio nó, então o laço acompanha a escala do
// subdiagrama (spec containers) sem precisar dela.

import { along, simplify } from './polyline.js';
import { legsOf } from './connect.js';

// Cantos em ordem fixa de desempate: (sx, sy) = direção do canto a partir
// do centro do nó (y cresce para baixo).
export const LOOP_CORNERS = [
  { id: 'ne', sx: 1, sy: -1 },
  { id: 'se', sx: 1, sy: 1 },
  { id: 'sw', sx: -1, sy: 1 },
  { id: 'nw', sx: -1, sy: -1 },
];

const REACH = 0.6;  // quanto o laço se afasta do nó, em fração do menor lado
const RING = 0.6;   // crescimento por anel (a cada 4 laços no mesmo nó)

// Distância do nó ao trecho de fora do laço, para um nó de lados w e h.
export const loopReach = (w, h) => Math.min(w, h) * REACH;

export const isLoop = (e) => e.source === e.target;

// Escolhe o canto e os dois contatos de cada laço: deixa `pair.loop` e o `pt` de
// cada ponta. `pairs`: os laços; `taken(id)`: os vértices já usados no nó.
export function chooseLoops(pairs, ir, rects, taken) {
  const byNode = new Map();
  for (const p of pairs) { if (!byNode.has(p.A.id)) byNode.set(p.A.id, []); byNode.get(p.A.id).push(p); }
  for (const [id, loops] of byNode) {
    const r = rects.get(id), used = taken(id);
    const spot = new Map(LOOP_CORNERS.map((c) => [c.id, contactsAt(loops[0], r, c)]));
    const cornerOfText = ({ label: l }) => {
      if (!l) return null;
      const right = l.x + l.width / 2 >= r.x + r.width / 2, below = l.y + l.height / 2 >= r.y + r.height / 2;
      return LOOP_CORNERS.find((c) => (c.sx > 0) === right && (c.sy > 0) === below);
    };
    const withText = new Set(loops.map(cornerOfText).filter(Boolean));
    const busy = (c) => spot.get(c.id).filter((p) => p.vertex && used.has(p.s)).length;
    const free = cornersByFreedom(id, r, ir, rects, busy).sort((a, b) => withText.has(a) - withText.has(b));
    let next = 0;
    for (const pair of loops) {
      const own = cornerOfText(pair), k = own ? 0 : next++, corner = own || free[k % free.length];
      pair.loop = { corner, ring: Math.floor(k / free.length) };
      [pair.A.pt, pair.B.pt] = contactsAt(pair, r, corner);
    }
  }
}

// Os contatos de um lado e do outro do canto: o que mais olha para cima (ou para
// baixo) e o que mais olha para o lado, sem sair do quadrante dele.
function contactsAt({ A, B }, r, { sx, sy }) {
  const pick = (E, x, y) => {
    const pts = E.points || [];
    const c = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    const ok = pts.filter((p) => (p.x - c.x) * sx >= -1e-6 && (p.y - c.y) * sy >= -1e-6);
    const list = ok.length ? ok : pts;
    if (!list.length) return null;
    return list.reduce((m, p) => (p.nx * x + p.ny * y > m.nx * x + m.ny * y + 1e-9 ? p : m));
  };
  // sem ponto (`snap: any`), o meio do lado
  const mid = (E, x, y) => { const s = E.geo.per.nearest({ x: r.x + r.width / 2 + x * r.width, y: r.y + r.height / 2 + y * r.height }); return { s, ...E.geo.per.at(s), vertex: false, side: E.geo.per.ellipse ? 0 : E.geo.per.sideAt(s) }; };
  return [pick(A, 0, sy) || mid(A, 0, sy), pick(B, sx, 0) || mid(B, sx, 0)];
}

// Cantos ordenados do mais livre para o mais ocupado: primeiro os cantos
// onde o laço não encosta em outro nó (os que contêm o nó, seus containers,
// não contam); depois os de contatos livres; depois, menos arestas do nó cujo
// outro extremo fica para o lado daquele canto.
function cornersByFreedom(id, r, ir, rects, busy) {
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
  const blocked = (c) => {
    const box = loopBox(r, c, 0);
    for (const [oid, o] of rects) {
      if (oid === id || contains(o, r)) continue;
      if (box.x0 < o.x + o.width && box.x1 > o.x && box.y0 < o.y + o.height && box.y1 > o.y) return 1;
    }
    return 0;
  };
  return LOOP_CORNERS
    .map((c, i) => ({ c, i, b: blocked(c), v: busy(c), n: used.get(c.id) }))
    .sort((a, b) => a.b - b.b || a.v - b.v || a.n - b.n || a.i - b.i)
    .map((x) => x.c);
}

function contains(o, r) {
  return o.x <= r.x && o.y <= r.y && o.x + o.width >= r.x + r.width && o.y + o.height >= r.y + r.height;
}

const reachOf = (r, ring) => loopReach(r.width, r.height) * (1 + RING * ring);
// O canto de fora do laço.
export const outerCorner = (r, { sx, sy }, ring) => {
  const d = reachOf(r, ring);
  return { x: (sx > 0 ? r.x + r.width : r.x) + sx * d, y: (sy > 0 ? r.y + r.height : r.y) + sy * d };
};

// Caixa que o laço ocupa fora do nó (para ver se encosta em outro nó).
function loopBox(r, c, ring) {
  const o = outerCorner(r, c, ring), m = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  return { x0: Math.min(o.x, m.x), x1: Math.max(o.x, m.x), y0: Math.min(o.y, m.y), y1: Math.max(o.y, m.y) };
}

// A linha do laço: sai de frente, contorna o canto e chega de frente.
// → { a, b, points }
export function routeLoop({ A, B, loop }, mode) {
  const o = outerCorner(A.geo.rect, loop.corner, loop.ring);
  const [a] = legsOf(A, A.pt, 'manhattan'), [b] = legsOf(B, B.pt, 'manhattan');
  const up = Math.max(1, Math.min(A.stub, Math.abs(o.y - a.p.y))), side = Math.max(1, Math.min(B.stub, Math.abs(o.x - b.p.x)));
  a.at = along(a.p, a.d, up); b.at = along(b.p, b.d, side);
  return { a, b, points: simplify([a.p, a.at, { x: a.at.x, y: o.y }, o, { x: o.x, y: b.at.y }, b.at, b.p]) };
}
