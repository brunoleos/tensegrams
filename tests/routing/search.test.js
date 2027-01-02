// A rota mais curta por fora dos obstáculos (spec desvio-de-nos).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { search as find, crosses } from '../../src/routing/search.js';
import { DEFAULT_CONFIG } from '../_util/config.js';
import { straighten } from '../../src/routing/polyline.js';
import { enters } from '../_util/routes.js';

const P = (x, y, dir = null, cost = 0) => ({ at: { x, y }, dir, cost });
const B = (x, y, width, height) => ({ x, y, width, height });
const TURN = DEFAULT_CONFIG.cost.turn, search = (mode, from, to, obs, how) => find(mode, from, to, obs, { turn: TURN, seen: DEFAULT_CONFIG.view.seen, ...how });
const one = (mode, from, to, obs) => search(mode, [from].flat(), [to].flat(), obs)[0] || null;
const price = (path, manhattan) => path.slice(1).reduce((s, q, i) => s + (manhattan ? Math.abs(q.x - path[i].x) + Math.abs(q.y - path[i].y) : Math.hypot(q.x - path[i].x, q.y - path[i].y)), 0);

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const scene = (seed) => { const r = rng(seed); return Array.from({ length: 8 }, () => B(Math.round(r() * 900) + 50, Math.round(r() * 600) - 300, 20 + Math.round(r() * 120), 20 + Math.round(r() * 200))); };

// Referências independentes, por força bruta. Na grade, o menor custo, com a dobra
// contada. Em qualquer direção, o custo da rota de menor comprimento: dobrar no
// canto de quem não está no caminho pode até custar menos, mas a busca não o faz.
function bestGrid(S, T, obs) {
  const xs = [...new Set([S.x, T.x, ...obs.flatMap((o) => [o.x, o.x + o.width])])].sort((a, b) => a - b);
  const ys = [...new Set([S.y, T.y, ...obs.flatMap((o) => [o.y, o.y + o.height])])].sort((a, b) => a - b);
  const blocked = (x, y) => obs.some((o) => x > o.x && x < o.x + o.width && y > o.y && y < o.y + o.height);
  const g = new Map(), key = (i, j, d) => `${i},${j},${d}`, todo = [[xs.indexOf(S.x), ys.indexOf(S.y), 4, 0]];
  let best = Infinity;
  while (todo.length) {
    const [i, j, d, c] = todo.shift();
    if (c >= (g.get(key(i, j, d)) ?? Infinity) || c >= best) continue;
    g.set(key(i, j, d), c);
    if (xs[i] === T.x && ys[j] === T.y) { best = c; continue; }
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy], e) => {
      const u = i + dx, v = j + dy;
      if (u < 0 || v < 0 || u >= xs.length || v >= ys.length || blocked((xs[i] + xs[u]) / 2, (ys[j] + ys[v]) / 2)) return;
      todo.push([u, v, e, c + Math.abs(xs[u] - xs[i]) + Math.abs(ys[v] - ys[j]) + (d !== 4 && d !== e ? TURN : 0)]);
    });
  }
  return best;
}
function shortestFree(S, T, obs) {
  const V = [S, T, ...obs.flatMap((o) => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => ({ x: o.x + a * o.width, y: o.y + b * o.height })))];
  const g = V.map((_, i) => (i ? Infinity : 0)), hops = V.map(() => 0);
  for (let k = 0; k < V.length; k++) {
    let any = false;
    V.forEach((p, i) => V.forEach((q, j) => {
      const c = g[i] + Math.hypot(p.x - q.x, p.y - q.y);
      if (i !== j && i !== 1 && c < g[j] - 1e-9 && !obs.some((o) => crosses([p, q], o))) { g[j] = c; hops[j] = hops[i] + 1; any = true; }
    }));
    if (!any) break;
  }
  return g[1] + TURN * hops[1];
}

describe('manhattan', () => {
  test('sem obstáculo, uma dobra só; contorna pelo lado mais curto', () => {
    assert.equal(one('manhattan', P(0, 0), P(100, 100), []).path.length, 3);
    const { path } = one('manhattan', P(0, 0), P(200, 0), [B(80, -20, 40, 120)]);
    assert.equal(price(path, true), 200 + 2 * 20);
  });
  test('20 cenas ao acaso: custo igual ao da força bruta, só na horizontal e na vertical, sem atravessar ninguém', () => {
    let routed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const obs = scene(seed), best = bestGrid({ x: 0, y: 0 }, { x: 1000, y: 0 }, obs), r = one('manhattan', P(0, 0), P(1000, 0), obs);
      if (best === Infinity) { assert.equal(r, null, `cena ${seed}`); continue; }
      routed++;
      assert.ok(Math.abs(r.cost - best) < 1e-6, `cena ${seed}: ${r.cost} contra ${best}`);
      assert.ok(r.path.slice(1).every((q, i) => q.x === r.path[i].x || q.y === r.path[i].y), JSON.stringify(r.path));
      for (const o of obs) assert.equal(enters(r.path, o), false, `cena ${seed}`);
    }
    assert.ok(routed >= 15, `${routed} com rota`);
  });
  test('uma dobra vale uma linha de texto: dobrar para poupar menos que isso não compensa', () => {
    const down = P(0, 0, 2), ahead = P(0, 115, 3), side = P(-10, 100, 0), nearer = P(-10, 80, 0);
    assert.equal(one('manhattan', down, [ahead, side], []).to, ahead, 'uma reta de 115 contra 110 com uma dobra');
    assert.equal(one('manhattan', down, [ahead, nearer], []).to, nearer, 'contra 90 com uma dobra');
  });
});

describe('em qualquer direção', () => {
  test('voltar sobre o toco custa: compensa encurtá-lo', () => {
    // as duas saem para a esquerda; da de 48, a linha teria de voltar para contornar o canto do obstáculo
    const d = { x: -1, y: 0 }, full = { at: { x: 48, y: 0 }, d, dir: 1 }, short = { at: { x: 80, y: 0 }, d, dir: 1, cost: 32 };
    assert.equal(one('straight', [full, short], P(56, -120), [B(0, -100, 55, 99)]).from, short);
  });
  test('sem obstáculo, uma reta; com um no meio, dobra rente ao canto dele', () => {
    assert.deepEqual(one('straight', P(0, 0), P(200, 70), []).path, [{ x: 0, y: 0 }, { x: 200, y: 70 }]);
    assert.deepEqual(one('straight', P(0, 0), P(200, 0), [B(80, -100, 40, 120)]).path, [{ x: 0, y: 0 }, { x: 80, y: 20 }, { x: 120, y: 20 }, { x: 200, y: 0 }]);
  });
  test('20 cenas ao acaso: não custa mais que a mais curta de todas, sem atravessar ninguém', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const obs = scene(seed), best = shortestFree({ x: 0, y: 0 }, { x: 1000, y: 0 }, obs), r = one('straight', P(0, 0), P(1000, 0), obs);
      if (best === Infinity) { assert.equal(r, null, `cena ${seed}`); continue; }
      assert.ok(r.cost <= best + 1e-6, `cena ${seed}: ${r.cost} contra ${best}`);
      for (const o of obs) assert.equal(enters(r.path, o), false, `cena ${seed}`);
    }
  });
});

test('straighten: anda o trecho que não termina numa ponta; o degrau que se vê fica', () => {
  const L = (...xy) => xy.map(([x, y]) => ({ x, y }));
  assert.deepEqual(straighten(L([0, 0], [0, 50], [40, 50], [40, 50.3], [90, 50.3], [90, 90]), 0.5), L([0, 0], [0, 50.3], [40, 50.3], [90, 50.3], [90, 90]));
  assert.deepEqual(straighten(L([0, 0], [40, 0], [40, 0.3], [90, 0.3], [90, 90]), 0.5), L([0, 0], [40, 0], [90, 0], [90, 90]));
  const seen = L([0, 0], [40, 0], [40, 5], [90, 5], [90, 90]);
  assert.deepEqual(straighten(seen, 0.5), seen);
});

describe('várias pontas', () => {
  test('dois tocos que passam um do outro ainda têm caminho, sem gancho', () => {
    const r = one('manhattan', P(103, -165, 1), P(105, 2, 0), []);
    assert.ok(r, 'há caminho');
    assert.ok(Math.abs(r.path.at(-1).x - r.path.at(-2).x) < 1e-6, JSON.stringify(r.path));
  });
  test('a linha não volta sobre si: nenhuma chega ao fim do toco vindo de dentro dele', () => {
    // O toco sai de (200, 0) para a esquerda até (170, 0), e a parede obriga a descer
    // entre os dois: chegar por ali seria andar o toco duas vezes.
    const goal = P(170, 0, 1), r = one('manhattan', P(180, -100, 2), goal, [B(0, -90, 168, 60)]);
    const [a, b] = r.path.slice(-2);
    assert.ok(!(Math.abs(a.y - b.y) < 1e-6 && a.x > b.x), JSON.stringify(r.path));
  });
  for (const mode of ['manhattan', 'straight']) {
    test(`${mode}: a melhor entre as partidas e chegadas, contando o custo de usar cada uma`, () => {
      const near = P(0, 0), far = P(0, 300), a = P(100, 0), b = P(100, 310);
      assert.deepEqual([one(mode, [near, far], [a, b], []).from, one(mode, [near, far], [a, b], []).to], [near, a]);
      assert.equal(one(mode, [P(0, 0, null, 50), far], [a, b], []).from, far);
    });
    test(`${mode}: com all, a melhor rota até cada chegada`, () => {
      const goals = [P(100, 0), P(0, 100), P(100, 100)], found = search(mode, [P(0, 0)], goals, [], { all: true });
      assert.deepEqual(new Set(found.map((r) => r.to)), new Set(goals));
    });
    test(`${mode}: ponta dentro de um obstáculo não serve; na borda dele, sim`, () => {
      assert.equal(one(mode, P(0, 0), P(200, 0), [B(-10, -10, 100, 100)]), null);
      assert.ok(one(mode, P(90, 0), P(200, 0), [B(-10, -10, 100, 100)]));
      // a mesma borda, calculada por outra conta, difere na última casa
      const text = B(-133.1, -575.4, 21, 14), gap = 3.8, exit = P(-122.6, text.y + 7 + (7 + gap), 2);
      const wall = B(text.x - gap, text.y - gap, 21 + 2 * gap, 14 + 2 * gap);
      assert.notEqual(wall.y + wall.height, exit.at.y);
      const above = P(-122.6, wall.y - 1, 3), found = search(mode, [P(-122.6, -500, 3)], [exit, above], [wall], { all: true });
      assert.equal(found.find((r) => r.to === exit).path.length, 2, 'há outra chegada, do outro lado do texto');
    });
  }
});
