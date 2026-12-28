// Pontas das arestas (endpoints; decisão do autor, 2026-12-15).
//
// Último passo do roteamento. Cada ponta:
//   1. toca o CONTORNO da forma do nó (não a caixa);
//   2. chega dentro de um ÂNGULO máximo em relação à normal do contorno
//      (`angle`: 0 = a normal, rígida; até 90 graus de folga);
//   3. tem um COLISOR circular: a ponta da seta fica no contorno e toca o
//      círculo por dentro, e o círculo acompanha o tamanho da ponta (o
//      `size` é coeficiente desse tamanho). O colisor colide com os outros
//      colisores e com os nós vizinhos; para se livrar, a ponta DESLIZA pelo
//      contorno do próprio nó — nunca empurra nó (arestas passivas);
//   4. quando a perna não cabe no ângulo, ganha um TOCO: um trecho curto (o
//      diâmetro do colisor) na direção permitida, e o resto da rota parte
//      dele.
//
// Por roteador:
//   reto      a ponta primeiro desliza até a reta caber no ângulo; se não
//             couber, toco;
//   curvo     o ponto de controle passa a sair na direção permitida;
//   ortogonal `mode: rigid` — a ponta segue a orientação da aresta e o
//             ângulo não se aplica; `mode: stub` (padrão) — toco na normal
//             do contato, dentro do ângulo, e o resto continua ortogonal.
//
// Os parâmetros vêm de `router.endpoints` (o padrão comum), de
// `router.<roteador>.endpoints` e, por ponta, de `start:`/`end:` na aresta.
// Numa quina, a normal é o eixo dela: a seta chega reta ao vértice do losango.

import { perimeter } from '../shapes/perimeter.js';
import { touchOutline } from '../shapes/outline.js';
import { simplifyCollinear } from './anchor-utils.js';
import { DEFAULT_CONFIG } from '../dsl/config.js';

export const ENDPOINT_DEFAULTS = { ...DEFAULT_CONFIG.router.endpoints, mode: 'stub' };
// A ponta de seta mede 8 espessuras do traço (marker de 8 em strokeWidth).
export const ARROW_PER_THICKNESS = 8;
const DEFAULT_THICKNESS = 1.5;
const ITERATIONS = 10;
const EPS = 1e-9;

// Parâmetros de uma ponta: padrão ← router.endpoints ← router.<id>.endpoints
// ← a ponta da aresta.
export function endpointParams(routerOpts, routerId, edgeEnd) {
  const ro = routerOpts || {};
  return {
    ...ENDPOINT_DEFAULTS,
    ...(ro.endpoints || {}),
    ...((ro[routerId] && ro[routerId].endpoints) || {}),
    ...(edgeEnd || {}),
  };
}

const unit = (x, y) => {
  const L = Math.hypot(x, y);
  return L < EPS ? null : { x: x / L, y: y / L };
};
const angleBetween = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y)));
// Gira a normal n em direção a u até no máximo `max` radianos.
function clampToward(n, u, max) {
  const a = angleBetween(n, u);
  if (a <= max + 1e-9) return u;
  const cross = n.x * u.y - n.y * u.x;
  const t = cross >= 0 ? max : -max;
  const c = Math.cos(t), s = Math.sin(t);
  return { x: n.x * c - n.y * s, y: n.x * s + n.y * c };
}

function circleRectOverlap(cx, cy, r, rect) {
  const x = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
  const y = Math.max(rect.y, Math.min(cy, rect.y + rect.height));
  const d = Math.hypot(cx - x, cy - y);
  return d < r ? r - d : 0;
}

// Lugar no contorno `per`, o mais perto de `sCur`, em que a perna até o
// ponto A chega dentro do ângulo `theta` da normal. null se não há. Em cada lado: A a d da reta do lado; o trecho que
// serve é a projeção de A, ± d·tan(theta).
export function bestOn(per, A, theta, sCur) {
  let best = null, bestD = Infinity;
  const half = (d) => (theta >= Math.PI / 2 - 1e-9 ? Infinity : d * Math.tan(theta));
  for (const g of per.segments) {
    const d = (A.x - g.a.x) * g.nx + (A.y - g.a.y) * g.ny;
    if (d <= 1e-9) continue;
    const u0 = (A.x - g.a.x) * g.tx + (A.y - g.a.y) * g.ty;
    let lo = Math.max(0, u0 - half(d)), hi = Math.min(g.L, u0 + half(d));
    if (lo > hi + 1e-9) continue;
    const here = per.wrap(sCur) - g.s0;
    for (const u of [lo, hi, Math.max(lo, Math.min(hi, here))]) {
      const s = per.wrap(g.s0 + u);
      const dd = per.dist(s, sCur);
      if (dd < bestD - 1e-9) { bestD = dd; best = s; }
    }
  }
  for (const c of per.corners) {
    const u = unit(A.x - c.x, A.y - c.y), dd = per.dist(c.s, sCur);
    if (u && angleBetween({ x: c.nx, y: c.ny }, u) <= theta + 1e-6 && dd < bestD - 1e-9) { bestD = dd; best = c.s; }
  }
  return best;
}

// Um degrau menor que meia unidade some na simplificação e deixa o trecho torto:
// alinha o ponto seguinte, e quem vem na mesma reta depois dele.
const STEP = 0.5;
function straighten(points) {
  const out = points.map((p) => ({ x: p.x, y: p.y }));
  for (let i = 1; i < out.length; i++) {
    const p = out[i - 1], q = out[i], dx = Math.abs(q.x - p.x), dy = Math.abs(q.y - p.y);
    if (dx > 0 && dx < STEP && dy > dx) q.x = p.x;
    else if (dy > 0 && dy < STEP && dx > dy) q.y = p.y;
  }
  return out;
}

// routed: Map<id, RoutedEdge>; rects: Map<id, rect> (nós e containers).
// opts: { router: 'straight'|'curved'|'orthogonal', routerOpts, scaleOf(e),
//         slide: false pula os deslizamentos (o reto até caber no ângulo e
//         o dos colisores); o pipeline faz isso durante o movimento quando
//         não cabe no orçamento do quadro: fica o contato, o ângulo e o toco }
export function placeEndpoints(ir, routed, rects, opts = {}) {
  const routerId = opts.router || 'straight';
  const orthogonal = routerId === 'orthogonal';
  const scaleOf = opts.scaleOf || (() => 1);
  const nodes = new Map(ir.nodes.map((n) => [n.id, n]));
  const perCache = new Map();
  const ancestorCache = new Map();
  const perOf = (id) => {
    if (!perCache.has(id)) {
      const n = nodes.get(id), r = rects.get(id);
      const shape = n && !n.hasChildren ? n.shape : 'rect';
      perCache.set(id, perimeter(shape, n?.sides, r));
    }
    return perCache.get(id);
  };
  const shapeOf = (id) => {
    const n = nodes.get(id);
    return n && !n.hasChildren && n.shape && n.shape !== 'rect' ? n : null;
  };

  const out = new Map(routed);
  const paths = new Map();   // id → pontos (cópia mutável)
  const ends = [];           // pontas que deslizam
  const fixed = [];          // colisores parados (laços)

  for (const e of ir.edges) {
    const re = routed.get(e.id);
    if (!re || !re.points || re.points.length < 2) continue;
    const loop = e.source === e.target;
    let pts = re.points.map((p) => ({ x: p.x, y: p.y }));
    // Ortogonal de 2 pontos (nós alinhados): vira Z, para cada ponta ter a
    // sua perna e poder deslizar sem entortar a outra.
    if (orthogonal && !re.kind && pts.length === 2 && !loop) {
      const [A, B] = pts;
      const vertical = Math.abs(B.y - A.y) >= Math.abs(B.x - A.x);
      // a dobra fica no meio, ou sob o texto da aresta
      const { x, y } = re.via || { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
      pts = vertical ? [A, { x: A.x, y }, { x: B.x, y }, B] : [A, { x, y: A.y }, { x, y: B.y }, B];
    }
    paths.set(e.id, pts);
    const k = scaleOf(e);
    const thickness = (e.thickness ?? DEFAULT_THICKNESS) * k;
    for (const which of ['start', 'end']) {
      const id = which === 'start' ? e.source : e.target;
      const rect = rects.get(id);
      if (!rect) continue;
      const prm = endpointParams(opts.routerOpts, routerId, e.ends && e.ends[which]);
      const r = (prm.size * ARROW_PER_THICKNESS * thickness) / 2;
      const end = { e, which, id, rect, prm, r, kind: re.kind, per: null, s: 0 };
      if (loop) {
        const n = pts.length;
        const P = which === 'start' ? pts[0] : pts[n - 1];
        const R = which === 'start' ? pts[1] : pts[n - 2];
        const d = unit(R.x - P.x, R.y - P.y) || { x: 0, y: -1 };
        if (prm.collide) fixed.push({ x: P.x + d.x * r, y: P.y + d.y * r, r, id, e });
        continue;
      }
      end.per = perOf(id);
      // contorno degenerado (caixa sem área): a ponta fica onde o roteador pôs
      if (!(end.per.length > EPS)) continue;
      const n = pts.length;
      const idx = which === 'start' ? 0 : n - 1;
      const nbr = which === 'start' ? 1 : n - 2;
      let P = pts[idx];
      const sh = shapeOf(id);
      if (sh) P = touchOutline(sh.shape, sh.sides, rect, pts[nbr], pts[idx]) || P;
      end.s = end.per.nearest(P);
      // A menos de meia seta do vértice, pousa nele: ao lado, por uma fração de
      // unidade de desalinho, a seta entortaria para a normal do lado.
      const tip = sh && end.per.corners.find((c) => end.per.dist(c.s, end.s) < r);
      if (tip) end.s = tip.s;
      end.s0 = end.s;
      end.P0 = end.per.at(end.s);
      ends.push(end);
    }
  }

  const byEdge = new Map();
  for (const E of ends) {
    if (!byEdge.has(E.e.id)) byEdge.set(E.e.id, {});
    byEdge.get(E.e.id)[E.which] = E;
  }
  // O vizinho da ponta na rota: a outra ponta (reta de 2 pontos), o ponto de
  // controle (curva) ou o ponto seguinte da polilinha.
  const neighbour = (E) => {
    const pts = paths.get(E.e.id);
    const n = pts.length;
    const other = byEdge.get(E.e.id)[E.which === 'start' ? 'end' : 'start'];
    if (n === 2 && other) return pointOf(other);
    return E.which === 'start' ? pts[1] : pts[n - 2];
  };
  const pointOf = (E) => E.per.at(E.s);
  const rigid = (E) => orthogonal && E.prm.mode === 'rigid';
  // Num retângulo, a perna ortogonal só chega de frente numa face: virar a
  // quina deslizando deixaria a seta de lado, sob o próprio nó.
  const keepsFace = (E) => rigid(E) || (orthogonal && !E.kind && !shapeOf(E.id));
  const maxAngle = (E) => (Math.min(90, Math.max(0, E.prm.angle)) * Math.PI) / 180;

  // A normal em s, para uma perna na direção u: a do lado; numa quina, o eixo
  // dela, a não ser que a perna já caiba na normal de um dos dois lados. Quem
  // fica na sua face usa a normal dela até a ponta.
  const normalAt = (E, s, u) => {
    const c = keepsFace(E) ? null : E.per.cornerAt(s);
    const n = c ? (u && c.sides.find((g) => angleBetween({ x: g.nx, y: g.ny }, u) <= maxAngle(E) + 1e-6)) || c
      : E.per.at(keepsFace(E) ? E.s0 : s);
    return { x: n.nx, y: n.ny };
  };
  // Direção em que a ponta sai do contorno (para fora), no ponto s.
  function dirAt(E, s) {
    const at = E.per.at(s);
    const R = neighbour(E);
    const u = unit(R.x - at.x, R.y - at.y);
    const n = normalAt(E, s, u);
    if (!u) return n;
    if (rigid(E)) return Math.abs(u.x) >= Math.abs(u.y) ? { x: Math.sign(u.x), y: 0 } : { x: 0, y: Math.sign(u.y) };
    return clampToward(n, u, maxAngle(E));
  }
  const fits = (E, s) => {
    const at = E.per.at(s);
    const R = neighbour(E);
    const u = unit(R.x - at.x, R.y - at.y);
    return !u || angleBetween(normalAt(E, s, u), u) <= maxAngle(E) + 1e-6;
  };

  // ---- 1. reto: a ponta desliza até a reta caber no ângulo ----
  // Busca conjunta: para cada lugar da ponta de saída (amostras pelo
  // contorno), o lugar exato da de chegada em que a reta fica dentro do
  // ângulo dela (bestOn); vale o par que cabe nas duas e anda menos.
  if (routerId === 'straight' && opts.slide !== false) {
    for (const ee of byEdge.values()) {
      const A = ee.start, B = ee.end;
      if (!A || !B || paths.get(A.e.id).length !== 2) continue;
      if (fits(A, A.s) && fits(B, B.s)) continue;
      const tA = maxAngle(A), tB = maxAngle(B);
      let best = null;
      const step = Math.max(A.r / 2, A.per.length / 512);
      // as quinas das duas e, em A, de onde se chega reto a cada quina de B
      const samples = [A.s, ...A.per.corners.map((c) => c.s), ...B.per.corners.map((c) => bestOn(A.per, c, tA, A.s)).filter((s) => s != null)];
      for (let s = 0; s < A.per.length; s += step) samples.push(s);
      for (const sA of samples) {
        const PA = A.per.at(sA);
        const sB = bestOn(B.per, PA, tB, B.s);
        if (sB == null) continue;
        const PB = B.per.at(sB);
        const u = unit(PB.x - PA.x, PB.y - PA.y);
        if (!u || angleBetween(normalAt(A, sA, u), u) > tA + 1e-6) continue;
        const cost = A.per.dist(sA, A.s0) + B.per.dist(sB, B.s0);
        if (!best || cost < best.cost - 1e-9) best = { sA, sB, cost };
      }
      if (best) { A.s = best.sA; B.s = best.sB; }
    }
  }
  function sameFace(E, s) {
    const a = E.per.at(E.s0), b = E.per.at(s);
    return Math.abs(a.nx - b.nx) < 1e-6 && Math.abs(a.ny - b.ny) < 1e-6;
  }

  // ---- 2. colisores: a ponta desliza para se livrar ----
  const center = (E, s) => {
    const at = E.per.at(s), d = dirAt(E, s);
    return { x: at.x + d.x * E.r, y: at.y + d.y * E.r };
  };
  const colliding = opts.slide === false ? [] : ends.filter((E) => E.prm.collide);
  if (colliding.length) {
    // grade uniforme: colisores por célula do centro; nós por célula coberta
    let rMax = 0;
    for (const E of colliding) rMax = Math.max(rMax, E.r);
    for (const f of fixed) rMax = Math.max(rMax, f.r);
    const cell = Math.max(2 * rMax, 1);
    const key = (i, j) => i * 73856093 ^ j * 19349663;
    // nós numa grade própria, de célula do tamanho típico de um nó (a mediana
    // do lado menor): um container grande cobre poucas células
    const sides = [];
    for (const r of rects.values()) { const m = Math.min(r.width, r.height); if (m > EPS) sides.push(m); }
    sides.sort((a, b) => a - b);
    const nodeCell = Math.max(cell, sides.length ? sides[sides.length >> 1] : cell);
    const nodeGrid = new Map();
    for (const [id, rect] of rects) {
      const i0 = Math.floor(rect.x / nodeCell), i1 = Math.floor((rect.x + rect.width) / nodeCell);
      const j0 = Math.floor(rect.y / nodeCell), j1 = Math.floor((rect.y + rect.height) / nodeCell);
      if (!((i1 - i0 + 1) * (j1 - j0 + 1) <= 1 << 16)) continue; // caixa inválida ou absurda
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const k = key(i, j);
        if (!nodeGrid.has(k)) nodeGrid.set(k, []);
        nodeGrid.get(k).push([id, rect]);
      }
    }
    const circGrid = new Map();
    const cellOf = (c) => key(Math.floor(c.x / cell), Math.floor(c.y / cell));
    const put = (item, c) => { const k = cellOf(c); if (!circGrid.has(k)) circGrid.set(k, new Set()); circGrid.get(k).add(item); };
    const drop = (item, c) => circGrid.get(cellOf(c))?.delete(item);
    const centers = new Map();
    for (const E of colliding) { const c = center(E, E.s); centers.set(E, c); put(E, c); }
    for (const f of fixed) put(f, f);
    const posOf = (item) => (centers.has(item) ? centers.get(item) : item);
    // círculos: centro a até r + rMax (células vizinhas); nós: as células
    // que o próprio círculo cobre
    const cellsAround = (x, y, reach, fn, size = cell) => {
      const i0 = Math.floor((x - reach) / size), i1 = Math.floor((x + reach) / size);
      const j0 = Math.floor((y - reach) / size), j1 = Math.floor((y + reach) / size);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) fn(key(i, j));
    };
    function cost(E, s) {
      const c = center(E, s);
      let sum = 0;
      cellsAround(c.x, c.y, E.r + rMax, (k) => {
        const list = circGrid.get(k);
        if (!list) return;
        for (const F of list) {
          if (F === E) continue;
          const f = posOf(F);
          const d = Math.hypot(c.x - f.x, c.y - f.y);
          if (d < E.r + F.r) sum += E.r + F.r - d;
        }
      });
      const skip = ancestorsOf(E.id);
      let seenRect = null;
      cellsAround(c.x, c.y, E.r, (k) => {
        const list = nodeGrid.get(k);
        if (!list) return;
        for (const [id, rect] of list) {
          if (id === E.id || skip.has(id)) continue;
          if (seenRect && seenRect.has(id)) continue;
          (seenRect || (seenRect = new Set())).add(id);
          sum += circleRectOverlap(c.x, c.y, E.r, rect);
        }
      }, nodeCell);
      return sum;
    }
    // só volta a olhar uma ponta quando algo perto dela andou
    let active = new Set(colliding);
    for (let it = 0; it < ITERATIONS && active.size; it++) {
      let moved = false;
      const next = new Set();
      const wake = (c) => cellsAround(c.x, c.y, 2 * rMax, (k) => {
        for (const F of circGrid.get(k) || []) if (centers.has(F)) next.add(F);
      });
      for (const E of colliding) {
        if (!active.has(E)) continue;
        const now = cost(E, E.s);
        if (now <= EPS) continue;
        let best = E.s, bestCost = now;
        for (const k of [0.5, 1, 2, 4]) {
          for (const sgn of [1, -1]) {
            const s = E.per.wrap(E.s + sgn * k * E.r);
            if (keepsFace(E) && !sameFace(E, s)) continue;
            const c = cost(E, s) + E.per.dist(s, E.s0) / (100 * E.r);
            if (c < bestCost - EPS) { bestCost = c; best = s; }
          }
        }
        if (best !== E.s) {
          const old = centers.get(E);
          drop(E, old);
          E.s = best;
          const c = center(E, best);
          centers.set(E, c);
          put(E, c);
          moved = true;
          wake(old); wake(c);
        } else next.add(E); // ainda colide: tenta de novo se algo mudar
      }
      if (!moved) break;
      active = next;
    }
  }
  function ancestorsOf(id) {
    let set = ancestorCache.get(id);
    if (set) return set;
    set = new Set();
    let n = nodes.get(id);
    while (n && n.parent && !set.has(n.parent)) { set.add(n.parent); n = nodes.get(n.parent); }
    ancestorCache.set(id, set);
    return set;
  }

  // ---- 3. reescreve as rotas: ponta, ponto de controle ou toco ----
  for (const [id, pts] of paths) {
    const ee = byEdge.get(id);
    if (!ee) { out.set(id, { ...routed.get(id), points: pts }); continue; }
    const re = routed.get(id);
    const finals = {};
    for (const which of ['start', 'end']) {
      const E = ee[which];
      if (!E) continue;
      const at = E.per.at(E.s);
      finals[which] = { E, P: { x: at.x, y: at.y }, d: dirAt(E, E.s) };
    }
    let next = pts.slice();
    const n0 = pts.length;
    // reta de 2 pontos: cada ponta mira a posição final da outra
    if (n0 === 2) {
      if (finals.start) next[0] = finals.start.P;
      if (finals.end) next[1] = finals.end.P;
    }
    // o fim antes do início, para os índices do início não mudarem
    for (const which of ['end', 'start']) {
      const f = finals[which];
      if (!f) continue;
      const { E, P, d } = f;
      const n = next.length;
      const idx = which === 'start' ? 0 : n - 1;
      const nbr = which === 'start' ? 1 : n - 2;
      if (re.kind === 'curve') {
        const c = next[nbr];
        const L = Math.hypot(c.x - next[idx].x, c.y - next[idx].y) || 2 * E.r;
        next[idx] = P;
        next[nbr] = { x: P.x + d.x * L, y: P.y + d.y * L };
        continue;
      }
      if (orthogonal && !re.kind) {
        // perna ortogonal: o vizinho segue a ponta (ou o toco) no eixo da perna
        const axisVertical = Math.abs(next[nbr].x - next[idx].x) < Math.abs(next[nbr].y - next[idx].y);
        const along = rigid(E) || (Math.abs(d.x) < 1e-6 || Math.abs(d.y) < 1e-6);
        const tip = along ? P : { x: P.x + d.x * 2 * E.r, y: P.y + d.y * 2 * E.r };
        const nb = { ...next[nbr] };
        if (axisVertical) nb.x = tip.x; else nb.y = tip.y;
        next[nbr] = nb;
        next[idx] = P;
        if (!along) next.splice(which === 'start' ? 1 : n - 1, 0, tip);
        continue;
      }
      // polilinha (desvio): o 1º ponto depois da ponta é um toco; anda junto, a
      // não ser que seja o texto
      const onText = re.via && next[nbr].x === re.via.x && next[nbr].y === re.via.y;
      if (n0 > 2 && !onText) {
        const P0 = E.P0;
        next[nbr] = { x: next[nbr].x + P.x - P0.x, y: next[nbr].y + P.y - P0.y };
      }
      next[idx] = P;
      // a perna como ficou: cabe no ângulo, ou ganha o toco
      const at = E.per.at(E.s);
      const u = unit(next[nbr].x - P.x, next[nbr].y - P.y);
      const nrm = normalAt(E, E.s, u);
      if (u && angleBetween(nrm, u) > maxAngle(E) + 1e-6) {
        const dd = clampToward(nrm, u, maxAngle(E));
        const Q = { x: P.x + dd.x * 2 * E.r, y: P.y + dd.y * 2 * E.r };
        next.splice(which === 'start' ? 1 : n - 1, 0, Q);
        f.d = dd;
      }
    }
    if (orthogonal && !re.kind) next = straighten(simplifyCollinear(next));
    out.set(id, {
      ...re,
      points: next,
      sourceAnchor: next[0],
      targetAnchor: next[next.length - 1],
      colliders: Object.values(finals).map(({ E, P, d }) => ({ end: E.which, x: P.x + d.x * E.r, y: P.y + d.y * E.r, r: E.r })),
    });
  }
  return out;
}
