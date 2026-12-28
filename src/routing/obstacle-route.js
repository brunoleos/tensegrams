// Obstacle-aware edge routing — shared post-processor.
//
// Runs after `router.route()` and `routeThroughTexts()`, before `clip-anchors`.
// The three routers stay naive (centre-to-centre); the detour logic lives
// here, once, for all of them — same rationale as clip-anchors.
//
// Detour: A* over a Hanan grid built from the obstacle rects (deterministic,
// naturally orthogonal), recomputed on every engine tick while it fits the
// pipeline's per-frame budget. The route leaves and enters through whichever
// face gives the shortest one, always head-on: the obstacles include the
// edge's own two nodes, so it never runs along their border.
//
// Folga (spec desvio-de-nos): `nodePad` em volta de cada nó. Quando não há
// caminho com ela inteira, ela se aperta aos poucos: passar perto de um nó é
// melhor que passar por cima.
//
// One pathfinder, three looks (re-shape by router kind):
//   straight   → detour polyline as-is
//   orthogonal → axis-aligned (A* output already is)
//   curved     → becomes `kind:'spline'`; renderer threads the polyline.

import { LINE } from '../dsl/text-metrics.js';
import { DEFAULT_CONFIG } from '../dsl/config.js';
import { simplifyStairsAndExcursions } from './anchor-utils.js';

// Sub-pixel A* turn penalty — see search().
const TURN_PENALTY = 0.5;
// Frações da folga, da inteira à mínima. A segunda cobre a fração de unidade
// que o motor deixa entre dois nós encostados na folga.
const CLEARANCES = [1, 0.95, 0.5, 0.2, 0.05];
// Trecho reto na ponta, antes da primeira dobra: a seta e um pouco de linha.
const NODE_GAP = DEFAULT_CONFIG.collision.nodePad;
const STUB = 0.75 * NODE_GAP;
// O texto de outra aresta também é contornado, com menos folga que um nó.
const TEXT_PAD = 0.25;

export function applyObstacleRouting(ir, routedEdges, rects, resolver, opts = {}) {
  if (!routedEdges || routedEdges.size === 0) return routedEdges;
  if (!resolver || resolver.edgesWithObstacles.size === 0) return routedEdges;

  const nodePad0 = opts.nodePad ?? NODE_GAP;
  const labels = opts.labels instanceof Map ? opts.labels : new Map();
  // Escala aninhada (spec containers): as folgas e o toco valem na escala do subdiagrama
  // em que a aresta vive (`opts.scaleOf(edge)`; 1 sem escala aninhada).
  const scaleOf = typeof opts.scaleOf === 'function' ? opts.scaleOf : () => 1;

  const out = new Map();
  for (const edge of ir.edges) {
    const re = routedEdges.get(edge.id);
    if (!re) continue;
    if (!resolver.edgesWithObstacles.has(edge.id)) { out.set(edge.id, re); continue; }
    const k = scaleOf(edge), pad = nodePad0 * k;
    const around = obstaclesOf(edge, ir, rects, labels, resolver, pad);
    // Only an obstacle ON the drawn route forces a detour; one that merely
    // sits nearby does not. The tolerance is the second clearance's.
    const drawn = polylineOf(re);
    if (!around.some((o) => crosses(drawn, expandRect(o.rect, o.pad * CLEARANCES[1])))) { out.set(edge.id, re); continue; }
    let path = null;
    for (const ease of CLEARANCES) {
      path = detour(re, rects.get(edge.source), rects.get(edge.target), labels.get(edge.id),
        around.map((o) => expandRect(o.rect, o.pad * ease)), STUB * k * ease, pad * TEXT_PAD * ease);
      if (path) break;
    }
    out.set(edge.id, path ? reshape(re, path) : re);
  }
  return out;
}

// O que esta aresta contorna: os nós alheios e os textos das outras. Edges have
// no rule among themselves: they may cross.
function obstaclesOf(edge, ir, rects, labels, resolver, pad) {
  const obs = [];
  for (const n of ir.nodes) {
    if (!resolver.edgeNodePair(edge, n.id)) continue;
    const rect = rects.get(n.id);
    if (rect) obs.push({ rect, pad });
  }
  for (const [id, rect] of labels) if (id !== edge.id) obs.push({ rect, pad: pad * TEXT_PAD });
  return obs;
}

const NORMALS = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // +x, -x, +y, -y (o oposto de d é d ^ 1)

// Por onde a rota pode sair de uma caixa: o meio de cada face (ou `anchor`, se
// ele já está nela), e o fim do trecho reto que sai dali.
function portsOf(rect, anchor, stub) {
  const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2;
  return NORMALS.map(([nx, ny], dir) => {
    let p = { x: cx + (nx * rect.width) / 2, y: cy + (ny * rect.height) / 2 };
    if (anchor && Math.abs(nx ? anchor.x - p.x : anchor.y - p.y) < 1e-6) p = { x: anchor.x, y: anchor.y };
    return { p, at: { x: p.x + nx * stub, y: p.y + ny * stub }, dir };
  });
}

const holds = (a, b) => a.x <= b.x && a.y <= b.y && a.x + a.width >= b.x + b.width && a.y + a.height >= b.y + b.height;

function detour(re, s, t, label, around, stub, textStub) {
  // Sem as caixas, ou com uma dentro da outra (container e membro), só há um
  // lugar para sair e um para chegar.
  const apart = s && t && !holds(s, t) && !holds(t, s);
  const from = apart ? portsOf(s, re.sourceAnchor, stub) : [{ p: re.sourceAnchor, at: re.sourceAnchor, dir: null }];
  const to = apart ? portsOf(t, re.targetAnchor, stub) : [{ p: re.targetAnchor, at: re.targetAnchor, dir: null }];
  const obstacles = apart ? [...around, expandRect(s, stub), expandRect(t, stub)] : around;
  if (!label) {
    const [best] = search(from, to, obstacles);
    return best ? join(best) : null;
  }
  // Passa pelo texto: entra por uma face e sai por outra, de preferência a
  // oposta.
  const gate = portsOf(label, null, textStub), all = [...obstacles, expandRect(label, textStub)];
  const A = search(from, gate, all, true), B = search(to, gate, all, true);
  let best = null;
  for (const a of A) for (const b of B) {
    if (a.to === b.to) continue;
    const cost = a.cost + b.cost + (a.to.dir === (b.to.dir ^ 1) ? 0 : LINE);
    if (!best || cost < best.cost - 1e-9) best = { cost, a, b };
  }
  if (!best) return null;
  const c = { x: label.x + label.width / 2, y: label.y + label.height / 2 };
  return simplifyCollinear([...join(best.a), c, ...join(best.b).reverse()]);
}

const join = ({ from, to, path }) => simplifyCollinear([from.p, ...path, to.p]);

function reshape(re, path) {
  // Curved router: the detour polyline becomes a smooth spline. `spline`
  // (not `curve`) tells the renderer to thread every point, not treat
  // them as 4 Bezier control points.
  if (re.kind === 'curve' || re.kind === 'spline') {
    const pts = simplifyCollinear(path);
    // No real detour — the A* path only grazed an obstacle border and
    // stayed straight. Keep the router's original Bezier.
    if (!pts || pts.length < 3) return re;
    return { ...re, kind: 'spline', points: pts,
             sourceAnchor: pts[0], targetAnchor: pts[pts.length - 1] };
  }
  // Axis-aligned and head-on at both ends by construction (portsOf).
  let pts = simplifyCollinear(path);
  pts = simplifyStairsAndExcursions(pts, re.kind);
  pts = simplifyCollinear(pts);
  return { ...re, points: pts, sourceAnchor: pts[0], targetAnchor: pts[pts.length - 1] };
}

// ---- Hanan-grid A* ---------------------------------------------------

// Routes S→T orthogonally around `obstacles` (axis-aligned rects). Returns a
// polyline, or null when no path is found (caller keeps the original route).
export function hananRoute(S, T, obstacles) {
  if (!obstacles.length) return null;
  const [best] = search([{ p: S, at: S, dir: null }], [{ p: T, at: T, dir: null }], obstacles);
  return best ? best.path : null;
}

// Rotas de um dos `from` até um dos `to` (a melhor), ou, com `all`, até cada um
// dos `to`: [{ from, to, path, cost }].
//
// Obstáculos sob demanda: com muitos nós, a grade de todos os obstáculos
// fica grande demais para rodar a cada passo do motor. Começa pelos
// obstáculos perto das pontas, confere a rota contra todos e acrescenta
// os que ela atravessa, até ficar limpa (ou usar todos).
function search(from, to, obstacles, all = false) {
  if (obstacles.length <= LAZY_MIN) return searchOver(from, to, obstacles, all);
  const xs = [...from, ...to].map((q) => q.at.x), ys = [...from, ...to].map((q) => q.at.y);
  const bx0 = Math.min(...xs) - LAZY_MARGIN, bx1 = Math.max(...xs) + LAZY_MARGIN;
  const by0 = Math.min(...ys) - LAZY_MARGIN, by1 = Math.max(...ys) + LAZY_MARGIN;
  const used = new Set();
  obstacles.forEach((o, i) => {
    if (o.x < bx1 && o.x + o.width > bx0 && o.y < by1 && o.y + o.height > by0) used.add(i);
  });
  for (let round = 0; round < LAZY_ROUNDS; round++) {
    const found = searchOver(from, to, [...used].map((i) => obstacles[i]), all);
    if (!found.length) return found; // mais obstáculos não abrem caminho
    let added = false;
    for (let i = 0; i < obstacles.length; i++) {
      if (used.has(i)) continue;
      if (found.some((r) => pathEntersRect(r.path, obstacles[i]))) { used.add(i); added = true; }
    }
    if (!added) return found;
  }
  return searchOver(from, to, obstacles, all);
}

const LAZY_MIN = 12;      // abaixo disso, a grade completa já é barata
const LAZY_MARGIN = 7.5 * LINE; // em volta das pontas na 1ª rodada
const LAZY_ROUNDS = 6;

// true quando algum trecho do caminho passa pelo INTERIOR do retângulo
// (tocar a borda é permitido, como no A*).
function pathEntersRect(path, r) {
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i], b = path[i + 1];
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x);
    const y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    if (x1 <= r.x || x0 >= r.x + r.width || y1 <= r.y || y0 >= r.y + r.height) continue;
    if (a.x === b.x || a.y === b.y) return true; // trecho axial com sobreposição de área
    if (segmentHitsRect(a, b, { x: r.x + 1e-6, y: r.y + 1e-6, width: r.width - 2e-6, height: r.height - 2e-6 })) return true;
  }
  return false;
}

// The grid is the cartesian product of every obstacle edge coordinate plus the
// endpoints — provably contains an optimal orthogonal path if one exists.
function searchOver(from, to, obstacles, all) {
  const xs = uniqSorted([...from, ...to].map((q) => q.at.x).concat(obstacles.flatMap(o => [o.x, o.x + o.width])));
  const ys = uniqSorted([...from, ...to].map((q) => q.at.y).concat(obstacles.flatMap(o => [o.y, o.y + o.height])));
  const nx = xs.length, ny = ys.length;

  // Trechos bloqueados, pré-calculados: o trecho entre dois nós vizinhos da
  // grade é bloqueado se seu ponto médio cai no interior de um obstáculo.
  // hBlocked[y*nx + x]: trecho horizontal x→x+1 na linha y;
  // vBlocked[y*nx + x]: trecho vertical y→y+1 na coluna x.
  const hBlocked = new Uint8Array(nx * ny);
  const vBlocked = new Uint8Array(nx * ny);
  const lo = (arr, v) => { let a = 0, b = arr.length; while (a < b) { const m = (a + b) >> 1; if (arr[m] < v) a = m + 1; else b = m; } return a; };
  for (const o of obstacles) {
    const ox0 = o.x, ox1 = o.x + o.width, oy0 = o.y, oy1 = o.y + o.height;
    const ix0 = lo(xs, ox0), ix1 = lo(xs, ox1); // xs[ix0] >= ox0
    const iy0 = lo(ys, oy0), iy1 = lo(ys, oy1);
    // horizontais: colunas entre ix0..ix1-1 (meio dentro em x), linhas com oy0 < y < oy1
    for (let y = iy0; y < ny && ys[y] < oy1; y++) {
      if (ys[y] <= oy0) continue;
      for (let x = ix0; x < ix1; x++) hBlocked[y * nx + x] = 1;
    }
    // verticais: linhas iy0..iy1-1, colunas com ox0 < x < ox1
    for (let x = ix0; x < nx && xs[x] < ox1; x++) {
      if (xs[x] <= ox0) continue;
      for (let y = iy0; y < iy1; y++) vBlocked[y * nx + x] = 1;
    }
  }
  const passable = (ux, uy, vx, vy) => {
    if (uy === vy) return !hBlocked[uy * nx + Math.min(ux, vx)];
    return !vBlocked[Math.min(uy, vy) * nx + ux];
  };
  // Ponta dentro de um obstáculo não serve: dela só se sai atravessando.
  const inside = (p) => obstacles.some((o) => p.x > o.x && p.x < o.x + o.width && p.y > o.y && p.y < o.y + o.height);
  const cellOf = (p) => lo(ys, p.y) * nx + lo(xs, p.x);

  const V = nx * ny;
  const g = new Float64Array(V).fill(Infinity);
  const prev = new Int32Array(V).fill(-1);
  const came = new Int8Array(V).fill(-1);  // direção em que se chegou
  const origin = new Map();                // célula de partida → porta
  const goals = new Map();                 // célula de chegada → portas
  for (const q of to) if (!inside(q.at)) { const c = cellOf(q.at); if (!goals.has(c)) goals.set(c, []); goals.get(c).push(q); }
  if (!goals.size) return [];
  const ends = [...goals.values()].flat();
  // Com todas as chegadas pedidas, busca sem direção preferida (Dijkstra).
  const h = all ? () => 0 : (u) => {
    let m = Infinity;
    for (const q of ends) m = Math.min(m, Math.abs(xs[u % nx] - q.at.x) + Math.abs(ys[(u / nx) | 0] - q.at.y));
    return m;
  };
  const heap = new MinHeap();
  for (const q of from) {
    if (inside(q.at)) continue;
    const c = cellOf(q.at);
    if (g[c] === 0) continue;
    g[c] = 0; came[c] = q.dir ?? -1; origin.set(c, q);
    heap.push(h(c), c);
  }
  const closed = new Uint8Array(V);
  const found = [];
  while (heap.size) {
    const key = heap.topKey, u = heap.pop();
    if (closed[u]) continue;
    if (!all && found.length && key >= found[0].cost) break;
    closed[u] = 1;
    for (const q of goals.get(u) || []) {
      // chegar de lado custa mais uma dobra
      const cost = g[u] + (q.dir !== null && came[u] !== -1 && came[u] !== (q.dir ^ 1) ? TURN_PENALTY : 0);
      if (all || !found.length || cost < found[0].cost) { if (!all) found.length = 0; found.push({ to: q, cost, cell: u }); }
    }
    if (all && found.length === ends.length) break;
    const ux = u % nx, uy = (u / nx) | 0;
    for (let d = 0; d < 4; d++) {
      const vx = ux + (d === 0 ? 1 : d === 1 ? -1 : 0);
      const vy = uy + (d === 2 ? 1 : d === 3 ? -1 : 0);
      if (vx < 0 || vx >= nx || vy < 0 || vy >= ny) continue;
      const v = vy * nx + vx;
      if (closed[v]) continue;
      if (!passable(ux, uy, vx, vy)) continue;
      // Sub-pixel turn penalty: among equal-length paths it favours the
      // one with fewer bends, never large enough to make a longer win.
      const turn = came[u] !== -1 && came[u] !== d ? TURN_PENALTY : 0;
      const ng = g[u] + Math.abs(xs[vx] - xs[ux]) + Math.abs(ys[vy] - ys[uy]) + turn;
      if (ng < g[v]) {
        g[v] = ng;
        prev[v] = u;
        came[v] = d;
        heap.push(ng + h(v), v);
      }
    }
  }
  return found.map(({ to: q, cost, cell }) => {
    const path = [];
    let c = cell;
    for (;; c = prev[c]) { path.push({ x: xs[c % nx], y: ys[(c / nx) | 0] }); if (prev[c] === -1) break; }
    return { from: origin.get(c), to: q, cost, path: simplifyCollinear(path.reverse()) };
  });
}

// ---- geometry helpers ------------------------------------------------

function expandRect(r, pad) {
  return { x: r.x - pad, y: r.y - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
}

function uniqSorted(arr) {
  const s = Array.from(new Set(arr)).sort((a, b) => a - b);
  return s;
}

// A linha que o renderer desenha, para saber se ela esbarra em alguém.
function polylineOf(re) {
  const p = re.points;
  if (re.kind === 'curve' && p.length === 4) {
    const [a, b, c, d] = p, N = 12;
    return Array.from({ length: N + 1 }, (_, i) => {
      const t = i / N, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      return { x: w[0] * a.x + w[1] * b.x + w[2] * c.x + w[3] * d.x, y: w[0] * a.y + w[1] * b.y + w[2] * c.y + w[3] * d.y };
    });
  }
  return p;
}
const crosses = (line, rect) => line.some((p, i) => i > 0 && segmentHitsRect(line[i - 1], p, rect));

// Liang–Barsky: true when segment s→e intersects the axis-aligned rect r.
// Used to decide whether a straight edge actually needs a detour.
function segmentHitsRect(s, e, r) {
  const dx = e.x - s.x, dy = e.y - s.y;
  const p = [-dx, dx, -dy, dy];
  const q = [s.x - r.x, (r.x + r.width) - s.x, s.y - r.y, (r.y + r.height) - s.y];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return false;  // parallel to this slab and outside it
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
      else          { if (t < t0) return false; if (t < t1) t1 = t; }
    }
  }
  return true;
}

// Drop interior points that lie on the straight line between neighbours.
function simplifyCollinear(points) {
  if (!points || points.length < 3) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const p = out[out.length - 1], q = points[i], r = points[i + 1];
    const cross = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    if (Math.abs(cross) > 1e-6) out.push(q);
  }
  out.push(points[points.length - 1]);
  return out;
}

// ---- binary min-heap -------------------------------------------------

class MinHeap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.v.length; }
  get topKey() { return this.k[0]; }
  push(key, value) {
    const { k, v } = this;
    k.push(key); v.push(value);
    let i = v.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= k[i]) break;
      swap(k, p, i); swap(v, p, i);
      i = p;
    }
  }
  pop() {
    const { k, v } = this;
    const top = v[0];
    const lk = k.pop(), lv = v.pop();
    if (v.length) {
      k[0] = lk; v[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < v.length && k[l] < k[m]) m = l;
        if (r < v.length && k[r] < k[m]) m = r;
        if (m === i) break;
        swap(k, m, i); swap(v, m, i);
        i = m;
      }
    }
    return top;
  }
}

function swap(arr, i, j) { const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
