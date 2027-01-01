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

export function separate(lines, bodies, { lanes, router: { textMiddle }, view: { seen } }, walls = []) {
  const routes = [...lines, ...walls.map((points, i) => ({ id: `parede ${i}`, points, wall: true }))].map((l) => ({ ...l, was: l.points, points: l.points.map((p) => ({ ...p })) }));
  const order = new Map();
  // Afastar os trechos de um eixo estica os do outro: duas vezes cada um.
  for (const axis of ['y', 'x', 'y', 'x']) spreadAxis(routes, axis, bodies, order, { ...lanes, textMiddle, seen });
  return new Map(routes.filter((l) => !l.wall).map((l) => [l.id, l.points]));
}

function spreadAxis(routes, c, bodies, order, how) {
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
  for (const group of groupsOf(pairs)) settle(group, c, t, bodies, how);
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
    // Onde não cabe, só aquele par se aperta.
    const tight = pairs.filter((p) => missing(p) > how.seen);
    if (!tight.length) break;
    for (const p of tight) p.need *= how.shrink;
  }
  for (const s of all) if (s.now !== s.at) s.l.points[s.i][c] = s.l.points[s.i + 1][c] = s.now;
}

// De onde a onde o trecho pode ir: entre os corpos ao lado, sem encurtar um toco mais que a rota.
function room(s, c, t, bodies, middle) {
  const size = { x: 'width', y: 'height' };
  let lo = -Infinity, hi = Infinity;
  for (const { rect: r, pad } of bodies) {
    if (s.to <= r[t] - pad || s.from >= r[t] + r[size[t]] + pad) continue;
    const a = r[c] - pad, b = r[c] + r[size[c]] + pad;
    if (b <= s.at) lo = Math.max(lo, b);
    else if (a >= s.at) hi = Math.min(hi, a);
    // já dentro da folga: só pode sair dela
    else if (s.at - a < b - s.at) hi = Math.min(hi, s.at);
    else lo = Math.max(lo, s.at);
  }
  // O trecho que passa pelo texto da linha continua nele, e os outros, fora.
  const box = s.l.text;
  if (box && s.from < box[t] + box[size[t]] && s.to > box[t]) {
    const a = box[c], long = box[size[c]];
    if (s.at <= a) hi = Math.min(hi, a);
    else if (s.at >= a + long) lo = Math.max(lo, a + long);
    else { lo = Math.max(lo, a + long * middle); hi = Math.min(hi, a + long * (1 - middle)); }
  }
  const P = s.l.points, n = P.length;
  for (const [end, near, least] of [[P[0], s.i === 1, s.l.least[0]], [P[n - 1], s.i + 2 === n - 1, s.l.least[1]]]) {
    if (!near) continue;
    const away = s.at - end[c], keep = Math.min(Math.abs(away), least);
    if (away > 0) lo = Math.max(lo, end[c] + keep); else hi = Math.min(hi, end[c] - keep);
  }
  return [Math.min(lo, s.at), Math.max(hi, s.at)];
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
