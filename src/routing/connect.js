// A rota de uma aresta, de um toco ao outro (spec arestas, modo de roteamento).
//
// Recebe as pontas já decididas (ends.js) e não conhece forma nem contorno: cada
// `leg` é um contato possível, { p, n, d, at, dir }, com o ponto, a perpendicular,
// a direção do toco e o fim dele. O traçado:
//
//   1. a rota simples (reta, ou com uma ou duas dobras) entre os fins de toco,
//      passando pelo texto da aresta, se há;
//   2. se ela atravessa alguém, a mais curta por fora (search.js), com a folga
//      inteira ou, sem caminho, com ela apertada aos poucos: passar perto de um
//      nó é melhor que passar por cima;
//   3. sem caminho nenhum, fica a simples.

import { search, crosses } from './search.js';
import { bodyAt, cornersOf, overlaps } from './end-body.js';
import { along, centerOf, clampToward, angleBetween, cross, dist, dot, gapTo, grow, holds, simplify, sub, unit } from './polyline.js';
import { EPS, NEAR, THIN } from '../rounding.js';

// Até onde um toco encurta para a linha não passar do alvo: `router.stubShrink` dele, sem
// entrar no corpo da ponta (end-body.js).
export const leastOf = (E, long = E.stub) => Math.max(E.config.router.stubShrink * long, Math.min(E.fold, long));
// O toco de quem sai na direção `d`: o inteiro, ou o que cabe diante do outro nó (ends.js).
export const stubOf = (E, d) => (E.near && (!E.near.d || dot(d, E.near.d) > THIN) ? E.near.stub : E.stub);
// Rente ao contorno não se vê a linha chegar: `router.grazing` é o menor ângulo entre os dois.
const grazing = ({ config }) => (config.router.grazing * Math.PI) / 180;
const steepest = (E) => Math.min(E.angle, Math.PI / 2 - grazing(E));
const AXES = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
const DIR = (d) => { const i = AXES.findIndex((a) => dot(a, d) > 1 - NEAR); return i < 0 ? null : i; };
const within = (p, r) => p.x > r.x + NEAR && p.x < r.x + r.width - NEAR && p.y > r.y + NEAR && p.y < r.y + r.height - NEAR;
// De frente uma para a outra (-1), na mesma direção (1) ou atravessadas (0).
const facing = (a, b) => Math.round(dot(a, b));
const opposite = (a, b) => facing(a, b) === -1;

// As direções em que uma ponta pode sair do contato `pt`, dentro do seu ângulo.
// Em `manhattan`, os eixos que cabem nele; se nenhum cabe, a mais perto de um
// eixo. Nos outros modos, a que aponta para `toward`, se o corpo da ponta não cai em ninguém
// de `others`. Um toco que entraria em alguém deles para no meio do caminho até ele, ou no fim
// do corpo.
export function legsOf(E, pt, mode, toward, others = []) {
  const n = { x: pt.nx, y: pt.ny };
  let dirs;
  if (mode === 'manhattan') {
    const near = AXES.filter((a) => dot(a, n) > NEAR);
    dirs = near.filter((a) => angleBetween(a, n) <= E.angle + NEAR && dot(a, n) > Math.sin(grazing(E)));
    if (!dirs.length) dirs = [clampToward(n, near.sort((a, b) => dot(b, n) - dot(a, n))[0], E.angle)];
  } else {
    const u = E.angle > 0 && toward ? unit(sub(toward, pt)) : null, v = u && clampToward(n, u, steepest(E));
    dirs = [v && !others.some(({ rect }) => crosses([pt, along(pt, v, E.stub)], rect) || overlaps(bodyAt(pt, v, E.body), cornersOf(rect))) ? v : n];
  }
  return dirs.map((v) => {
    // a um fio do eixo, é o eixo: inclinada, a linha inteira iria junto
    const dir = DIR(v), d = dir === null ? v : AXES[dir];
    const out = E.inward ? 0 : exitOf(pt, d, E.geo.rect);
    const stub = stubOf(E, d);
    let long = Math.max(stub, out);
    for (const { rect } of others) { const t = hitAt(pt, d, rect); if (t > out && t < 2 * long) long = Math.max(t / 2, E.fold < t - NEAR ? E.fold : Math.min(E.least, t), out); }
    return { pt, p: { x: pt.x, y: pt.y }, n, d, at: along(pt, d, long), dir, slack: Math.max(0, long - Math.max(leastOf(E, long), out)), cost: Math.max(0, long - stub) };
  });
}

// O mesmo contato com o menor toco que ele aceita. Custa o que perde: só serve a quem ganha mais.
export const shorter = (leg) => ({ ...leg, at: along(leg.at, leg.d, -leg.slack), slack: 0, cost: leg.cost + leg.slack });

// Quanto andar de `p` na direção `d` até sair da caixa do nó: num vale de
// estrela, o toco tem de passar das pontas dela.
function exitOf(p, d, r) {
  const tx = Math.abs(d.x) < EPS ? Infinity : ((d.x > 0 ? r.x + r.width : r.x) - p.x) / d.x;
  const ty = Math.abs(d.y) < EPS ? Infinity : ((d.y > 0 ? r.y + r.height : r.y) - p.y) / d.y;
  return Math.max(0, Math.min(tx, ty));
}

// A que distância a semirreta de `p` na direção `d` entra no retângulo, ou Infinity.
function hitAt(p, d, r) {
  let t0 = 0, t1 = Infinity;
  for (const [q, v, lo, hi] of [[p.x, d.x, r.x, r.x + r.width], [p.y, d.y, r.y, r.y + r.height]]) {
    if (Math.abs(v) < EPS) { if (q <= lo || q >= hi) return Infinity; continue; }
    const a = (lo - q) / v, b = (hi - q) / v;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  }
  return t0 < t1 ? t0 : Infinity;
}

// ---- custo estimado de um par, sem olhar os outros nós ----------------

// Comprimento e dobras entre dois fins de toco. Sair para o lado errado obriga a
// dar a volta no próprio nó, e custa isso.
export function estimate(mode, A, B, a, b, via) {
  const stubs = dist(a.p, a.at) + dist(b.p, b.at);
  if (via) return stubs + toPoint(mode, A, a, via) + toPoint(mode, B, b, via);
  const v = sub(b.at, a.at), away = [dot(v, a.d) < -a.slack, -dot(v, b.d) < -b.slack];
  const back = around(A, a, v) * away[0] + around(B, b, v) * away[1];
  if (mode !== 'manhattan') return stubs + Math.hypot(v.x, v.y) + (bendOf(a.d, v) + bendOf(b.d, { x: -v.x, y: -v.y })) * turnOf(A) + back;
  const way = facing(a.d, b.d), bends = way ? (way < 0 && Math.abs(cross(v, a.d)) < NEAR ? 0 : 2) : 1;
  return stubs + Math.abs(v.x) + Math.abs(v.y) + turnOf(A) * (bends + 2 * away[0] + 2 * away[1]) + back;
}
function toPoint(mode, E, a, p) {
  const v = sub(p, a.at), away = dot(v, a.d) < -a.slack, back = away ? around(E, a, v) : 0;
  if (mode !== 'manhattan') return Math.hypot(v.x, v.y) + bendOf(a.d, v) * turnOf(E) + back;
  return Math.abs(v.x) + Math.abs(v.y) + back + turnOf(E) * ((Math.abs(cross(v, a.d)) < NEAR ? 0 : 1) + 2 * away);
}
const bendOf = (d, v) => { const u = unit(v); return u ? 1 - dot(d, u) : 0; };
// Quanto custa uma dobra, na escala em que a aresta vive.
const turnOf = (E) => E.config.cost.turn * E.k;
// Desvio para contornar o próprio nó: até passar da meia-caixa dele, ida e volta.
function around(E, leg, v) {
  if (E.inward) return 0;
  const r = E.geo.rect, half = Math.abs(leg.d.x) > Math.abs(leg.d.y) ? r.height / 2 : r.width / 2;
  return 2 * Math.max(0, half + E.stub - Math.abs(cross(v, leg.d)));
}

// ---- a rota simples ---------------------------------------------------

const startsOf = (leg) => (leg.dir !== null ? [leg.d] : AXES.filter((a) => dot(a, leg.d) > THIN));

// Do fim do toco `a` ao `b`, com até duas dobras fora dos tocos. São candidatas:
// quem as usa confere se passam por cima de um dos dois nós. `sa` e `sb`: quanto
// cada toco pode encurtar para a linha virar ali, em vez de passar do alvo e voltar.
function plain(a, da, b, db, sa, sb) {
  const v = sub(b, a), f = dot(v, da), g = -dot(v, db);
  if (opposite(da, db)) {
    // os tocos passam um do outro: encurtam até se encontrarem
    if (f < -NEAR) return f < -sa - sb - NEAR ? [] : [Object.assign([along(a, da, f * (sa / (sa + sb))), along(b, db, f * (sb / (sa + sb)))], { short: true })];
    if (Math.abs(cross(v, da)) < NEAR) return [[a, b]];
    return [[a, along(a, da, f / 2), along(b, db, f / 2), b]];
  }
  if (facing(da, db) === 1) return [[a, along(a, da, Math.max(f, 0)), along(b, db, Math.max(-f, 0)), b]];
  // de frente, com uma dobra; ou virando já no fim do toco e chegando de lado
  const turn = along(a, da, f), front = [...(f < 0 ? [] : [a]), turn, ...(g < 0 ? [] : [b])];
  return [...(f < -sa - NEAR || g < -sb - NEAR ? [] : [front]), [a, along(b, da, -f), b]];
}

// Do fim do toco ao centro do texto. `u` é a direção em que se chega: os dois lados
// não podem chegar pela mesma, ou a linha volta sobre si.
function plainTo(a, da, t, sa) {
  const v = sub(t, a), f = dot(v, da);
  if (Math.abs(cross(v, da)) < NEAR) return f < -NEAR ? [] : [{ line: [a, t], u: da }];
  const side = { line: [a, along(t, da, -f), t], u: f < 0 ? { x: -da.x, y: -da.y } : da };
  if (f < -sa - NEAR) return [side];
  const turn = along(a, da, f), front = { line: [...(f < 0 ? [] : [a]), turn, t], u: unit(sub(t, turn)) };
  return Math.abs(f) > NEAR ? [front, side] : [front];
}

const join = (a, line, b) => simplify([a.p, ...line, b.p]);
export const costOf = (line, turn) => line.reduce((s, p, i) => s + (i ? dist(line[i - 1], p) : 0), turn * (line.length - 2));

// A mais barata das simples que não atravessa um dos dois nós (`own`, com a folga do
// toco; com os tocos encurtados, só eles, `bare`), ou null.
function simple(mode, a, b, via, own, bare, turn) {
  let best = null;
  const keep = (line) => {
    const l = join(a, line, b), c = costOf(l, turn);
    if ((!best || c < best.c - EPS) && !(line.short ? bare : own).some((o) => crosses(line, o))) best = { l, c };
  };
  if (mode !== 'manhattan') keep(via ? [a.at, via, b.at] : [a.at, b.at]);
  else for (const da of startsOf(a)) for (const db of startsOf(b)) {
    const [sa, sb] = [[a, da], [b, db]].map(([leg, d]) => (leg.d === d ? leg.slack : 0));
    if (!via) plain(a.at, da, b.at, db, sa, sb).forEach(keep);
    else for (const s of plainTo(a.at, da, via, sa)) for (const e of plainTo(b.at, db, via, sb)) if (facing(s.u, e.u) < 1) keep([...s.line, ...e.line.slice(0, -1).reverse()]);
  }
  return best && best.l;
}

// ---- por fora dos obstáculos ------------------------------------------

// Por onde se entra no texto: em cada face, na altura de `via`, um pouco para fora.
function gatesOf(label, via, gap) {
  const c = centerOf(label);
  return AXES.map((d, dir) => ({ at: d.x ? { x: c.x + d.x * (label.width / 2 + gap), y: via.y } : { x: via.x, y: c.y + d.y * (label.height / 2 + gap) }, d, dir }));
}

function outside(mode, As, Bs, label, via, obstacles, gap, k, { cost: { turn: bend, sideways }, view: { seen } }) {
  const turn = bend * k, how = { turn, seen: seen * k };
  if (!label) {
    const [r] = search(mode, As, Bs, obstacles, how);
    return r ? { a: r.from, b: r.to, line: r.path } : null;
  }
  const gates = mode === 'manhattan' ? gatesOf(label, via, gap) : [{ at: via, d: null, dir: null }];
  // um toco que termina rente ao texto não fica de fora: ali a folga do texto é menor
  const edge = Math.min(gap, ...[...As, ...Bs].map((q) => gapTo(q.at, label)));
  const all = mode === 'manhattan' ? [...obstacles, grow(label, edge)] : obstacles;
  const A = search(mode, As, gates, all, { ...how, all: true }), B = search(mode, Bs, gates, all, { ...how, all: true });
  let best = null;
  for (const x of A) for (const y of B) {
    if (x.to.d && x.to === y.to) continue;
    const cost = x.cost + y.cost + (x.to.d && !opposite(x.to.d, y.to.d) ? sideways * k : 0);
    if (!best || cost < best.cost - EPS) best = { cost, a: x.from, b: y.from, line: [...x.path, via, ...[...y.path].reverse()] };
  }
  return best;
}

// `edge`: { mode, A, B (as duas pontas), label (caixa do texto ou null),
//   others: [{ rect, pad }] que a aresta contorna }. `As` e `Bs`: os contatos
// possíveis de cada ponta (`cost`, quanto custa usar aquele); `via`, por onde ela
// passa no texto. → { a, b, points, cost, around }: os escolhidos, a linha, da borda
// de um nó à do outro, quanto ela custa, se contorna alguém e com que folga (`step`, a
// posição dela em `router.clearance`). Passar sobre alguém (`over`)
// custa mais que qualquer desvio.
export function connect({ mode, A, B, others: all, ...o }, As, Bs) {
  let { label, via = label && centerOf(label) } = o;
  const { k, config } = A, { router, cost: price } = config, turn = turnOf(A);
  let first = null;
  for (const a of As) for (const b of Bs) {
    const cost = estimate(mode, A, B, a, b, via) + a.cost + b.cost;
    if (!first || cost < first.cost - EPS) first = { a, b, cost };
  }
  const { a, b } = first;
  // O texto que fica num toco já tem a linha por ele.
  if (via && [a, b].some((q) => crosses([q.p, q.at], grow(label, -router.textMiddle * Math.min(label.width, label.height))))) label = via = null;
  // Com um contato só de cada lado, a folga de quem está perto deles se aperta
  // para que caibam; com vários, quem está apertado fica de fora.
  const one = As.every((q) => q.pt === a.pt) && Bs.every((q) => q.pt === b.pt);
  const keep = [...(one ? [a.at, b.at] : []), ...(via ? [via] : [])];
  // Quem está por cima de um deles fica de fora.
  const room = (rect, pad) => (keep.some((q) => within(q, rect)) ? null : grow(rect, Math.min(pad, ...keep.map((q) => gapTo(q, rect)))));
  // Os dois nós da aresta guardam dela o comprimento dos tocos; sem caminho assim, menos.
  const ownAt = (ease) => [[A, As], [B, Bs]].filter(([E]) => !E.inward).map(([E, legs]) => {
    const p = Math.min(...legs.map((q) => gapTo(q.at, E.geo.rect)));
    return room(E.geo.rect, p * ease) || E.geo.rect;
  }), own = ownAt(1);
  // Quem cobre um dos dois nós inteiro (um fixado sobre um container alheio) não tem
  // como ser contornado.
  const others = all.filter((o) => !holds(o.rect, A.geo.rect) && !holds(o.rect, B.geo.rect));
  const obstacles = (ease) => others.map((o) => room(o.rect, o.pad * ease)).filter(Boolean);
  // A rota simples pode entrar um pouco na folga: só desvia de quem está no
  // caminho dela.
  const line = simple(mode, a, b, via, own, [A, B].filter((E) => !E.inward).map((E) => E.geo.rect), turn);
  if (line) {
    const body = middle(line, a, b);
    if (!obstacles(router.slack).some((o) => crosses(body, o))) return { a, b, points: line, cost: costOf(line, turn) + a.cost + b.cost, around: false };
  }
  let best = null;
  for (const [i, ease] of router.clearance.entries()) {
    const extra = price.closer * k * i;
    // com menos folga ainda, só se a volta que esta exige custa mais que isso
    if (best && best.cost <= first.cost + extra) break;
    const r = outside(mode, As, Bs, label, via, [...(i ? ownAt(ease) : own), ...obstacles(ease)], router.textGate * ease * k, k, config);
    if (!r) continue;
    const points = join(r.a, r.line, r.b), cost = costOf(points, turn) + r.a.cost + r.b.cost + extra;
    if (!best || cost < best.cost) best = { a: r.a, b: r.b, points, cost, around: true, step: i };
  }
  if (best) return best;
  return { a, b, points: line || simplify([a.p, a.at, ...(via ? [via] : []), b.at, b.p]), cost: first.cost + price.over, around: false, over: true };
}
// A linha sem os tocos, que ficam dentro da folga do próprio nó.
function middle(line, a, b) {
  return [a.at, ...line.slice(1, -1).filter((p) => dist(p, a.at) > NEAR && dist(p, b.at) > NEAR), b.at];
}

// Com `angle` maior que zero, o toco que cabe no ângulo da própria rota não é uma
// dobra: a ponta vai direto ao vértice seguinte.
export function absorb(points, A, B, a, b, blocked) {
  const cut = (line, E, leg) => {
    // alinhado com o toco, o primeiro vértice já é outro: a dobra num nó, ou o texto
    if (line.length <= 2 || E.angle <= 0 || dist(line[1], leg.at) > THIN) return line;
    const [p, , w] = line, u = unit(sub(w, p));
    if (!u || angleBetween(leg.n, u) > steepest(E) + NEAR || dist(p, w) < E.stub || blocked([p, w])) return line;
    return [p, ...line.slice(2)];
  };
  return cut(cut(points, A, a).slice().reverse(), B, b).reverse();
}
