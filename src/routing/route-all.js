// A linha desenhada de cada aresta. Usado a cada passo do motor pelo pipeline
// (src/app/pipeline.js) e pelas ferramentas que medem o desenho sem navegador.
//
//   pontas (contato, direção, toco e fila: ends.js)
//     → rota de um toco ao outro, no modo da aresta (connect.js, search.js)
//       → acabamento: raio dos vértices, ou a curva (finish.js)
//
// As pontas vêm antes, e a rota não as move: o modo diz só como a aresta dobra
// (autor, 2026-12-27).

import { endsOf, choose, queue, align, throughText, MEASURE } from './ends.js';
import { connect, legsOf, absorb, SLACK } from './connect.js';
import { chooseLoops, isLoop, outerCorner, routeLoop } from './loops.js';
import { cornerRadii, curveOf } from './finish.js';
import { crosses } from './search.js';
import { centerOf, dist, grow } from './polyline.js';
import { edgeScaleFn } from '../layout/scale-of.js';
import { DEFAULT_CONFIG } from '../dsl/config.js';

// Em volta do texto de outra aresta, menos folga que em volta de um nó.
const TEXT_PAD = 0.25;
// O arredondamento e a curva mantêm esta fração da folga até os nós.
const FINISH_PAD = 0.25;

// scene: { positions, containers, labels, scales } (a sessão do motor).
// opts: { config, resolver, detour, memory }. Com `detour: false`, a aresta não
// contorna os outros nós: é o que cabe num quadro de cena grande em movimento.
// `memory` (um Map do chamador) guarda os contatos entre um passo e outro.
// → Map<id, { points, radii | curve, styles, loop, sourceAnchor, targetAnchor }>
export function routeAll(ir, scene, { config = DEFAULT_CONFIG, resolver, detour = true, memory = null }) {
  // Edges may legitimately point at CONTAINERS after layer-filter promotion
  // (onHidden=promote): cada entrada de `rects` é um retângulo.
  const rects = new Map(scene.positions);
  for (const [id, rect] of scene.containers || []) rects.set(id, rect);
  const labels = scene.labels || new Map(), scaleOf = edgeScaleFn(ir, scene.scales);
  const kOf = (id) => scene.scales?.get(id) ?? 1;
  const { router, endpoints, collision } = config, { ancestors } = resolver;
  const modeOf = (e) => e.mode ?? router.mode;

  const pairs = endsOf(ir, rects, { endpoints, labels, scaleOf, kOf, ancestors });
  const between = pairs.filter((p) => !isLoop(p.e)), loops = pairs.filter((p) => isLoop(p.e));
  // Quem uma aresta contorna: os nós alheios e os textos das outras.
  const othersOf = !detour ? null : ({ e, k }) => {
    if (!resolver.edgesWithObstacles.has(e.id)) return [];
    const pad = collision.nodePad * k, out = [];
    for (const n of ir.nodes) {
      const rect = rects.get(n.id);
      if (rect && resolver.edgeNodePair(e, n.id)) out.push({ rect, pad });
    }
    for (const [id, rect] of labels) if (id !== e.id) out.push({ rect, pad: pad * TEXT_PAD });
    return out;
  };
  const others = new Map();
  const cached = othersOf && ((pair) => { if (!others.has(pair)) others.set(pair, othersOf(pair)); return others.get(pair); });

  choose(between, rects, { othersOf: cached, memory, ancestors });
  chooseLoops(loops, ir, rects, (id) => new Set(between.flatMap(({ A, B }) => [A, B]).filter((E) => E.id === id && E.pt.vertex).map((E) => E.pt.s)));
  for (const { A, B, label } of between) align(A, B, label);
  for (const { A, B, loop } of loops) A.toward = B.toward = outerCorner(A.geo.rect, loop.corner, loop.ring);
  queue(pairs.flatMap(({ A, B }) => [A, B]));

  const out = new Map();
  for (const pair of pairs) {
    const { e, k, A, B, label } = pair, mode = modeOf(e), alien = cached ? cached(pair) : [];
    const via = throughText(A, B, label), same = mode === MEASURE && !A.moved && !B.moved && (!via || dist(via, centerOf(label)) < 1e-6);
    const r = pair.loop ? routeLoop(pair) : same ? pair.route : connect({ mode, A, B, label, via, others: alien }, legsOf(A, A.pt, mode, via || B.pt, alien), legsOf(B, B.pt, mode, via || A.pt, alien));
    const bodies = [...alien, ...[A, B].filter((E) => !E.inward).map((E) => ({ rect: E.geo.rect, pad: 0 }))];
    const near = bodies.map((o) => grow(o.rect, o.pad * FINISH_PAD));
    let { points } = r;
    if (mode !== 'manhattan' && !pair.loop) points = absorb(points, A, B, r.a, r.b, (seg) => bodies.some((o) => crosses(seg, grow(o.rect, o.pad * SLACK))));
    const re = { points, sourceAnchor: points[0], targetAnchor: points.at(-1), styles: { start: A.style, end: B.style } };
    if (pair.loop) re.loop = true;
    if (mode === 'curved') re.curve = curveOf(points, r.a.d, r.b.d, [A.stub, B.stub], near);
    else re.radii = cornerRadii(points, (e.radius ?? router.radius) * k, [A.arrow, B.arrow], near);
    out.set(e.id, re);
  }
  return out;
}
