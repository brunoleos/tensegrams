// Depuração na tela (spec depuracao): o que o motor e o roteamento sabem e o desenho
// não mostra. Uma tabela de camadas; cada uma devolve as marcas dela, e um só
// desenhista as põe na tela. `mostra` diz que chaves da DSL, e que espaçamentos da config, a
// camada revela, e o teste confere que nenhum ficou de fora.
//
// As marcas são desenhadas em coordenadas da cena, dentro do grupo que a câmera move.
// Texto e traço têm o mesmo tamanho na tela em qualquer zoom. O tamanho das marcas vem do
// bloco `debug` da config; os números das cotas são em linhas de texto.

import { LINE } from '../dsl/line.js';
import { textWidth } from '../dsl/text-metrics.js';
import { NEAR } from '../rounding.js';
import { queryZone, shrinkForNode } from '../layout/regions.js';
import { conflictMessage } from '../layout/conflicts.js';
import { edgeScaleFn } from '../layout/scale-of.js';
import { buildAncestors } from '../dsl/ancestry.js';
import { endsOf } from '../routing/ends.js';
import { titlesOf } from '../routing/titles.js';
import { leastOf } from '../routing/connect.js';
import { boxOf, lineGap } from '../routing/end-body.js';
import { crosses } from '../routing/search.js';
import { centerOf, grow, wallOf } from '../routing/polyline.js';
import { shapesOf } from './regions.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const NEUTRAL = '#94a3b8', GOOD = '#22c55e', BAD = '#ef4444', PULL = '#f59e0b', PUSH = '#fb7185', LINE_COLOR = '#38bdf8', TEXT_COLOR = '#c084fc', GAP_COLOR = '#2dd4bf';
const FIXED_COLORS = { edges: '#ff6b6b', top: '#4ecdc4', bottom: '#95e1d3', group1: '#a8d8ea', group2: '#f7b731', blocked: '#f9ca24', infra: '#ee5a6f' };

// ---- marcas ----
const box = (r, stroke, more = {}) => ({ tag: 'rect', x: r.x, y: r.y, width: Math.max(0, r.width), height: Math.max(0, r.height), stroke, ...more });
const seg = (a, b, stroke, more = {}) => ({ tag: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke, ...more });
const dot = ([x, y], r, stroke, more = {}) => ({ tag: 'circle', cx: x, cy: y, r, stroke, ...more });
const note = ([x, y], text, fill, more = {}) => ({ tag: 'text', x, y, text, fill, ...more });
const path = (points, stroke, more = {}) => ({ tag: 'polyline', points: points.map((p) => `${p.x},${p.y}`).join(' '), stroke, ...more });
const DASH = { 'stroke-dasharray': '4 3' };
const xy = (p) => [p.x, p.y];
const mid = (r) => xy(centerOf(r));
const number = (v) => String(Number(v.toFixed(2))).replace('.', ',');
function arrow(a, [dx, dy], stroke, size, more = {}) {
  const l = Math.hypot(dx, dy) || 1, b = [a[0] + dx, a[1] + dy], h = Math.min(size, l / 2), u = [dx / l, dy / l];
  return [seg(a, b, stroke, more), { tag: 'polygon', points: [b, [b[0] - u[0] * h - u[1] * h / 2, b[1] - u[1] * h + u[0] * h / 2], [b[0] - u[0] * h + u[1] * h / 2, b[1] - u[1] * h - u[0] * h / 2]].map((p) => p.join(',')).join(' '), stroke, fill: stroke, ...more }];
}

// Cota: a distância de `a` a `b`, com um traço em cada ponta e o número em linhas.
const lines = (v, k = 1) => `${number(v / LINE / k)} lin`;
function gauge(a, b, size, k, says = '', more = {}, title) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l < NEAR) return [];
  const t = [(-(b[1] - a[1]) / l) * size, ((b[0] - a[0]) / l) * size], end = (p) => seg([p[0] - t[0], p[1] - t[1]], [p[0] + t[0], p[1] + t[1]], GAP_COLOR);
  return [seg(a, b, GAP_COLOR, more), end(a), end(b), note([(a[0] + b[0]) / 2 + size, (a[1] + b[1]) / 2 - size], `${lines(l, k)}${says}`, GAP_COLOR, title && { title })];
}

// ---- a cena, uma vez por quadro ----
function read({ ir, layout, opts, session, visible, selectedId }) {
  const rects = new Map([...layout.positions, ...layout.containers]), nodes = ir.nodes.filter((n) => rects.has(n.id));
  const scaleOf = edgeScaleFn(ir, layout.scales), kOf = (id) => layout.scales?.get(id) ?? 1;
  const mine = (e) => !selectedId || e.source === selectedId || e.target === selectedId;
  let ends = null, known = null;
  return {
    ir, layout, opts, session, visible, rects, nodes, scaleOf, kOf, selectedId, ...opts.debug,
    gaps: session?.gaps || [],   // os vãos que as pontas pediram (layout/room.js)
    edges: ir.edges.filter((e) => layout.routedEdges.has(e.id)), mine,
    open: nodes.filter((n) => layout.containers.has(n.id) && !n.collapsed),
    ancestors: buildAncestors(ir),
    titles: titlesOf(ir, layout.containers, kOf, opts),
    get ends() { return (ends ??= endsOf(ir, rects, { config: opts, labels: new Map(), titles: this.titles, scaleOf, kOf, ancestors: this.ancestors })); },
    get known() { return (known ??= session?.inspect?.() ?? { regions: [], centers: [], forces: [], pins: new Set() }); },
  };
}

// Os trechos horizontais (`c`: 'y', na altura `at`) e verticais de uma linha.
const straightOf = (points, seen) => points.slice(1).flatMap((q, i) => {
  const p = points[i], c = Math.abs(p.x - q.x) <= seen ? 'x' : Math.abs(p.y - q.y) <= seen ? 'y' : null, t = c === 'x' ? 'y' : 'x';
  return c ? [{ c, at: p[c], from: Math.min(p[t], q[t]), to: Math.max(p[t], q[t]), i }] : [];
});

// Uma cor por camada de sobreposição, na ordem em que aparecem.
function overlapColors(ir) {
  const out = new Map();
  for (const x of [...ir.nodes, ...ir.edges]) for (const l of x.overlap || []) if (!out.has(l)) out.set(l, FIXED_COLORS[l] || `hsl(${(out.size * 137.508) % 360}, 65%, 60%)`);
  return out;
}

function boxes(s) {
  const colors = overlapColors(s.ir), slots = [...colors.keys()], out = [];
  for (const n of s.nodes) {
    const k = s.kOf(n.id), b = grow(s.rects.get(n.id), s.opts.collision.nodePad * k), own = [...(n.overlap || [])], color = own.length ? colors.get(own[0]) : NEUTRAL;
    out.push(box(b, color, { class: 'dbg-bbox', fill: color, 'fill-opacity': n.hasChildren ? 0 : s.fill, 'data-kind': n.hasChildren ? 'container' : 'node', 'data-node': n.id }));
    // Diante de uma região rígida, a folga aperta até aqui.
    if ((n.regions || []).some((r) => s.ir.regions?.get(r)?.k === 'rigid')) out.push(box(grow(s.rects.get(n.id), s.opts.collision.nodePad * s.opts.collision.tight * k), color, { ...DASH, 'data-tight': n.id }));
    for (const l of own) {
      const step = b.width / slots.length, x = b.x + (slots.indexOf(l) + 1 / 2) * step, r = Math.min(step / 2, LINE * k) - s.mark * k;
      out.push(seg([x - r, b.y + b.height], [x + r, b.y], colors.get(l), { class: 'dbg-layer-line', 'data-layer': l, 'data-owner': n.id, 'data-coltype': 'node' }));
    }
    const says = [n.weight != null && `peso ${number(n.weight)}`, s.known.pins.has(n.id) && 'fixado'].filter(Boolean);
    if (says.length) out.push(note([b.x, b.y], says.join(' · '), color, { 'data-weight': n.id }));
  }
  // O colisor de cada texto é o retângulo dele, com a folga que ele pede: no corpo que o
  // motor lhe deu, ou no lugar que ele achou na linha.
  for (const e of s.edges) {
    const at = s.layout.routedEdges.get(e.id).text, pad = s.session?.labels?.has(e.id) ? s.opts.collision.nodePad * s.opts.live.textGap : s.opts.text.fromLine;
    if (at) out.push(box(grow(at, pad * s.scaleOf(e)), TEXT_COLOR, { class: 'dbg-bbox', 'data-kind': 'text', 'data-edge': e.id }));
  }
  // O corpo de cada ponta: o desenho dela, o pedaço de linha atrás e a largura que ela guarda.
  for (const e of s.edges) for (const { node, at } of s.layout.routedEdges.get(e.id).bodies || []) out.push({ tag: 'polygon', points: at.map((p) => `${p.x},${p.y}`).join(' '), stroke: LINE_COLOR, fill: LINE_COLOR, 'fill-opacity': s.fill, class: 'dbg-bbox', 'data-kind': 'end', 'data-edge': e.id, 'data-node': node });
  // O colisor de cada trecho reto: a linha e a distância que ela guarda. Um trecho horizontal só
  // colide com outro horizontal, e um vertical, com outro vertical; por isso, duas cores.
  const sides = new Map(s.ends.map(({ e, A, B }) => [e.id, 2 * lineGap(A, B)]));
  for (const e of s.edges) {
    const re = s.layout.routedEdges.get(e.id), half = (sides.get(e.id) || 0) / 2;
    if (!re.curve && half) for (const { c, at, from, to, i } of straightOf(re.points, s.opts.view.seen)) {
      const color = c === 'y' ? GAP_COLOR : GOOD;
      out.push(box(c === 'y' ? { x: from, y: at - half, width: to - from, height: 2 * half } : { x: at - half, y: from, width: 2 * half, height: to - from }, color, { class: 'dbg-bbox', fill: color, 'fill-opacity': s.fill, 'stroke-opacity': s.faint, 'data-kind': c === 'y' ? 'across' : 'upright', 'data-edge': e.id, 'data-part': i }));
    }
  }
  // O nó que cresceu para as pontas caberem: o tamanho de antes, no meio dele.
  for (const n of s.nodes) {
    const k = s.kOf(n.id), r = s.rects.get(n.id), was = { x: n.width * k, y: n.height * k };
    if (!s.gaps.some((g) => g.size && g.a === n.id) || n.fromContent) continue;
    out.push(box({ x: r.x + (r.width - was.x) / 2, y: r.y + (r.height - was.y) / 2, width: was.x, height: was.y }, NEUTRAL, { ...DASH, 'data-grown': n.id }), note([r.x, r.y], 'cresceu', NEUTRAL, { 'data-grown': n.id, title: 'cresceu para as pontas caberem' }));
  }
  // A aresta que pode passar sobre nós: uma caixa por trecho, sem entrar nas pontas.
  for (const e of s.edges) {
    const own = [...(e.overlap || [])];
    if (!own.length) continue;
    const color = colors.get(own[0]), re = s.layout.routedEdges.get(e.id), pts = re.points, pad = LINE / 2 * s.scaleOf(e);
    pts.slice(1).forEach((q, i) => {
      const p = pts[i], l = Math.hypot(q.x - p.x, q.y - p.y) || 1, a = i ? pad : 0, z = i + 2 < pts.length ? pad : 0;
      const turn = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI, across = Math.abs(q.y - p.y) < NEAR ? 'x' : Math.abs(q.x - p.x) < NEAR ? 'y' : null;
      const r = across === 'x' ? { x: Math.min(p.x, q.x) - (q.x > p.x ? a : z), y: p.y - pad, width: l + a + z, height: 2 * pad }
        : across === 'y' ? { x: p.x - pad, y: Math.min(p.y, q.y) - (q.y > p.y ? a : z), width: 2 * pad, height: l + a + z }
          : { x: p.x - a, y: p.y - pad, width: l + a + z, height: 2 * pad };
      out.push(box(r, color, { class: 'dbg-bbox', fill: color, 'fill-opacity': s.fill, 'data-kind': 'edge-seg', 'data-edge': e.id, 'data-seg': i, ...(across ? {} : { transform: `rotate(${turn} ${p.x} ${p.y})` }) }));
    });
    const m = Math.floor((pts.length - 1) / 2), c = [(pts[m].x + (pts[m + 1] || pts[m]).x) / 2, (pts[m].y + (pts[m + 1] || pts[m]).y) / 2];
    own.forEach((l, i) => { const x = c[0] + (i - (own.length - 1) / 2) * (2 * pad + s.mark); out.push(seg([x - pad, c[1] + pad], [x + pad, c[1] - pad], colors.get(l), { class: 'dbg-layer-line', 'data-layer': l, 'data-owner': e.id, 'data-coltype': 'node' })); });
  }
  return out;
}

function containers(s) {
  return s.open.flatMap((n) => {
    const r = s.rects.get(n.id), k = s.kOf(n.id), pad = (n.padding ?? s.opts.container.padding) * k, head = s.opts.container.header * k, title = s.titles.get(n.id);
    const child = s.ir.nodes.find((c) => c.parent === n.id), inner = child ? s.kOf(child.id) / k : 1, free = n.fromContent || {};
    const size = free.width && free.height ? 'tamanho do conteúdo' : free.width || free.height ? 'uma dimensão declarada' : 'tamanho declarado';
    return [
      box({ ...r, height: head }, LINE_COLOR, { ...DASH, 'data-header': n.id }),
      box(title, LINE_COLOR, { fill: LINE_COLOR, 'fill-opacity': s.fill }),
      ...gauge([title.x, title.y + title.height], [title.x + s.opts.container.titleInset * k, title.y + title.height], s.mark * k, k, '', { 'data-inset': n.id }),
      box({ x: r.x + pad, y: r.y + head + pad, width: r.width - 2 * pad, height: r.height - head - 2 * pad }, GOOD, { ...DASH, 'data-inner': n.id }),
      note([r.x + pad, r.y + r.height], `${size} · conteúdo ×${number(inner)}`, GOOD, { 'data-scale': n.id }),
    ];
  });
}

function regions(s) {
  const at = new Map();   // regiões com a mesma âncora: os nomes se empilham
  return s.known.regions.flatMap((r) => {
    const spot = r.anchor.map(Math.round).join(), row = at.get(spot) || 0;
    at.set(spot, row + 1);
    const color = r.effect === 'repel' ? PUSH : PULL, z = r.zone, area = ['circle', 'rect', 'polygon'].includes(z.type), k = r.scale ?? 1, out = [];
    const drawn = shapesOf(z, s.visible, s.opts.region).map((el) => ({ tag: el.tagName.toLowerCase(), ...Object.fromEntries(['x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2', 'points'].map((a) => [a, el.getAttribute(a)]).filter(([, v]) => v !== null)) }));
    // O alcance: a zona crescida ou, onde ela não tem um dentro cheio, o contorno com o
    // traço da largura dele de cada lado. A regra rígida que atrai não tem alcance.
    if (r.reach > 0 && !(r.k === 'rigid' && r.effect === 'attract')) for (const d of drawn) {
      const wide = { fill: color, 'fill-opacity': s.fill, stroke: 'none', 'data-reach': r.name };
      if (z.type === 'circle' || z.type === 'point') out.push({ ...d, r: (z.r || 0) + r.reach, ...wide });
      else if (z.type === 'rect') out.push({ ...d, ...grow({ x: z.x, y: z.y, width: z.w, height: z.h }, r.reach), rx: r.reach, ...wide });
      else out.push({ ...d, stroke: color, 'stroke-width': 2 * r.reach, 'stroke-opacity': s.fill, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', world: true, 'data-reach': r.name });
    }
    for (const d of drawn) out.push({ ...d, stroke: color, ...(area ? { fill: color, 'fill-opacity': s.fill } : {}), 'data-core': r.name });
    const [ax, ay] = r.anchor, arm = 2 * s.mark * k;
    out.push(seg([ax - arm, ay], [ax + arm, ay], color, { 'stroke-width': 2, 'data-anchor': r.name }), seg([ax, ay - arm], [ax, ay + arm], color, { 'stroke-width': 2 }));
    const from = queryZone(z, ax, ay);
    out.push(seg([ax, ay], [from.nx, from.ny], color, DASH));
    out.push(note([ax + arm, ay - arm], `${r.label}: ${r.effect === 'repel' ? 'repele' : 'atrai'}, ${r.k === 'rigid' ? 'rígida' : `força ${number(r.k)}`}${r.order ? `, em ordem de ${r.order}` : ''}`, color, { dy: `${-row}em` }));
    for (const id of r.members) {
      const rect = s.rects.get(id);
      if (!rect) continue;
      const c = mid(rect), zone = r.k === 'rigid' && r.effect === 'attract' ? shrinkForNode(z, rect.width / 2, rect.height / 2) : z, q = queryZone(zone, ...c);
      const ok = r.effect === 'repel' ? !q.inside && q.d >= r.reach - s.opts.rules.tolerance * k : q.inside || q.d <= s.opts.rules.tolerance * k;
      out.push(seg(c, [q.nx, q.ny], ok ? GOOD : BAD, { 'data-member': id, 'data-region': r.name, 'data-ok': ok }), dot(c, s.mark * k, ok ? GOOD : BAD, { fill: ok ? GOOD : BAD }), dot([q.nx, q.ny], s.opts.rules.tolerance * k, ok ? GOOD : BAD, { 'data-tolerance': id }));
    }
    if (r.order) {
      const row = r.members.map((id) => s.ir.nodes.find((n) => n.id === id)).filter((n) => n?.order != null && s.rects.has(n.id)).sort((a, b) => a.order - b.order);
      row.forEach((n, i) => {
        const c = mid(s.rects.get(n.id));
        out.push(note([c[0], c[1] - 2 * s.mark * k], `ordem ${number(n.order)}`, color, { 'data-order': n.id }));
        if (i) { const p = mid(s.rects.get(row[i - 1].id)); out.push(...arrow(p, [c[0] - p[0], c[1] - p[1]], color, 2 * s.mark, { 'stroke-opacity': s.faint })); }
      });
    }
    return out;
  });
}

function ends(s) {
  const out = [], seen = new Set();
  for (const { e, k, A, B } of s.ends) {
    const re = s.layout.routedEdges.get(e.id);
    if (!re || !s.mine(e)) continue;
    for (const [E, p, next] of [[A, re.points[0], re.points[1]], [B, re.points.at(-1), re.points.at(-2)]]) {
      if (!E.points && !seen.has(E.id)) {
        // qualquer lugar do contorno
        seen.add(E.id);
        out.push(path([...E.geo.per.segments.map((g) => g.a), E.geo.per.segments[0].a], PULL, { ...DASH, 'data-any': E.id }));
      }
      for (const c of E.points || []) {
        const key = `${E.id} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(c.vertex ? { tag: 'rect', x: c.x - s.mark * k, y: c.y - s.mark * k, width: 2 * s.mark * k, height: 2 * s.mark * k, stroke: PULL, 'data-contact': E.id } : dot([c.x, c.y], s.mark * k, PULL, { 'data-contact': E.id }));
      }
      const per = E.geo.per, near = per.corners.find((c) => Math.hypot(c.x - p.x, c.y - p.y) <= s.opts.view.seen * k) || per.at(per.nearest(p)), sign = E.inward ? -1 : 1, n = [near.nx * sign, near.ny * sign];
      const reach = Math.max(E.stub, E.arrow), turn = (a) => [p.x + (n[0] * Math.cos(a) - n[1] * Math.sin(a)) * reach, p.y + (n[0] * Math.sin(a) + n[1] * Math.cos(a)) * reach];
      if (E.angle > 0) out.push({ tag: 'polygon', points: [xy(p), ...[-2, -1, 0, 1, 2].map((f) => turn((f * E.angle) / 2))].map((q) => q.join(',')).join(' '), stroke: LINE_COLOR, 'stroke-opacity': s.faint, fill: LINE_COLOR, 'fill-opacity': s.fill, 'data-angle': E.id });
      out.push(seg(xy(p), turn(0), GOOD, { 'data-normal': E.id }));
      const l = Math.hypot(next.x - p.x, next.y - p.y) || 1, long = Math.min(E.stub, l);
      const u = [(next.x - p.x) / l, (next.y - p.y) / l], at = (d) => [p.x + u[0] * d, p.y + u[1] * d];
      out.push(seg(xy(p), at(long), LINE_COLOR, { 'stroke-width': 2 * s.mark * k, 'stroke-opacity': s.faint, world: true, 'data-stub': E.id }));
      // até onde ele pode encolher, e o pedaço de linha em que não se mexe, atrás do desenho
      const c = at(leastOf(E)), m = 2 * s.mark * k;
      out.push(seg([c[0] - u[1] * m, c[1] + u[0] * m], [c[0] + u[1] * m, c[1] - u[0] * m], LINE_COLOR, { 'data-shrink': E.id }));
      out.push(seg(at(E.style === 'none' ? 0 : E.arrow), at(E.body.long), TEXT_COLOR, { 'stroke-width': 2 * s.mark * k, world: true, 'data-neck': E.id }));
      if (s.gaps.some((g) => g.edge === e.id && g.end === E.which)) out.push(note(at(E.body.long), 'abriu espaço', LINE_COLOR, { 'data-room': E.id, 'data-edge': e.id }));
      out.push(seg([p.x - (n[1] * E.spacing) / 2, p.y + (n[0] * E.spacing) / 2], [p.x + (n[1] * E.spacing) / 2, p.y - (n[0] * E.spacing) / 2], TEXT_COLOR, { 'data-spacing': E.id }));
      out.push(dot(xy(p), s.mark * k, PULL, { fill: PULL, 'data-used': E.id, 'data-edge': e.id }));
    }
  }
  return out;
}

function routes(s) {
  return s.edges.filter(s.mine).flatMap((e) => {
    const re = s.layout.routedEdges.get(e.id), k = s.scaleOf(e), m = re.points[Math.floor(re.points.length / 2)];
    const out = [path(re.points, LINE_COLOR, { ...DASH, 'data-route': e.id }), ...re.points.map((p) => ({ tag: 'rect', x: p.x - s.mark * k / 2, y: p.y - s.mark * k / 2, width: s.mark * k, height: s.mark * k, stroke: LINE_COLOR, 'data-vertex': e.id }))];
    let from = re.points[0];
    for (const [a, b, c] of re.curve || []) { out.push(seg(xy(from), xy(a), PUSH, DASH), seg(xy(c), xy(b), PUSH, DASH), dot(xy(a), s.mark * k, PUSH, { 'data-control': e.id }), dot(xy(b), s.mark * k, PUSH)); from = c; }
    // O modo e o raio só se escrevem onde fogem da config.
    const says = [e.mode && `só esta: ${e.mode}`, e.radius != null && `raio de ${number(e.radius / LINE)} linha`].filter(Boolean);
    if (says.length) out.push(note([m.x + s.mark * k, m.y - s.mark * k], says.join(' · '), LINE_COLOR, { 'data-mode': e.id }));
    return out;
  });
}

function texts(s) {
  const { text: t, router } = s.opts;
  return s.edges.flatMap((e) => {
    const re = s.layout.routedEdges.get(e.id), at = re.text, k = s.scaleOf(e);
    if (!at) return [];
    // o recorte da linha, e o que o texto guarda de outra linha e de um nó
    const cut = box({ x: at.x - t.cutX * k, y: at.y - t.cutY * k, width: at.width + 2 * t.cutX * k, height: at.height + 2 * t.cutY * k }, NEUTRAL, { 'data-cut': e.id });
    const out = [box(at, TEXT_COLOR, { fill: TEXT_COLOR, 'fill-opacity': s.fill, 'data-text': e.id }), cut];
    if (!s.session?.labels?.has(e.id)) return [...out, box(grow(at, t.fromLine * k), GAP_COLOR, { ...DASH, 'data-from-line': e.id }), box(grow(at, t.fromNode * k), GAP_COLOR, { ...DASH, 'data-from-node': e.id })];
    // os nós abriram espaço para ele: por onde a linha pode passar, e onde ela se alinha para entrar
    const via = { x: at.x + at.width * router.textMiddle, y: at.y + at.height * router.textMiddle, width: at.width * (1 - 2 * router.textMiddle), height: at.height * (1 - 2 * router.textMiddle) };
    return [...out, box(via, LINE_COLOR, { ...DASH, 'data-middle': e.id }), box(grow(at, router.textGate * k), LINE_COLOR, { ...DASH, 'data-gate': e.id }),
      ...(re.loop ? [] : [note([at.x + at.width, at.y], 'abriu espaço', TEXT_COLOR, { 'data-room': e.id })])];
  });
}

// As distâncias, em cotas: do texto à borda de cada nó; entre dois nós ligados, ou
// encostados na folga, sem ninguém no meio; o vão que uma ponta pediu; entre linhas
// vizinhas; e a folga de cada desvio.
function spaces(s) {
  return [...s.nodes.flatMap((n) => margins(s, n)), ...betweenNodes(s), ...openedGaps(s), ...betweenLines(s), ...detours(s), ...loops(s)];
}

function margins(s, n) {
  if (n.hasChildren) return [];
  const { text, node } = s.opts, k = s.kOf(n.id), r = s.rects.get(n.id), c = mid(r), rows = String(n.label ?? '').split('\n');
  const w = Math.max(...rows.map((l) => textWidth(l, text.node))) * k, h = rows.length * LINE * k, label = { x: c[0] - w / 2, y: c[1] - h / 2, width: w, height: h };
  const pad = n.shape && n.shape !== 'rect' ? node.shapePadding : node.padding, below = label.y + h, room = text.detailPadding * k;
  return [
    box(label, TEXT_COLOR, { ...DASH, 'stroke-opacity': s.faint, 'data-label': n.id }), box(grow(label, pad * k), GAP_COLOR, { ...DASH, 'stroke-opacity': s.faint, 'data-margin': n.id }),
    // onde cabe o detalhe, uma linha dele por vez
    ...(n.detail ? [box({ x: r.x + room, y: below, width: r.width - 2 * room, height: r.y + r.height - room - below }, TEXT_COLOR, { 'data-detail': n.id }), ...gauge([r.x + room, below], [r.x + room, below + text.detailLine * k], s.mark * k, k)] : []),
  ];
}

// O vão entre duas caixas, no eixo em que uma olha para a outra: [de, até], ou null.
function gapBetween(p, q) {
  const over = (a, b, c, d) => Math.min(b, d) - Math.max(a, c), middle = (a, b, c, d) => (Math.max(a, c) + Math.min(b, d)) / 2;
  const x = over(p.x, p.x + p.width, q.x, q.x + q.width), y = over(p.y, p.y + p.height, q.y, q.y + q.height);
  if (x > 0 === y > 0) return null;
  if (x > 0) { const at = middle(p.x, p.x + p.width, q.x, q.x + q.width), [a, b] = p.y < q.y ? [p, q] : [q, p]; return [[at, a.y + a.height], [at, b.y]]; }
  const at = middle(p.y, p.y + p.height, q.y, q.y + q.height), [a, b] = p.x < q.x ? [p, q] : [q, p];
  return [[a.x + a.width, at], [b.x, at]];
}

function betweenNodes(s) {
  const linked = new Set(s.edges.filter(s.mine).flatMap((e) => [`${e.source}\u0000${e.target}`, `${e.target}\u0000${e.source}`]));
  return s.nodes.flatMap((n, i) => s.nodes.slice(i + 1).flatMap((m) => {
    if (n.parent !== m.parent || s.gaps.some((g) => !g.side && [g.a, g.b].includes(n.id) && [g.a, g.b].includes(m.id))) return [];
    const k = s.kOf(n.id), pad = 2 * s.opts.collision.nodePad * k, gap = gapBetween(s.rects.get(n.id), s.rects.get(m.id));
    if (!gap) return [];
    const long = Math.hypot(gap[1][0] - gap[0][0], gap[1][1] - gap[0][1]), touching = long <= pad + s.opts.view.seen * k;
    if (!touching && !linked.has(`${n.id}\u0000${m.id}`)) return [];
    if (s.nodes.some((o) => o !== n && o !== m && o.parent === n.parent && crosses(gap.map(([x, y]) => ({ x, y })), s.rects.get(o.id)))) return [];
    return gauge(...gap, s.mark * k, k, touching ? ' · folga' : '', { 'data-gap': `${n.id} ${m.id}` });
  }));
}

// A largura de um corredor entre `r` e `q`, no eixo dele: na altura em que os dois estão de
// frente, ou a meio caminho entre eles.
function across(r, q, axis) {
  const [t, long, size] = axis === 'x' ? ['y', 'height', 'width'] : ['x', 'width', 'height'], at = (Math.max(r[t], q[t]) + Math.min(r[t] + r[long], q[t] + q[long])) / 2;
  const [from, to] = [r[axis] + r[size], q[axis]];
  return to > from ? (axis === 'x' ? [[from, at], [to, at]] : [[at, from], [at, to]]) : null;
}

// O vão que alguém pediu: entre dois nós, entre um nó e um texto, ou até a parede. Só diz
// «ponta», ou «linhas» num corredor, quando é isso que decide a distância.
function openedGaps(s) {
  return s.gaps.filter((g) => !g.size).flatMap(({ edge, a, b, side, axis, gap: asked }) => {
    const at = (id) => s.rects.get(id) ?? s.layout.routedEdges.get(id)?.text, r = at(a), q = at(b), e = s.edges.find((x) => x.id === edge);
    if (!r || !q || (e && !s.mine(e))) return [];
    const c = mid(r), wall = side && { left: [[q.x, c[1]], [r.x, c[1]]], right: [[r.x + r.width, c[1]], [q.x + q.width, c[1]]], top: [[c[0], q.y], [c[0], r.y]], bottom: [[c[0], r.y + r.height], [c[0], q.y + q.height]] }[side];
    const gap = wall || (axis ? across(r, q, axis) : gapBetween(r, q)), k = s.rects.has(a) ? s.kOf(a) : s.scaleOf(s.edges.find((x) => x.id === a));
    if (!gap) return [];
    const decides = Math.hypot(gap[1][0] - gap[0][0], gap[1][1] - gap[0][1]) <= (asked + s.opts.rules.tolerance) * k;
    return gauge(...gap, s.mark * k, k, decides ? (axis ? ' · linhas' : ' · ponta') : '', { [axis ? 'data-corridor' : 'data-opened']: `${a} ${b}` }, `aberto ${axis ? 'pelas linhas ao lado' : 'pela ponta'} de ${e ? `${e.source}–${e.target}` : edge}`);
  });
}

// Trechos paralelos de linhas diferentes, ou de uma linha e de uma parede, no mesmo
// corredor, até a maior distância que as pontas delas pedem.
function betweenLines(s) {
  const { lanes, view } = s.opts, asked = new Map(s.ends.map(({ e, A, B }) => [e.id, Math.max(A.spacing, B.spacing)]));
  const straight = (points, more) => straightOf(points, view.seen).map((x) => ({ ...x, ...more }));
  const lines = s.edges.flatMap((e) => { const re = s.layout.routedEdges.get(e.id); return re.curve ? [] : straight(re.points, { e, id: e.id, k: s.scaleOf(e), gap: asked.get(e.id) }); });
  const walls = s.open.flatMap((n) => straight(wallOf(s.rects.get(n.id)), { id: n.id, wall: true }));
  return lines.flatMap((g, i) => [...lines.slice(i + 1), ...walls].flatMap((h) => {
    const from = Math.max(g.from, h.from), to = Math.min(g.to, h.to), other = h.wall ? g : h;
    if (g.e === h.e || g.c !== h.c || to - from < lanes.together * Math.min(g.k, other.k) || Math.abs(g.at - h.at) > (g.gap + other.gap) / 2 + view.seen * g.k || (!s.mine(g.e) && !(h.e && s.mine(h.e)))) return [];
    const m = (from + to) / 2, at = (v) => (g.c === 'x' ? [v, m] : [m, v]);
    return gauge(at(g.at), at(h.at), s.mark * g.k, g.k, '', { [h.wall ? 'data-wall' : 'data-lane']: `${g.id} ${h.id}` });
  }));
}

// Em volta de quem está junto de uma linha, nó ou ponta de outra aresta: a folga com que ela
// desviou, ou a que basta a uma linha que não desvia; e, no nó, por dentro, a que o canto
// arredondado respeita.
function detours(s) {
  const { router, collision, collision: { nodePad } } = s.opts, out = new Map(), above = s.ancestors;
  if (!collision.avoidNodes) return [];
  for (const e of s.edges.filter(s.mine)) {
    const re = s.layout.routedEdges.get(e.id), k = s.scaleOf(e), part = re.step === undefined ? router.slack : router.clearance[Math.min(re.step, router.clearance.length - 1)];
    if (re.loop) continue;
    for (const n of s.nodes) {
      const own = [e.source, e.target].some((id) => id === n.id || above.get(id)?.has(n.id) || above.get(n.id)?.has(id));
      if (own || !crosses(re.points, grow(s.rects.get(n.id), nodePad * k + s.opts.view.seen))) continue;
      out.set(`${n.id} ${part}`, [
        box(grow(s.rects.get(n.id), nodePad * k * part), GAP_COLOR, { ...DASH, 'data-detour': n.id }),
        box(grow(s.rects.get(n.id), nodePad * k * router.finish), NEUTRAL, { ...DASH, 'stroke-opacity': s.faint, 'data-finish': n.id }),
        note([s.rects.get(n.id).x, s.rects.get(n.id).y - nodePad * k * part], `×${number(part)}`, GAP_COLOR, { title: `a linha passa a ×${number(part)} da folga` }),
      ]);
    }
    const { A, B } = s.ends.find((p) => p.e === e), pad = lineGap(A, B);
    for (const [id, other] of s.layout.routedEdges) for (const { node, at } of other.bodies) {
      const r = boxOf(at);
      if (id === e.id || node === e.source || node === e.target || !crosses(re.points, grow(r, pad + s.opts.view.seen))) continue;
      out.set(`${id} ${node} ${part}`, [box(grow(r, pad * part), GAP_COLOR, { ...DASH, 'data-detour-end': `${id} ${node}` })]);
    }
  }
  return [...out.values()].flat();
}

// Quanto cada laço se afasta do nó, e que medida o decidiu.
function loops(s) {
  const { loop } = s.opts;
  return s.edges.filter(s.mine).flatMap((e) => {
    const re = s.layout.routedEdges.get(e.id), r = s.rects.get(e.source), k = s.scaleOf(e);
    if (!re.loop) return [];
    const { corner: { sx, sy }, ring, pad } = re.loop, xs = re.points.map((p) => p.x), ys = re.points.map((p) => p.y);
    const x = sx > 0 ? Math.max(...xs) : Math.min(...xs), y = sy > 0 ? Math.max(...ys) : Math.min(...ys), side = sx > 0 ? r.x + r.width : r.x, top = sy > 0 ? r.y + r.height : r.y;
    const ofSide = Math.min(r.width, r.height) * loop.reach, ofPad = Math.max(loop.pads * pad, loop.least) * k, full = Math.min(ofSide, ofPad) + ring * loop.ring * k;
    const says = (l) => (l < full - s.opts.view.seen * k ? ' · vão' : ofSide < ofPad ? ' · lado' : ' · folga');
    const why = `o menor entre ×${number(loop.reach)} do lado (${lines(ofSide, k)}) e ×${number(loop.pads)} da folga, ao menos ${lines(loop.least)} (${lines(ofPad, k)}); mais ${lines(loop.ring)} por volta (${ring}); com um vizinho no caminho, ×${number(loop.fit)} do vão`;
    return [...gauge([side, y], [x, y], s.mark * k, k, says(Math.abs(x - side)), { 'data-loop': e.id }, why), ...gauge([x, top], [x, y], s.mark * k, k, says(Math.abs(y - top)), {}, why)];
  });
}

const CAUSES = { cabo: LINE_COLOR, contato: BAD, centro: NEUTRAL };
function forces(s) {
  const only = s.selectedId && new Set([s.selectedId]);
  return [
    ...s.known.centers.flatMap(({ at, scale }) => [dot(at, 2 * s.mark * scale, NEUTRAL, { 'data-center': '' }), dot(at, s.mark * scale, NEUTRAL, { fill: NEUTRAL })]),
    ...s.known.forces.filter((f) => !only || only.has(f.id)).flatMap((f) => arrow(f.at, f.force.map((v) => v * s.force * f.scale), CAUSES[f.cause] || PULL, 2 * s.mark, { 'stroke-width': 2, 'data-force': f.cause, 'data-node': f.id })),
  ];
}

// Com o motor andando, quase toda regra está «a caminho»: só fala com ele parado.
function conflicts(s) {
  if (!s.session?.settled) return [];
  return s.session.conflicts().flatMap((c) => {
    const ids = c.nodes || [c.node], rects = ids.map((id) => s.rects.get(id)).filter(Boolean);
    return [
      ...rects.map((r) => box(grow(r, s.mark), BAD, { 'stroke-width': 2, 'data-conflict': c.kind })),
      ...(rects.length > 1 ? [seg(mid(rects[0]), mid(rects[1]), BAD, { 'stroke-width': 2 })] : []),
      ...(rects[0] ? [note([rects[0].x, rects[0].y + rects[0].height], c.kind === 'rigid' ? `fora de ${c.broken.join(', ')}` : c.kind === 'order' ? `contra a ordem de ${c.region}` : 'sobrepostos', BAD, { title: conflictMessage(c) })] : []),
    ];
  });
}

function names(s) {
  const seen = (list) => (list?.length ? ` · visão: ${list.join(', ')}` : '');
  return [
    ...s.nodes.map((n) => { const r = s.rects.get(n.id); return note([r.x, r.y - s.mark * s.kOf(n.id)], `${n.id}${seen(n.layers)}`, NEUTRAL, { 'data-name': n.id }); }),
    ...s.edges.map((e) => { const p = s.layout.routedEdges.get(e.id).points, i = Math.floor((p.length - 1) / 2); return note([(p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2], `${e.source}–${e.target}${e.parallelKey ? ` (${e.parallelKey})` : ''}${seen(e.layers)}${e.onHidden === 'promote' ? ' · promote' : ''}`, NEUTRAL, { 'data-name': e.id }); }),
  ];
}

// `mostra`: as chaves da DSL que só se veem aqui. `ligada`: já vem ligada com «Debug».
export const DEBUG_LAYERS = {
  caixas: { label: 'Caixas', draw: boxes, ligada: true, mostra: ['nó.overlap', 'nó.weight', 'aresta.overlap', 'config.collision.nodePad', 'config.collision.tight', 'config.live.textGap', 'config.text.fromLine'] },
  espacos: { label: 'Espaços', draw: spaces, ligada: true, mostra: ['config.node.padding', 'config.node.shapePadding', 'config.text.detailLine', 'config.text.detailPadding', 'config.lanes.together', 'config.router.clearance', 'config.router.slack', 'config.router.finish', 'config.loop.reach', 'config.loop.pads', 'config.loop.least', 'config.loop.fit', 'config.loop.ring'] },
  containers: { label: 'Containers', draw: containers, ligada: true, mostra: ['nó.padding', 'nó.parent', 'config.container.header', 'config.container.padding', 'config.container.titleInset'] },
  regioes: { label: 'Regiões', draw: regions, ligada: true, mostra: ['nó.region', 'nó.order', 'região.shape', 'região.x', 'região.y', 'região.r', 'região.w', 'região.h', 'região.from', 'região.to', 'região.band', 'região.points', 'região.effect', 'região.k', 'região.reach', 'região.anchor', 'região.targets', 'região.order', 'região.parent', 'região.label', 'config.region.reach', 'config.rules.tolerance'] },
  pontas: { label: 'Pontas', draw: ends, mostra: ['nó.endpoints', 'aresta.start', 'aresta.end', 'ponta.snap', 'ponta.angle', 'ponta.stub', 'ponta.neck', 'ponta.spacing', 'config.endpoints.stub', 'config.endpoints.neck', 'config.endpoints.spacing', 'config.router.stubShrink'] },
  rotas: { label: 'Rotas', draw: routes, mostra: ['aresta.mode', 'aresta.radius'] },
  textos: { label: 'Textos', draw: texts, mostra: ['config.text.cutX', 'config.text.cutY', 'config.text.fromNode', 'config.text.fromLine', 'config.router.textGate', 'config.router.textMiddle'] },
  forcas: { label: 'Forças', draw: forces, mostra: [] },
  conflitos: { label: 'Conflitos', draw: conflicts, ligada: true, mostra: [] },
  nomes: { label: 'Nomes', draw: names, mostra: ['nó.viewLayers', 'aresta.viewLayers', 'aresta.onHidden'] },
};
// As chaves que o próprio desenho mostra: `region.label` é a distância do contorno ao nome dela.
export const SEEN = ['nó.label', 'nó.detail', 'nó.size', 'nó.border', 'nó.shape', 'nó.sides', 'aresta.label', 'aresta.thickness', 'ponta.style', 'região.draw', 'config.region.label'];

export const debugMarks = (layer, scene) => DEBUG_LAYERS[layer].draw(read(scene)).map((m) => ({ ...m, 'data-debug': layer }));

// `parent` é o grupo que a câmera move (`g.vp`). `layers`: as camadas ligadas.
export function renderDebug(parent, layers, scene, zoom = 1) {
  parent.querySelector('.collision-debug')?.remove();
  if (!layers?.size || !scene.ir || !scene.layout || !scene.opts) return;
  const g = document.createElementNS(SVG_NS, 'g');
  g.classList.add('collision-debug');
  for (const id of Object.keys(DEBUG_LAYERS)) if (layers.has(id)) for (const { tag, text, title, world, class: cls, ...attrs } of debugMarks(id, scene)) {
    const el = document.createElementNS(SVG_NS, tag);
    if (cls) el.setAttribute('class', cls);
    if (tag !== 'text' && !('fill' in attrs)) attrs.fill = 'none';
    if (tag !== 'text' && !world) attrs['vector-effect'] = 'non-scaling-stroke';
    if (tag === 'text') { attrs['font-size'] = scene.opts.debug.font / zoom; el.textContent = text; }
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) el.setAttribute(k, v);
    if (title) { const t = document.createElementNS(SVG_NS, 'title'); t.textContent = title; el.appendChild(t); }
    g.appendChild(el);
  }
  parent.appendChild(g);
}
