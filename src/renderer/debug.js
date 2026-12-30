// Depuração na tela (spec depuracao): o que o motor e o roteamento sabem e o desenho
// não mostra. Uma tabela de camadas; cada uma devolve as marcas dela, e um só
// desenhista as põe na tela. `mostra` diz que chaves da DSL a camada revela, e o teste
// confere que nenhuma ficou de fora.
//
// As marcas são desenhadas em coordenadas da cena, dentro do grupo que a câmera move.
// Texto e traço têm o mesmo tamanho na tela em qualquer zoom.

import { CONTAINER_HEADER, CONTAINER_PADDING, LINE } from '../dsl/text-metrics.js';
import { queryZone, shrinkForNode } from '../layout/regions.js';
import { TOLERANCE, conflictMessage } from '../layout/conflicts.js';
import { edgeScaleFn } from '../layout/scale-of.js';
import { buildAncestors } from '../dsl/ancestry.js';
import { endsOf } from '../routing/ends.js';
import { titlesOf } from '../routing/titles.js';
import { centerOf, grow } from '../routing/polyline.js';
import { shapesOf } from './regions.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const NEUTRAL = '#94a3b8', GOOD = '#22c55e', BAD = '#ef4444', PULL = '#f59e0b', PUSH = '#fb7185', LINE_COLOR = '#38bdf8', TEXT_COLOR = '#c084fc';
const FORCE_LENGTH = 4;     // comprimento da flecha, por unidade de força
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
const number = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
function arrow(a, [dx, dy], stroke, more = {}) {
  const l = Math.hypot(dx, dy) || 1, b = [a[0] + dx, a[1] + dy], h = Math.min(6, l / 2), u = [dx / l, dy / l];
  return [seg(a, b, stroke, more), { tag: 'polygon', points: [b, [b[0] - u[0] * h - u[1] * h / 2, b[1] - u[1] * h + u[0] * h / 2], [b[0] - u[0] * h + u[1] * h / 2, b[1] - u[1] * h - u[0] * h / 2]].map((p) => p.join(',')).join(' '), stroke, fill: stroke, ...more }];
}

// ---- a cena, uma vez por quadro ----
function read({ ir, layout, opts, session, visible, selectedId }) {
  const rects = new Map([...layout.positions, ...layout.containers]), nodes = ir.nodes.filter((n) => rects.has(n.id));
  const scaleOf = edgeScaleFn(ir, layout.scales), kOf = (id) => layout.scales?.get(id) ?? 1;
  const mine = (e) => !selectedId || e.source === selectedId || e.target === selectedId;
  let ends = null, known = null;
  return {
    ir, layout, opts, session, visible, rects, nodes, scaleOf, kOf, selectedId,
    edges: ir.edges.filter((e) => layout.routedEdges.has(e.id)), mine,
    open: nodes.filter((n) => layout.containers.has(n.id) && !n.collapsed),
    titles: titlesOf(ir, layout.containers, kOf),
    get ends() { return (ends ??= endsOf(ir, rects, { endpoints: opts.endpoints, labels: new Map(), titles: this.titles, scaleOf, kOf, ancestors: buildAncestors(ir) })); },
    get known() { return (known ??= session?.inspect?.() ?? { regions: [], centers: [], forces: [], pins: new Set() }); },
  };
}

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
    out.push(box(b, color, { class: 'dbg-bbox', fill: color, 'fill-opacity': n.hasChildren ? 0 : 0.1, 'data-kind': n.hasChildren ? 'container' : 'node', 'data-node': n.id }));
    for (const l of own) {
      const step = b.width / slots.length, x = b.x + (slots.indexOf(l) + 0.5) * step, r = Math.min(step * 0.35, 14 * k);
      out.push(seg([x - r, b.y + b.height], [x + r, b.y], colors.get(l), { class: 'dbg-layer-line', 'data-layer': l, 'data-owner': n.id, 'data-coltype': 'node' }));
    }
    const says = [n.weight != null && `peso ${number(n.weight)}`, s.known.pins.has(n.id) && 'fixado'].filter(Boolean);
    if (says.length) out.push(note([b.x, b.y], says.join(' · '), color, { 'data-weight': n.id }));
  }
  for (const [id, r] of s.session?.labels || []) {
    const e = s.ir.edges.find((x) => x.id === id);
    if (e) out.push(box(grow(r, s.opts.collision.nodePad * s.opts.live.textGap * s.scaleOf(e)), TEXT_COLOR, { class: 'dbg-bbox', 'data-kind': 'text', 'data-edge': id }));
  }
  // A aresta que pode passar sobre nós: uma caixa por trecho, sem entrar nas pontas.
  for (const e of s.edges) {
    const own = [...(e.overlap || [])];
    if (!own.length) continue;
    const color = colors.get(own[0]), re = s.layout.routedEdges.get(e.id), pts = re.points, pad = 8 * s.scaleOf(e);
    pts.slice(1).forEach((q, i) => {
      const p = pts[i], l = Math.hypot(q.x - p.x, q.y - p.y) || 1, a = i ? pad : 0, z = i + 2 < pts.length ? pad : 0;
      const turn = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI, across = Math.abs(turn % 180) < 1e-6 ? 'x' : Math.abs((turn % 180) - 90) < 1e-6 || Math.abs((turn % 180) + 90) < 1e-6 ? 'y' : null;
      const r = across === 'x' ? { x: Math.min(p.x, q.x) - (q.x > p.x ? a : z), y: p.y - pad, width: l + a + z, height: 2 * pad }
        : across === 'y' ? { x: p.x - pad, y: Math.min(p.y, q.y) - (q.y > p.y ? a : z), width: 2 * pad, height: l + a + z }
          : { x: p.x - a, y: p.y - pad, width: l + a + z, height: 2 * pad };
      out.push(box(r, color, { class: 'dbg-bbox', fill: color, 'fill-opacity': 0.15, 'data-kind': 'edge-seg', 'data-edge': e.id, 'data-seg': i, ...(across ? {} : { transform: `rotate(${turn} ${p.x} ${p.y})` }) }));
    });
    const m = Math.floor((pts.length - 1) / 2), c = [(pts[m].x + (pts[m + 1] || pts[m]).x) / 2, (pts[m].y + (pts[m + 1] || pts[m]).y) / 2];
    own.forEach((l, i) => { const x = c[0] + (i - (own.length - 1) / 2) * 2.4 * pad; out.push(seg([x - pad, c[1] + pad], [x + pad, c[1] - pad], colors.get(l), { class: 'dbg-layer-line', 'data-layer': l, 'data-owner': e.id, 'data-coltype': 'node' })); });
  }
  return out;
}

function containers(s) {
  return s.open.flatMap((n) => {
    const r = s.rects.get(n.id), k = s.kOf(n.id), pad = (n.padding ?? CONTAINER_PADDING) * k, head = CONTAINER_HEADER * k;
    const child = s.ir.nodes.find((c) => c.parent === n.id), inner = child ? s.kOf(child.id) / k : 1, free = n.fromContent || {};
    const size = free.width && free.height ? 'tamanho do conteúdo' : free.width || free.height ? 'uma dimensão declarada' : 'tamanho declarado';
    return [
      box({ ...r, height: head }, LINE_COLOR, { ...DASH, 'data-header': n.id }),
      box(s.titles.get(n.id), LINE_COLOR, { fill: LINE_COLOR, 'fill-opacity': 0.12 }),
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
    const drawn = shapesOf(z, s.visible).map((el) => ({ tag: el.tagName.toLowerCase(), ...Object.fromEntries(['x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2', 'points'].map((a) => [a, el.getAttribute(a)]).filter(([, v]) => v !== null)) }));
    // O alcance: a zona crescida ou, onde ela não tem um dentro cheio, o contorno com o
    // traço da largura dele de cada lado. A regra rígida que atrai não tem alcance.
    if (r.reach > 0 && !(r.k === 'rigid' && r.effect === 'attract')) for (const d of drawn) {
      const wide = { fill: color, 'fill-opacity': 0.1, stroke: 'none', 'data-reach': r.name };
      if (z.type === 'circle' || z.type === 'point') out.push({ ...d, r: (z.r || 0) + r.reach, ...wide });
      else if (z.type === 'rect') out.push({ ...d, ...grow({ x: z.x, y: z.y, width: z.w, height: z.h }, r.reach), rx: r.reach, ...wide });
      else out.push({ ...d, stroke: color, 'stroke-width': 2 * r.reach, 'stroke-opacity': 0.1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', world: true, 'data-reach': r.name });
    }
    for (const d of drawn) out.push({ ...d, stroke: color, ...(area ? { fill: color, 'fill-opacity': 0.08 } : {}), 'data-core': r.name });
    const [ax, ay] = r.anchor, arm = 7 * k;
    out.push(seg([ax - arm, ay], [ax + arm, ay], color, { 'stroke-width': 2, 'data-anchor': r.name }), seg([ax, ay - arm], [ax, ay + arm], color, { 'stroke-width': 2 }));
    const from = queryZone(z, ax, ay);
    out.push(seg([ax, ay], [from.nx, from.ny], color, DASH));
    out.push(note([ax + arm, ay - arm], `${r.label}: ${r.effect === 'repel' ? 'repele' : 'atrai'}, ${r.k === 'rigid' ? 'rígida' : `força ${number(r.k)}`}${r.order ? `, em ordem de ${r.order}` : ''}`, color, { dy: `${-1.2 * row}em` }));
    for (const id of r.members) {
      const rect = s.rects.get(id);
      if (!rect) continue;
      const c = mid(rect), zone = r.k === 'rigid' && r.effect === 'attract' ? shrinkForNode(z, rect.width / 2, rect.height / 2) : z, q = queryZone(zone, ...c);
      const ok = r.effect === 'repel' ? !q.inside && q.d >= r.reach - TOLERANCE * k : q.inside || q.d <= TOLERANCE * k;
      out.push(seg(c, [q.nx, q.ny], ok ? GOOD : BAD, { 'data-member': id, 'data-region': r.name, 'data-ok': ok }), dot(c, 3 * k, ok ? GOOD : BAD, { fill: ok ? GOOD : BAD }));
    }
    if (r.order) {
      const row = r.members.map((id) => s.ir.nodes.find((n) => n.id === id)).filter((n) => n?.order != null && s.rects.has(n.id)).sort((a, b) => a.order - b.order);
      row.forEach((n, i) => {
        const c = mid(s.rects.get(n.id));
        out.push(note([c[0], c[1] - 6 * k], `ordem ${number(n.order)}`, color, { 'data-order': n.id }));
        if (i) { const p = mid(s.rects.get(row[i - 1].id)); out.push(...arrow(p, [c[0] - p[0], c[1] - p[1]], color, { 'stroke-opacity': 0.6 })); }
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
        out.push(c.vertex ? { tag: 'rect', x: c.x - 2.5 * k, y: c.y - 2.5 * k, width: 5 * k, height: 5 * k, stroke: PULL, 'data-contact': E.id } : dot([c.x, c.y], 3 * k, PULL, { 'data-contact': E.id }));
      }
      const per = E.geo.per, near = per.corners.find((c) => Math.hypot(c.x - p.x, c.y - p.y) < 0.6 * k) || per.at(per.nearest(p)), sign = E.inward ? -1 : 1, n = [near.nx * sign, near.ny * sign];
      const reach = Math.max(E.stub, E.arrow), turn = (a) => [p.x + (n[0] * Math.cos(a) - n[1] * Math.sin(a)) * reach, p.y + (n[0] * Math.sin(a) + n[1] * Math.cos(a)) * reach];
      if (E.angle > 0) out.push({ tag: 'polygon', points: [xy(p), ...[-1, -0.5, 0, 0.5, 1].map((f) => turn(f * E.angle))].map((q) => q.join(',')).join(' '), stroke: LINE_COLOR, 'stroke-opacity': 0.4, fill: LINE_COLOR, 'fill-opacity': 0.12, 'data-angle': E.id });
      out.push(seg(xy(p), turn(0), GOOD, { 'data-normal': E.id }));
      const l = Math.hypot(next.x - p.x, next.y - p.y) || 1, long = Math.min(E.stub, l);
      out.push(seg(xy(p), [p.x + ((next.x - p.x) * long) / l, p.y + ((next.y - p.y) * long) / l], LINE_COLOR, { 'stroke-width': 5 * k, 'stroke-opacity': 0.45, world: true, 'data-stub': E.id }));
      out.push(seg([p.x - (n[1] * E.spacing) / 2, p.y + (n[0] * E.spacing) / 2], [p.x + (n[1] * E.spacing) / 2, p.y - (n[0] * E.spacing) / 2], TEXT_COLOR, { 'data-spacing': E.id }));
      out.push(dot(xy(p), 2.5 * k, PULL, { fill: PULL, 'data-used': E.id, 'data-edge': e.id }));
    }
  }
  return out;
}

function routes(s) {
  return s.edges.filter(s.mine).flatMap((e) => {
    const re = s.layout.routedEdges.get(e.id), k = s.scaleOf(e), m = re.points[Math.floor(re.points.length / 2)];
    const out = [path(re.points, LINE_COLOR, { ...DASH, 'data-route': e.id }), ...re.points.map((p) => ({ tag: 'rect', x: p.x - 2 * k, y: p.y - 2 * k, width: 4 * k, height: 4 * k, stroke: LINE_COLOR, 'data-vertex': e.id }))];
    let from = re.points[0];
    for (const [a, b, c] of re.curve || []) { out.push(seg(xy(from), xy(a), PUSH, DASH), seg(xy(c), xy(b), PUSH, DASH), dot(xy(a), 2 * k, PUSH, { 'data-control': e.id }), dot(xy(b), 2 * k, PUSH)); from = c; }
    // O modo e o raio só se escrevem onde fogem da config.
    const says = [e.mode && `só esta: ${e.mode}`, e.radius != null && `raio de ${number(e.radius / LINE)} linha`].filter(Boolean);
    if (says.length) out.push(note([m.x + 4 * k, m.y - 4 * k], says.join(' · '), LINE_COLOR, { 'data-mode': e.id }));
    return out;
  });
}

function texts(s) {
  return s.edges.flatMap((e) => {
    const held = s.session?.labels?.get(e.id), at = s.layout.routedEdges.get(e.id).text;
    if (!held && !at) return [];
    return [
      ...(held ? [box(held, TEXT_COLOR, { ...DASH, 'data-held': e.id })] : []),
      ...(at ? [box(at, TEXT_COLOR, { fill: TEXT_COLOR, 'fill-opacity': 0.15, 'data-text': e.id })] : []),
      ...(held && at ? [seg(mid(held), mid(at), TEXT_COLOR)] : []),
    ];
  });
}

const CAUSES = { cabo: LINE_COLOR, contato: BAD, centro: NEUTRAL };
function forces(s) {
  const only = s.selectedId && new Set([s.selectedId]);
  return [
    ...s.known.centers.flatMap(({ at, scale }) => [dot(at, 9 * scale, NEUTRAL, { 'data-center': '' }), dot(at, 2 * scale, NEUTRAL, { fill: NEUTRAL })]),
    ...s.known.forces.filter((f) => !only || only.has(f.id)).flatMap((f) => arrow(f.at, f.force.map((v) => v * FORCE_LENGTH * f.scale), CAUSES[f.cause] || PULL, { 'stroke-width': 2, 'data-force': f.cause, 'data-node': f.id })),
  ];
}

// Com o motor andando, quase toda regra está «a caminho»: só fala com ele parado.
function conflicts(s) {
  if (!s.session?.settled) return [];
  return s.session.conflicts().flatMap((c) => {
    const ids = c.nodes || [c.node], rects = ids.map((id) => s.rects.get(id)).filter(Boolean);
    return [
      ...rects.map((r) => box(grow(r, 3), BAD, { 'stroke-width': 3, 'data-conflict': c.kind })),
      ...(rects.length > 1 ? [seg(mid(rects[0]), mid(rects[1]), BAD, { 'stroke-width': 2 })] : []),
      ...(rects[0] ? [note([rects[0].x, rects[0].y + rects[0].height], c.kind === 'rigid' ? `fora de ${c.broken.join(', ')}` : c.kind === 'order' ? `contra a ordem de ${c.region}` : 'sobrepostos', BAD, { title: conflictMessage(c) })] : []),
    ];
  });
}

function names(s) {
  const seen = (list) => (list?.length ? ` · visão: ${list.join(', ')}` : '');
  return [
    ...s.nodes.map((n) => { const r = s.rects.get(n.id); return note([r.x, r.y - 2 * s.kOf(n.id)], `${n.id}${seen(n.layers)}`, NEUTRAL, { 'data-name': n.id }); }),
    ...s.edges.map((e) => { const p = s.layout.routedEdges.get(e.id).points, i = Math.floor((p.length - 1) / 2); return note([(p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2], `${e.source}–${e.target}${e.parallelKey ? ` (${e.parallelKey})` : ''}${seen(e.layers)}${e.onHidden === 'promote' ? ' · promote' : ''}`, NEUTRAL, { 'data-name': e.id }); }),
  ];
}

// `mostra`: as chaves da DSL que só se veem aqui. `ligada`: já vem ligada com «Debug».
export const DEBUG_LAYERS = {
  caixas: { label: 'Caixas', draw: boxes, ligada: true, mostra: ['nó.overlap', 'nó.weight', 'aresta.overlap'] },
  containers: { label: 'Containers', draw: containers, ligada: true, mostra: ['nó.padding', 'nó.parent'] },
  regioes: { label: 'Regiões', draw: regions, ligada: true, mostra: ['nó.region', 'nó.order', 'região.shape', 'região.x', 'região.y', 'região.r', 'região.w', 'região.h', 'região.from', 'região.to', 'região.band', 'região.points', 'região.effect', 'região.k', 'região.reach', 'região.anchor', 'região.targets', 'região.order', 'região.parent', 'região.label'] },
  pontas: { label: 'Pontas', draw: ends, mostra: ['nó.endpoints', 'aresta.start', 'aresta.end', 'ponta.snap', 'ponta.angle', 'ponta.stub', 'ponta.spacing'] },
  rotas: { label: 'Rotas', draw: routes, mostra: ['aresta.mode', 'aresta.radius'] },
  textos: { label: 'Textos', draw: texts, mostra: [] },
  forcas: { label: 'Forças', draw: forces, mostra: [] },
  conflitos: { label: 'Conflitos', draw: conflicts, ligada: true, mostra: [] },
  nomes: { label: 'Nomes', draw: names, mostra: ['nó.viewLayers', 'aresta.viewLayers', 'aresta.onHidden'] },
};
// As chaves que o próprio desenho mostra.
export const SEEN = ['nó.label', 'nó.detail', 'nó.size', 'nó.border', 'nó.shape', 'nó.sides', 'aresta.label', 'aresta.thickness', 'ponta.style', 'região.draw'];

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
    if (tag === 'text') { attrs['font-size'] = 10 / zoom; el.textContent = text; }
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) el.setAttribute(k, v);
    if (title) { const t = document.createElementNS(SVG_NS, 'title'); t.textContent = title; el.appendChild(t); }
    g.appendChild(el);
  }
  parent.appendChild(g);
}
