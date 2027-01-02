// Busca do caminho mais curto entre os fins de dois tocos, por fora dos obstáculos
// (retângulos já com a folga). Duas buscas, conforme o modo (spec desvio-de-nos):
//
//   gridSearch  só trechos horizontais e verticais: A* na grade de Hanan, feita
//               das bordas dos obstáculos, que contém sempre uma rota ótima.
//   freeSearch  trechos em qualquer direção: Dijkstra no grafo de visibilidade,
//               em que se passa rente aos cantos dos obstáculos.
//
// As duas recebem várias partidas e várias chegadas, [{ at: {x, y}, dir }], e
// devolvem a melhor rota entre elas, ou, com `all`, a melhor até cada chegada;
// `turn` é quanto custa uma dobra, e `seen`, o menor degrau que se vê (uma linha não o faz):
// [{ from, to, path, cost }]. `dir` (0 = +x, 1 = -x, 2 = +y, 3 = -y, null) é a
// direção do toco, para contar a dobra junto dele; `cost`, quanto custa usar
// aquela ponta, antes de andar.
//
// `search` as chama com poucos obstáculos e acrescenta os que a rota atravessa,
// até ela ficar limpa: se a rota mais curta entre alguns obstáculos não passa por
// nenhum dos outros, é a mais curta entre todos.
//
// Módulo puro.

import { simplify, straighten } from './polyline.js';
import { NEAR, round } from '../rounding.js';

export function search(mode, starts, goals, boxes, { all = false, turn, seen }) {
  // Coordenadas que deviam ser iguais (o fim de um toco e a borda da folga de onde
  // ele sai) diferem na última casa, e a ponta cairia dentro do obstáculo.
  const even = (list) => list.map((q) => ({ of: q, at: { x: round(q.at.x), y: round(q.at.y) }, dir: q.dir, d: q.d, cost: q.cost || 0 }));
  const from = even(starts), to = even(goals);
  const obstacles = boxes.map((o) => { const x = round(o.x), y = round(o.y), x1 = round(o.x + o.width), y1 = round(o.y + o.height); return { x, y, x1, y1, width: x1 - x, height: y1 - y }; });
  return routes(mode === 'manhattan' ? gridSearch : freeSearch, from, to, obstacles, { all, turn, seen }).map((r) => ({ ...r, from: r.from.of, to: r.to.of }));
}

function routes(run, from, to, obstacles, how) {
  // Uma ponta dentro de um obstáculo não serve, e isso não depende da rota.
  const free = (q) => !obstacles.some((o) => inside(q.at, o));
  const A = from.filter(free), B = to.filter(free);
  if (!A.length || !B.length) return [];
  const used = new Set();
  for (;;) {
    const found = run(A, B, [...used].map((i) => obstacles[i]), how);
    if (!found.length) return found; // mais obstáculos não abrem caminho
    let added = false;
    obstacles.forEach((o, i) => {
      if (!used.has(i) && found.some((r) => crosses(r.path, o))) { used.add(i); added = true; }
    });
    if (!added) return found;
  }
}

const inside = (p, o) => p.x > o.x + NEAR && p.x < o.x1 - NEAR && p.y > o.y + NEAR && p.y < o.y1 - NEAR;

// Algum trecho da linha passa pelo INTERIOR do retângulo? (Tocar a borda pode.)
export function crosses(line, r) {
  for (let i = 1; i < line.length; i++) if (segmentHits(line[i - 1], line[i], r)) return true;
  return false;
}

// Liang–Barsky contra o interior do retângulo.
export function segmentHits(s, e, r) {
  const x0 = r.x + NEAR, y0 = r.y + NEAR, x1 = r.x + r.width - NEAR, y1 = r.y + r.height - NEAR;
  if ((s.x <= x0 && e.x <= x0) || (s.x >= x1 && e.x >= x1) || (s.y <= y0 && e.y <= y0) || (s.y >= y1 && e.y >= y1)) return false;
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[s.x, e.x - s.x, x0, x1], [s.y, e.y - s.y, y0, y1]]) {
    if (d === 0) { if (p < lo || p > hi) return false; continue; }
    const a = (lo - p) / d, b = (hi - p) / d;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    if (t0 > t1) return false;
  }
  return true;
}

// ---- qualquer direção ------------------------------------------------

// Sair do toco (ou chegar nele) para o lado custa uma dobra; voltando sobre ele, duas.
const bend = (d, p, q) => { const l = Math.hypot(q.x - p.x, q.y - p.y); return d && l > NEAR ? 1 - (d.x * (q.x - p.x) + d.y * (q.y - p.y)) / l : 0; };

function freeSearch(from, to, obstacles, { all, turn }) {
  const V = [...from.map((q) => q.at), ...to.map((q) => q.at)];
  for (const o of obstacles) {
    for (const p of [{ x: o.x, y: o.y }, { x: o.x1, y: o.y }, { x: o.x1, y: o.y1 }, { x: o.x, y: o.y1 }]) {
      if (!obstacles.some((q) => inside(p, q))) V.push(p);
    }
  }
  const N = V.length, first = from.length, last = first + to.length;
  const g = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  for (let i = 0; i < first; i++) g[i] = from[i].cost;
  const found = [];
  for (;;) {
    let u = -1;
    for (let i = 0; i < N; i++) if (!done[i] && g[i] < Infinity && (u < 0 || g[i] < g[u])) u = i;
    if (u < 0) break;
    done[u] = 1;
    if (u >= first && u < last) {
      const path = [];
      let c = u;
      for (;; c = prev[c]) { path.push(V[c]); if (prev[c] < 0) break; }
      found.push({ from: from[c], to: to[u - first], cost: g[u], path: simplify(path.reverse()) });
      if (!all || found.length === to.length) break;
      continue; // uma chegada não é passagem
    }
    for (let v = first; v < N; v++) {
      if (done[v]) continue;
      const cost = g[u] + Math.hypot(V[v].x - V[u].x, V[v].y - V[u].y) + turn * (1 + (u < first ? bend(from[u].d, V[u], V[v]) : 0) + (v < last ? bend(to[v - first].d, V[v], V[u]) : 0)) + (v < last ? to[v - first].cost : 0);
      if (cost < g[v] && !obstacles.some((o) => segmentHits(V[u], V[v], o))) { g[v] = cost; prev[v] = u; }
    }
  }
  return found;
}

// ---- horizontal e vertical -------------------------------------------

const STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// Os estados de uma célula: as quatro direções e a partida sem direção, a última.
const FREE = STEP.length, STATES = FREE + 1;

// A grade é o produto das bordas dos obstáculos com as pontas. O estado é (célula,
// direção de chegada): sem a direção, a rota com menos dobras se perderia.
function gridSearch(from, to, obstacles, { all, turn, seen }) {
  // As pontas entram com o meio entre a primeira partida e a primeira chegada: sem voltar
  // sobre si, duas pontas de frente uma para a outra só se ligam virando entre elas.
  const sorted = (arr) => Float64Array.from(new Set(arr)).sort();
  const lines = (k, k1) => sorted([...[...from, ...to].map((q) => q.at[k]), round((from[0].at[k] + to[0].at[k]) / 2), ...obstacles.flatMap((o) => [o[k], o[k1]])]);
  const xs = lines('x', 'x1'), ys = lines('y', 'y1');
  const nx = xs.length, ny = ys.length;
  const index = (arr, v) => { let a = 0, b = arr.length; while (a < b) { const m = (a + b) >> 1; if (arr[m] < v) a = m + 1; else b = m; } return a; };

  // Trechos bloqueados: entre dois vizinhos da grade, o que passa pelo interior de
  // um obstáculo. blockedX: de x a x+1 na linha y; blockedY: de y a y+1 na coluna x.
  const blockedX = new Uint8Array(nx * ny), blockedY = new Uint8Array(nx * ny);
  for (const o of obstacles) {
    const x0 = index(xs, o.x), x1 = index(xs, o.x1), y0 = index(ys, o.y), y1 = index(ys, o.y1);
    for (let y = y0 + 1; y < y1; y++) for (let x = x0; x < x1; x++) blockedX[y * nx + x] = 1;
    for (let x = x0 + 1; x < x1; x++) for (let y = y0; y < y1; y++) blockedY[y * nx + x] = 1;
  }
  const cellOf = (p) => index(ys, p.y) * nx + index(xs, p.x);

  const N = nx * ny * STATES, g = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const origin = new Map(), goals = new Map();
  for (const q of to) { const c = cellOf(q.at); if (!goals.has(c)) goals.set(c, []); goals.get(c).push(q); }
  // Com todas as chegadas pedidas, busca sem direção preferida (Dijkstra).
  const far = (c) => {
    if (all) return 0;
    let m = Infinity;
    for (const q of to) m = Math.min(m, Math.abs(xs[c % nx] - q.at.x) + Math.abs(ys[(c / nx) | 0] - q.at.y));
    return m;
  };
  const heap = new MinHeap();
  for (const q of from) {
    const c = cellOf(q.at), u = c * STATES + (q.dir ?? FREE);
    if (g[u] <= q.cost) continue;
    g[u] = q.cost; origin.set(u, q);
    heap.push(q.cost + far(c), u);
  }
  const found = new Map();   // chegada → { cost, state }
  const best = () => Math.min(Infinity, ...[...found.values()].map((f) => f.cost));
  while (heap.size) {
    const key = heap.topKey, u = heap.pop();
    if (closed[u]) continue;
    if (found.size && key >= (all ? (found.size === to.length ? Math.max(...[...found.values()].map((f) => f.cost)) : Infinity) : best())) break;
    closed[u] = 1;
    const c = (u / STATES) | 0, d0 = u % STATES, x = c % nx, y = (c / nx) | 0;
    for (const q of goals.get(c) || []) {
      // a linha não volta sobre si; chegar de lado custa mais uma dobra
      if (q.dir !== null && d0 === q.dir) continue;
      const cost = g[u] + q.cost + (q.dir !== null && d0 !== FREE && d0 !== (q.dir ^ 1) ? turn : 0);
      if (cost < (found.get(q)?.cost ?? Infinity)) found.set(q, { cost, state: u });
    }
    for (let d = 0; d < FREE; d++) {
      if (d0 !== FREE && d === (d0 ^ 1)) continue; // meia-volta
      const vx = x + STEP[d][0], vy = y + STEP[d][1];
      if (vx < 0 || vx >= nx || vy < 0 || vy >= ny) continue;
      if (d < 2 ? blockedX[y * nx + Math.min(x, vx)] : blockedY[Math.min(y, vy) * nx + x]) continue;
      const v = (vy * nx + vx) * STATES + d;
      if (closed[v]) continue;
      const cost = g[u] + Math.abs(xs[vx] - xs[x]) + Math.abs(ys[vy] - ys[y]) + (d0 !== FREE && d0 !== d ? turn : 0);
      if (cost < g[v]) { g[v] = cost; prev[v] = u; heap.push(cost + far(vy * nx + vx), v); }
    }
  }
  const list = [...found].map(([q, { cost, state }]) => {
    const path = [];
    let u = state;
    for (;; u = prev[u]) { const c = (u / STATES) | 0; path.push({ x: xs[c % nx], y: ys[(c / nx) | 0] }); if (prev[u] < 0) break; }
    return { from: origin.get(u), to: q, cost, path: simplify(straighten(path.reverse(), seen)) };
  });
  return all ? list : list.sort((p, q) => p.cost - q.cost).slice(0, 1);
}

// ---- fila de prioridade ----------------------------------------------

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
