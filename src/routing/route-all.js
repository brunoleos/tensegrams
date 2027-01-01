// A linha desenhada de cada aresta, e onde o texto fica nela. Usado a cada passo do
// motor pelo pipeline (src/app/pipeline.js) e pelas ferramentas que medem o desenho
// sem navegador.
//
//   pontas (contato, direção, toco e fila: ends.js)
//     → rota de um toco ao outro, no modo da aresta (connect.js, search.js)
//       → linhas no mesmo corredor, lado a lado (lanes.js)
//         → o texto desliza até um lugar livre da linha (texts.js); se não há,
//           volta-se ao começo, com a linha passando pelo espaço que o motor
//           guardou para ele
//           → acabamento: raio dos vértices, ou a curva (finish.js)
//
// As pontas vêm antes, e a rota não as move: o modo diz só como a aresta dobra
// (autor, 2026-12-27). Como o lugar dos textos influi nas pontas, e depende da linha,
// uma cena com outro modo passa antes por todas em `manhattan`, que decide as pontas.

import { endsOf, choose, queue, align, throughText, MEASURE } from './ends.js';
import { connect, costOf, leastOf, legsOf, absorb } from './connect.js';
import { chooseLoops, isLoop, outerCorner, routeLoop } from './loops.js';
import { cornerRadii, curveOf, sampled } from './finish.js';
import { crosses } from './search.js';
import { separate } from './lanes.js';
import { titlesOf } from './titles.js';
import { placeTexts } from './texts.js';
import { centerOf, dist, grow } from './polyline.js';
import { edgeScaleFn } from '../layout/scale-of.js';
import { shareOverlap } from '../layout/collision.js';
import { edgeTextSize } from '../dsl/text-metrics.js';
import { DEFAULT_CONFIG } from '../dsl/config.js';
import { NEAR } from '../rounding.js';

// scene: { positions, containers, labels, scales } (a sessão do motor); `labels` é o
//   espaço guardado para cada texto.
// opts: { config, resolver, detour, memory, moving }. Com `detour: false`, a aresta
//   não contorna os outros nós: é o que cabe num quadro de cena grande em movimento.
//   `memory` (um objeto do chamador) guarda os contatos e os textos entre um passo e
//   outro; com `moving`, parte-se dos textos do passo anterior.
// → Map<id, { points, radii | curve, styles, loop, text, sourceAnchor, targetAnchor }>
export function routeAll(ir, scene, { config = DEFAULT_CONFIG, resolver, detour = true, memory = null, moving = false }) {
  // Edges may legitimately point at CONTAINERS after layer-filter promotion
  // (onHidden=promote): cada entrada de `rects` é um retângulo.
  const rects = new Map(scene.positions);
  for (const [id, rect] of scene.containers || []) rects.set(id, rect);
  const kept = scene.labels || new Map(), scaleOf = edgeScaleFn(ir, scene.scales);
  const kOf = (id) => scene.scales?.get(id) ?? 1;
  const edges = ir.edges.filter((e) => rects.has(e.source) && rects.has(e.target));
  const texts = edges.filter((e) => e.label || kept.has(e.id)).map((e) => {
    const k = scaleOf(e), size = kept.get(e.id) || Object.fromEntries(Object.entries(edgeTextSize(e.label, config)).map(([d, v]) => [d, v * k]));
    return { id: e.id, k, width: size.width, height: size.height };
  });
  const titles = titlesOf(ir, scene.containers, kOf, config);
  // Um texto pode ficar dentro de um container aberto, mas não no título dele.
  const closed = [...(scene.containers || [])].filter(([id]) => !titles.has(id)).map(([, r]) => r);
  const bodies = [...scene.positions.values(), ...closed, ...titles.values()];

  const context = { ir, scene, rects, titles, scaleOf, kOf, config, resolver, detour, contacts: memory && (memory.contacts ||= new Map()) };
  const loops = new Set(edges.filter(isLoop).map((e) => e.id));
  // Os textos que ficam no espaço guardado: os dos laços, sempre, e os que não
  // couberam na sua linha.
  const last = moving && memory?.texts;
  const held = new Set([...loops, ...(last ? memory.held : [])].filter((id) => kept.has(id)));
  const split = (boxes) => ({ fixed: new Map([...boxes].filter(([id]) => loops.has(id))), held: new Map([...boxes].filter(([id]) => !loops.has(id))) });
  // Uma rodada: as linhas, com os textos onde estavam (`boxes`), e os textos nelas.
  const once = (held, boxes, { mode = null, pairs = null }) => {
    const fixed = new Map([...held].map((id) => [id, kept.get(id)]));
    const lines = routeLines(context, new Map([...boxes, ...fixed]), fixed, { mode, pairs });
    const arrows = new Map([...lines].map(([id, { pair: { A, B } }]) => [id, [A, B].map((E) => (E.style === 'none' ? 0 : E.arrow))]));
    const placed = placeTexts({ texts, bodies, ...split(fixed), arrows, text: config.text, lines: new Map([...lines].map(([id, l]) => [id, l.curve ? sampled(l.points[0], l.curve, config.curve.samples) : l.points])) });
    return { lines, placed, held, lost: placed.homeless.filter((id) => kept.has(id)) };
  };
  const rounds = (held, last, how) => {
    const start = once(held, last || new Map(), how);
    let r = start;
    // Com a cena em movimento, o que falta fica para o passo seguinte.
    for (let n = moving ? config.router.roundsMoving : config.router.rounds; n > 1 && r.lost.length; n--) r = once(new Set([...r.held, ...r.lost]), r.placed.boxes, how);
    if (moving || how.pairs || r.lost.length) return r;
    // Quem foi preso ao espaço guardado, e ainda sai dos mesmos lados dos nós, pode caber na
    // linha agora que a ordem das pontas é outra: solta-se, e fica assim se todos cabem e
    // custa menos.
    const sides = (o, id) => { const { A, B } = o.lines.get(id).pair; return `${A.pt.side} ${B.pt.side}`; };
    const tied = new Set([...r.held].filter((id) => loops.has(id) || sides(r, id) !== sides(start, id)));
    if (tied.size === r.held.size) return r;
    const loose = once(tied, r.placed.boxes, { ...how, pairs: [...r.lines.values()].map((l) => l.pair) });
    return !loose.lost.length && priceOf(loose.lines) < priceOf(r.lines) - NEAR ? loose : r;
  };
  let done = rounds(held, last, { mode: MEASURE });
  if (memory) { memory.texts = done.placed.boxes; memory.held = done.held; }
  if (edges.some((e) => (e.mode ?? config.router.mode) !== MEASURE)) {
    done = rounds(new Set(done.held), done.placed.boxes, { pairs: [...done.lines.values()].map((l) => l.pair) });
  }
  const { lines, placed } = done;

  const out = new Map();
  for (const [id, { pair: { e, k, A, B, loop }, points, curve, near, step }] of lines) {
    const re = { points, sourceAnchor: points[0], targetAnchor: points.at(-1), styles: { start: A.style, end: B.style } };
    if (loop) re.loop = { corner: loop.corner, ring: loop.ring, pad: loop.pad };
    if (step !== undefined) re.step = step;   // a folga do desvio, para a depuração
    if (placed.boxes.has(id)) re.text = placed.boxes.get(id);
    if (curve) re.curve = curve;
    else re.radii = cornerRadii(points, (e.radius ?? config.router.radius) * k, [A.arrow, B.arrow], near, config.view.seen * k);
    out.set(id, re);
  }
  return out;
}

// O que as linhas custam, juntas: comprimento e dobras.
const priceOf = (lines) => [...lines.values()].reduce((s, { pair, points }) => s + costOf(points, pair.A.config.cost.turn * pair.k), 0);

// As linhas da cena, com os textos em `texts` (as outras arestas os contornam); as de
// `held` passam pelo seu. `mode` vale para todas; com `known`, as pontas já estão
// decididas. → Map<id, { pair, points, curve, near }>
function routeLines({ ir, rects, titles, scaleOf, kOf, config, resolver, detour, contacts }, texts, held, { mode: forced, pairs: known }) {
  const { router, collision, live: { textGap } } = config, { ancestors } = resolver;
  const pairs = known ? known.map((p) => ({ ...p, label: held.get(p.e.id) || null })) : endsOf(ir, rects, { config, labels: held, titles, scaleOf, kOf, ancestors });
  const between = pairs.filter((p) => !isLoop(p.e)), loops = pairs.filter((p) => isLoop(p.e));
  const nodeOf = new Map(ir.nodes.map((n) => [n.id, n]));
  // Quem uma aresta contorna: os nós alheios, os títulos dos containers em que ela
  // entra e os textos das outras.
  const othersOf = !detour ? null : ({ e, k, A, B }) => {
    if (!resolver.edgesWithObstacles.has(e.id)) return [];
    const pad = collision.nodePad * k, out = [];
    for (const n of ir.nodes) {
      const rect = rects.get(n.id);
      if (rect && resolver.edgeNodePair(e, n.id)) out.push({ rect, pad });
    }
    for (const [id, rect] of titles) {
      // o título do container alheio já está dentro dele; por fora, ninguém o alcança
      const end = [A, B].find((E) => E.id === id);
      if (!resolver.edgeAllowed.get(e.id)?.has(id) || (end && !end.inward) || shareOverlap(e.overlap, nodeOf.get(id).overlap)) continue;
      // quem termina nele chega até ele: a folga não passa do toco
      out.push({ rect, pad: end ? Math.min(pad, end.stub) : pad });
    }
    for (const [id, rect] of texts) if (id !== e.id) out.push({ rect, pad: pad * textGap });
    return out;
  };
  const others = new Map();
  const cached = othersOf && ((pair) => { if (!others.has(pair)) others.set(pair, othersOf(pair)); return others.get(pair); });

  if (!known) {
    choose(between, rects, { othersOf: cached, memory: contacts, ancestors });
    chooseLoops(loops, ir, rects, (id) => new Set(between.flatMap(({ A, B }) => [A, B]).filter((E) => E.id === id && E.pt.vertex).map((E) => E.pt.s)), config);
    for (const { A, B, label } of between) align(A, B, label);
    for (const { A, B, loop } of loops) A.toward = B.toward = outerCorner(A.geo.rect, loop);
    queue(pairs.flatMap(({ A, B }) => [A, B]));
  }

  const out = new Map(), lanes = [];
  for (const pair of pairs) {
    const { e, k, A, B, label } = pair, mode = forced ?? e.mode ?? router.mode, alien = cached ? cached(pair) : [];
    const via = throughText(A, B, label), same = !known && mode === MEASURE && !A.moved && !B.moved && (!via || dist(via, centerOf(label)) < NEAR);
    const r = pair.loop ? routeLoop(pair) : same ? pair.route : connect({ mode, A, B, label, via, others: alien }, legsOf(A, A.pt, mode, via || B.pt, alien), legsOf(B, B.pt, mode, via || A.pt, alien));
    const own = [A, B].filter((E) => !E.inward).map((E) => ({ rect: E.geo.rect, pad: 0 })), solid = [...alien, ...own];
    const near = solid.map((o) => grow(o.rect, o.pad * router.finish));
    let { points } = r;
    if (mode !== 'manhattan' && !pair.loop) points = absorb(points, A, B, r.a, r.b, (seg) => solid.some((o) => crosses(seg, grow(o.rect, o.pad * router.slack))));
    const line = { pair, points, near, step: r.step };
    if (mode === 'curved') line.curve = curveOf(points, r.a.d, r.b.d, [A.stub, B.stub], near, config.curve);
    if (mode === 'manhattan' && !pair.loop) {
      const pad = collision.nodePad * k * router.finish;
      lanes.push({ id: e.id, points, k, gap: (A.spacing + B.spacing) / 2, least: [leastOf(A), leastOf(B)], text: label, bodies: [...alien, ...own].map(({ rect }) => ({ rect, pad })) });
    }
    out.set(e.id, line);
  }
  if (detour) for (const [id, points] of separate(lanes, (l) => l.bodies, config)) out.get(id).points = points;
  return out;
}
