// Linhas no mesmo corredor (spec arestas): trechos paralelos que se sobreporiam
// ficam lado a lado, como os nós, que também não se cobrem. Vem depois da rota e só
// move trechos do meio: o primeiro e o último ficam na ponta, que não anda.
//
//   1. a ordem entre dois trechos juntos é a do lado para onde cada linha sai, para
//      elas não se cruzarem por causa da separação;
//   2. cada par se afasta até a distância pedida, metade cada um, sem passar da
//      folga dos nós ao lado; onde não cabe, a distância diminui.
//
// A parede de um container aberto conta como uma linha que não anda: as outras não correm
// em cima dela.
//
// lines:  [{ id, points, k, gap, least, text }]   gap: distância pedida; least: o menor toco
//                                                 de cada ponta; text: a caixa por onde
//                                                 a linha passa, se o seu texto tem lugar certo
// bodies: (line) → [{ rect, pad }]          o que os trechos dela não invadem
// walls:  [pontos]                          as paredes dos containers abertos
// lanes, seen: o bloco da config, e a menor diferença que se vê
// → Map<id, points>

import { POINT } from '../rounding.js';

export function separate(lines, bodies, { lanes, router: { textMiddle }, view: { seen } }, walls = [], tight = null) {
  const how = { ...lanes, textMiddle, seen };
  const routes = [...lines, ...walls.map((points, i) => ({ id: `parede ${i}`, points, wall: true, of: points.of }))].map((l) => ({ ...l, was: l.points, points: l.points.map((p) => ({ ...p })) }));
  const order = new Map();
  // Afastar os trechos de um eixo estica os do outro: duas vezes cada um.
  for (const axis of ['y', 'x', 'y', 'x']) spreadAxis(routes, axis, bodies, order, how);
  if (tight) for (const axis of ['y', 'x']) tight.push(...narrow(pairsOf(routes, axis, bodies, order, how), axis, bodies, how));
  return new Map(routes.filter((l) => !l.wall).map((l) => [l.id, l.points]));
}

function spreadAxis(routes, c, bodies, order, how) {
  for (const group of groupsOf(pairsOf(routes, c, bodies, order, how).pairs)) settle(group, c, c === 'y' ? 'x' : 'y', bodies, how);
}

// Os pares de trechos do eixo que têm de guardar distância um do outro, na ordem em que ficam.
function pairsOf(routes, c, bodies, order, how) {
  const t = c === 'y' ? 'x' : 'y', segments = [];
  for (const l of routes) {
    const last = l.points.length - 2;
    for (let i = 0; i <= last; i++) {
      const p = l.points[i], q = l.points[i + 1];
      if (Math.abs(p[c] - q[c]) > how.seen || Math.abs(p[t] - q[t]) <= how.seen) continue;
      segments.push({ l, i, at: (p[c] + q[c]) / 2, from: Math.min(p[t], q[t]), to: Math.max(p[t], q[t]), fixed: l.wall || i === 0 || i === last || !square(l.points, i, t, how.seen) });
    }
  }
  const pairs = [];
  segments.forEach((g, n) => {
    for (const h of segments.slice(n + 1)) {
      if (g.l === h.l || (g.fixed && h.fixed)) continue;
      // da parede, a linha guarda a distância que ela mesma pede
      const [p, q] = g.l.wall ? [h.l, h.l] : h.l.wall ? [g.l, g.l] : [g.l, h.l], need = (p.gap + q.gap) / 2;
      if (Math.min(g.to, h.to) - Math.max(g.from, h.from) < how.together * Math.min(p.k, q.k)) continue;
      // Quem está longe entra também: outro trecho pode empurrar um dos dois até lá.
      if (!(need > 0) || Math.abs(g.at - h.at) > how.window * need) continue;
      pairs.push(before(g, h, c, t, order, how.over, (s) => room(s, c, t, bodies(s.l), how.textMiddle)) ? { g, h, need } : { g: h, h: g, need });
    }
  });
  return { segments, ...inLine(pairs) };
}

// Três trechos podem pedir uma volta: o primeiro antes do segundo, o segundo antes do
// terceiro, e este antes do primeiro. Ficam numa fila só: sai quem tem menos gente antes dele.
function inLine(pairs) {
  const before = new Map(), rank = new Map();
  for (const { g, h } of pairs) { if (!before.has(g)) before.set(g, new Set()); if (!before.has(h)) before.set(h, new Set()); before.get(h).add(g); }
  while (before.size) {
    const [next] = [...before].reduce((m, x) => (x[1].size < m[1].size || (x[1].size === m[1].size && x[0].at < m[0].at - POINT) ? x : m));
    rank.set(next, rank.size); before.delete(next);
    for (const rest of before.values()) rest.delete(next);
  }
  return { rank, pairs: pairs.map(({ g, h, need }) => (rank.get(g) < rank.get(h) ? { g, h, need } : { g: h, h: g, need })) };
}

// Os dois vizinhos do trecho são perpendiculares a ele? Mover um trecho junto de um
// toco inclinado mudaria a direção em que a ponta chega.
const square = (P, i, t, seen) => Math.abs(P[i - 1][t] - P[i][t]) <= seen && Math.abs(P[i + 1][t] - P[i + 2][t]) <= seen;

// Trechos ligados por algum par, direta ou indiretamente, se resolvem juntos.
function groupsOf(pairs) {
  const root = new Map(), find = (s) => { while (root.has(s) && root.get(s) !== s) s = root.get(s); return s; };
  for (const { g, h } of pairs) root.set(find(g), find(h));
  const groups = new Map();
  for (const p of pairs) { const r = find(p.g); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(p); }
  return groups.values();
}

function settle(pairs, c, t, bodies, how) {
  if (!pairs.some(({ g, h, need }) => h.at - g.at < need - POINT)) return;
  const all = [...new Set(pairs.flatMap(({ g, h }) => [g, h]))];
  for (const s of all) { s.now = s.at; [s.lo, s.hi] = s.fixed ? [s.at, s.at] : room(s, c, t, bodies(s.l), how.textMiddle); }
  const missing = (p) => p.need - (p.h.now - p.g.now);
  for (let round = 0; round < how.rounds; round++) {
    for (let n = 0, moved = true; n < how.passes && moved; n++) {
      moved = false;
      for (const p of pairs) {
        const { g, h } = p, miss = missing(p);
        if (miss <= POINT) continue;
        // quem está no limite não anda, e o outro anda por ele
        const back = Math.min(g.now - g.lo, Math.max(miss / 2, miss - (h.hi - h.now))), ahead = Math.min(h.hi - h.now, miss - back);
        g.now -= back; h.now += ahead;
        moved ||= back + ahead > POINT;
      }
    }
    // Onde não cabe, aperta-se aquele par, e quem espreme o mesmo trecho pelo outro lado.
    const tight = pairs.filter((p) => missing(p) > how.seen);
    if (!tight.length) break;
    const stuck = new Set(tight.flatMap(({ g, h }) => [g, h]).filter((s) => !s.fixed));
    for (const p of pairs) if (missing(p) > how.seen || (missing(p) > -how.seen && (stuck.has(p.g) || stuck.has(p.h)))) p.need *= how.shrink;
  }
  for (const s of all) if (s.now !== s.at) s.l.points[s.i][c] = s.l.points[s.i + 1][c] = s.now;
}

// Os corredores por onde passam trechos, e onde eles não cabem à distância que pedem: [{ edge, c, pairs }], com o eixo `c` e, para
// quem aperta de um lado e do outro, quanto falta entre os dois, ou sobra (negativo), se não é muito: [{ lo, hi, lack }].
function narrow({ segments, pairs, rank }, c, bodies, how) {
  const t = c === 'y' ? 'x' : 'y', out = [], name = (by) => by.text ?? by.node ?? by.wall;
  const all = [...segments].sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0));
  for (const s of all) {
    const by = s.fixed && [{ v: s.at, by: s.l.wall ? { wall: s.l.of } : { node: s.l.of[s.i === 0 ? 0 : 1] } }], { los, his } = by ? { los: by, his: by } : room(s, c, t, bodies(s.l), how.textMiddle, true);
    // quem o empurra, ele mesmo ou os que vêm antes dele, e até onde
    s.push = new Map(); s.line = s.l.wall ? null : s.l.id;
    const add = (v, by) => { if (by && name(by) && v > (s.push.get(name(by))?.v ?? -Infinity)) s.push.set(name(by), { v, by }); };
    for (const x of los) add(x.v, x.by);
    for (const { g, h, need } of pairs) if (h === s) { for (const x of g.push.values()) add(x.v + need, x.by); s.line ??= g.line; }
    const found = [...s.push.values()].flatMap((x) => his.map((y) => ({ lo: x.by, hi: y.by, lack: x.v - y.v }))).filter((x) => x.hi && name(x.hi) && name(x.hi) !== name(x.lo) && x.lack > -how.window * (s.l.gap || 0));
    if (found.length && s.line) out.push({ edge: s.line, c, pairs: found, reach: how.window * (s.l.gap || 0) });
  }
  return out;
}

const within = (p, r) => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

// De onde a onde o trecho pode ir: entre os corpos ao lado, sem encurtar um toco mais que a rota.
// Com `who`, todos os limites, e quem põe cada um: { los, his }, de { v, by }.
function room(s, c, t, bodies, middle, who = false) {
  const size = { x: 'width', y: 'height' };
  let lo = -Infinity, hi = Infinity;
  const los = [], his = [], up = (v, by) => { lo = Math.max(lo, v); los.push({ v, by }); }, down = (v, by) => { hi = Math.min(hi, v); his.push({ v, by }); };
  for (const { rect: r, pad, of, text } of bodies) {
    const by = text ? { text } : { node: of };
    if (s.to <= r[t] - pad || s.from >= r[t] + r[size[t]] + pad) continue;
    const a = r[c] - pad, b = r[c] + r[size[c]] + pad;
    if (b <= s.at) up(b, by);
    else if (a >= s.at) down(a, by);
    // já dentro da folga: só pode sair dela
    else if (s.at - a < b - s.at) down(who ? a : s.at, by);
    else up(who ? b : s.at, by);
  }
  // O trecho que passa pelo texto da linha continua nele, e os outros, fora.
  const box = s.l.text;
  if (box && s.from < box[t] + box[size[t]] && s.to > box[t]) {
    const a = box[c], long = box[size[c]], mid = a + long / 2, turn = [[s.i, s.i - 1], [s.i + 1, s.i + 2]].find(([j]) => within(s.l.points[j], box));
    const across = turn && s.l.points[turn[0]][t] - box[t] - box[size[t]] / 2;
    // a linha dobra sob o texto: se o outro trecho passa pelo meio dele, este pode sair
    if (turn && s.l.points[turn[1]] && Math.abs(across) <= box[size[t]] * (1 / 2 - middle)) { if (s.l.points[turn[1]][c] < s.at) up(mid, null); else down(mid, null); }
    else if (s.at <= a) down(a, null);
    else if (s.at >= a + long) up(a + long, null);
    else { up(a + long * middle, null); down(a + long * (1 - middle), null); }
  }
  const P = s.l.points, n = P.length;
  for (const [end, near, j] of [[P[0], s.i === 1, 0], [P[n - 1], s.i + 2 === n - 1, 1]]) {
    if (!near) continue;
    const least = s.l.least[j], of = s.l.of?.[j];
    const away = s.at - end[c], keep = Math.min(Math.abs(away), least);
    if (away > 0) up(end[c] + (who ? s.l.fold?.[j] ?? least : keep), { node: of }); else down(end[c] - (who ? s.l.fold?.[j] ?? least : keep), { node: of });
  }
  return who ? { los, his } : [Math.min(lo, s.at), Math.max(hi, s.at)];
}

// `g` vem antes de `h` (menor coordenada)? Decide-se uma vez, na rota original. Quem está em
// cima de uma parede sai para o lado em que tem mais lugar: `roomOf(trecho)` → [de, até].
function before(g, h, c, t, memo, over, roomOf) {
  const key = `${g.l.id}\u0000${g.i}\u0000${h.l.id}\u0000${h.i}`;
  if (!memo.has(key)) {
    const P = g.l.was, Q = h.l.was, off = P[g.i][c] - Q[h.i][c];
    let first = off;
    const wall = g.l.wall || h.l.wall;
    if (Math.abs(off) <= over && wall) {
      const s = g.l.wall ? h : g, [lo, hi] = roomOf(s), ahead = hi - s.at >= s.at - lo;
      first = ahead === (s === h) ? -1 : 1;
    } else if (Math.abs(off) <= over) {
      const ends = [1, -1].map((way) => leaving(P, g.i, Q, h.i, t, way, over) * (c === 'y' ? -way : way));
      first = ends[0] + ends[1] || ends[0] || off || (g.l.id < h.l.id ? -1 : 1);
    }
    memo.set(key, first < 0);
  }
  return memo.get(key);
}

// Andando pelos dois trechos juntos no sentido `way` do eixo `t`, até eles se
// separarem: 1 se `P` sai pela esquerda de `Q`, -1 se pela direita, 0 se não se sabe.
function leaving(P, i, Q, j, t, way, over) {
  const step = (L, n) => (Math.sign(L[n + 1][t] - L[n][t]) === way ? 1 : -1);
  const dp = step(P, i), dq = step(Q, j);
  let a = dp > 0 ? i + 1 : i, b = dq > 0 ? j + 1 : j;
  let u = t === 'x' ? { x: way, y: 0 } : { x: 0, y: way };
  const left = (L, n, d) => (L[n + d] ? -Math.sign(Math.round(u.x * (L[n + d].y - L[n].y) - u.y * (L[n + d].x - L[n].x))) : 0);
  for (let guard = P.length + Q.length; guard > 0; guard--) {
    const ahead = (P[a].x - Q[b].x) * u.x + (P[a].y - Q[b].y) * u.y, tp = left(P, a, dp), tq = left(Q, b, dq);
    if (ahead < -over) return tp;
    if (ahead > over) return -tq;
    if (tp !== tq || !tp) return Math.sign(tp - tq);
    // viram juntos para o mesmo lado: quem estava à esquerda continua à esquerda
    u = tp > 0 ? { x: u.y, y: -u.x } : { x: -u.y, y: u.x };
    a += dp; b += dq;
  }
  return 0;
}
