// A linha desenhada de cada aresta, e onde o texto fica nela. Usado a cada passo do
// motor pelo pipeline (src/app/pipeline.js) e pelas ferramentas que medem o desenho
// sem navegador.
//
//   pontas (contato, direção, toco e fila: ends.js)
//     → rota de um toco ao outro, no modo da aresta (connect.js, search.js)
//       → linhas no mesmo corredor, lado a lado (lanes.js)
//         → o texto vai para um lugar livre da linha (texts.js); quem não acha volta
//           marcado, e o motor abre espaço para ele (layout/text-room.js)
//           → acabamento: raio dos vértices, ou a curva (finish.js)
//
// As pontas vêm antes, e a rota não as move: o modo diz só como a aresta dobra
// (autor, 2026-12-27). Uma cena com outro modo passa antes por todas em `manhattan`, a
// rota de medida, que decide as pontas e quem precisa de espaço: trocar o modo não move nó.

import { endsOf, choose, queue, align, throughText, MEASURE } from './ends.js';
import { connect, leastOf, legsOf, absorb } from './connect.js';
import { chooseLoops, isLoop, outerCorner, routeLoop } from './loops.js';
import { cornerRadii, curveOf, sampled } from './finish.js';
import { crosses } from './search.js';
import { separate } from './lanes.js';
import { titlesOf } from './titles.js';
import { placeTexts } from './texts.js';
import { centerOf, dist, grow, pathLength, wallOf } from './polyline.js';
import { edgeScaleFn } from '../layout/scale-of.js';
import { shareOverlap } from '../layout/collision.js';
import { edgeTextSize } from '../dsl/text-metrics.js';
import { DEFAULT_CONFIG } from '../dsl/config.js';
import { NEAR } from '../rounding.js';

// scene: { positions, containers, labels, scales } (a sessão do motor); `labels` é o
//   colisor dos textos que têm um corpo no motor: a linha passa por eles.
// opts: { config, resolver, detour, memory }. Com `detour: false`, a aresta não contorna
//   os outros nós: é o que cabe num quadro de cena grande em movimento. `memory` (um
//   objeto do chamador) guarda os contatos entre um passo e outro.
// → Map<id, { points, radii | curve, styles, loop, text, homeless, sourceAnchor, targetAnchor }>
//   `homeless`: o texto não cabe na linha; é o comprimento dela na rota de medida.
export function routeAll(ir, scene, { config = DEFAULT_CONFIG, resolver, detour = true, memory = null }) {
  // Edges may legitimately point at CONTAINERS after layer-filter promotion
  // (onHidden=promote): cada entrada de `rects` é um retângulo.
  const rects = new Map(scene.positions);
  for (const [id, rect] of scene.containers || []) rects.set(id, rect);
  const kept = scene.labels || new Map(), scaleOf = edgeScaleFn(ir, scene.scales);
  const kOf = (id) => scene.scales?.get(id) ?? 1;
  const edges = ir.edges.filter((e) => rects.has(e.source) && rects.has(e.target));
  const titles = titlesOf(ir, scene.containers, kOf, config), open = [...titles.keys()];
  const walls = open.map((id) => wallOf(rects.get(id)));
  // O texto fica no menor container que tem as duas pontas. Dos outros, só entra naqueles em
  // que a aresta entra, e se a config deixa.
  const holding = (id, c) => id === c || !!resolver.ancestors.get(id)?.has(c);
  const homeOf = (e) => {
    const own = open.filter((c) => holding(e.source, c) && holding(e.target, c)), home = own.find((c) => own.every((o) => holding(c, o)));
    const enters = (c) => own.includes(c) || (config.text.enter && (holding(e.source, c) || holding(e.target, c)));
    return { inside: home && rects.get(home), outside: open.filter((c) => !enters(c)).map((c) => rects.get(c)) };
  };
  const texts = edges.filter((e) => e.label || kept.has(e.id)).map((e) => {
    const k = scaleOf(e), size = kept.get(e.id) || Object.fromEntries(Object.entries(edgeTextSize(e.label, config)).map(([d, v]) => [d, v * k]));
    return { id: e.id, k, width: size.width, height: size.height, ...homeOf(e) };
  });
  // Um container aberto é a parede e o título: dentro dele há lugar.
  const closed = [...(scene.containers || [])].filter(([id]) => !titles.has(id)).map(([, r]) => r);
  const bodies = [...scene.positions.values(), ...closed, ...titles.values()];

  const context = { ir, scene, rects, titles, walls, scaleOf, kOf, config, resolver, detour, contacts: memory && (memory.contacts ||= new Map()) };
  // As linhas, passando pelos textos de lugar certo (`fixed`), e os outros textos nelas.
  const draw = (fixed, how) => {
    const lines = routeLines(context, fixed, how);
    const arrows = new Map([...lines].map(([id, { pair: { A, B } }]) => [id, [A, B].map((E) => (E.style === 'none' ? 0 : E.arrow))]));
    const placed = placeTexts({ texts, bodies, walls, fixed, arrows, text: config.text, lines: new Map([...lines].map(([id, l]) => [id, l.curve ? sampled(l.points[0], l.curve, config.curve.samples) : l.points])) });
    return { lines, placed };
  };
  let done = draw(kept, { mode: MEASURE });
  const homeless = new Map(done.placed.homeless.map((id) => [id, pathLength(done.lines.get(id).points) / scaleOf(done.lines.get(id).pair.e)]));
  if (edges.some((e) => (e.mode ?? config.router.mode) !== MEASURE)) {
    // No modo dela, a linha é outra. O texto que não cabe ali fica onde coube na rota de
    // medida, e a linha passa por ele.
    const pairs = [...done.lines.values()].map((l) => l.pair), spots = done.placed.boxes;
    let fixed = kept;
    for (let n = config.router.rounds; n > 0; n--) {
      done = draw(fixed, { pairs });
      const lost = done.placed.homeless.filter((id) => !homeless.has(id));
      if (!lost.length) break;
      fixed = new Map([...fixed, ...lost.map((id) => [id, spots.get(id)])]);
    }
  }
  const { lines, placed } = done;

  const out = new Map();
  for (const [id, { pair: { e, k, A, B, loop }, points, curve, near, step }] of lines) {
    const re = { points, sourceAnchor: points[0], targetAnchor: points.at(-1), styles: { start: A.style, end: B.style } };
    if (loop) re.loop = { corner: loop.corner, ring: loop.ring, pad: loop.pad };
    if (step !== undefined) re.step = step;   // a folga do desvio, para a depuração
    if (placed.boxes.has(id)) re.text = placed.boxes.get(id);
    if (homeless.has(id)) re.homeless = homeless.get(id);
    if (curve) re.curve = curve;
    else re.radii = cornerRadii(points, (e.radius ?? config.router.radius) * k, [A.arrow, B.arrow], near, config.view.seen * k);
    out.set(id, re);
  }
  return out;
}

// As linhas da cena. Cada uma passa pelo seu texto em `held` (Map<id, caixa>) e contorna os
// das outras. `mode` vale para todas; com `known`, as pontas já estão decididas. → Map<id, { pair, points, curve, near }>
function routeLines({ ir, rects, titles, walls, scaleOf, kOf, config, resolver, detour, contacts }, held, { mode: forced, pairs: known }) {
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
    for (const [id, rect] of held) if (id !== e.id) out.push({ rect, pad: pad * textGap });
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
  if (detour) for (const [id, points] of separate(lanes, (l) => l.bodies, config, walls)) out.get(id).points = points;
  return out;
}
