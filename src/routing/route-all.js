// A rota desenhada de cada aresta, na ordem em que os passos dependem um do
// outro. Usado a cada passo do motor pelo pipeline (src/app/pipeline.js) e
// pelas ferramentas que medem o desenho sem navegador.
//
//   roteador do estilo → passa pelo texto → desvia de nós e textos alheios →
//   âncoras fora de container alheio → laços → pontas (contorno, ângulo, toco)

import { applyObstacleRouting } from './obstacle-route.js';
import { routeThroughTexts } from './through-text.js';
import { clipAnchorsToContainerFaces } from './clip-anchors.js';
import { isLoop, routeLoops } from './loops.js';
import { placeEndpoints } from './endpoints.js';
import { edgeScaleFn } from '../layout/scale-of.js';

// scene: { positions, containers, labels, scales } (a sessão do motor).
// opts: { router (módulo do estilo), config, resolver, detour }. Com
// `detour: false`, sem desvio nem deslizamento de pontas: é o que cabe num
// quadro de cena grande em movimento.
export function routeAll(ir, scene, { router, config = {}, resolver, detour = true }) {
  // Edges may legitimately point at CONTAINERS after layer-filter promotion
  // (onHidden=promote): routers treat each entry of `rects` as a rect.
  const rects = new Map(scene.positions);
  for (const [id, rect] of scene.containers || []) rects.set(id, rect);
  const labels = scene.labels || new Map(), scaleOf = edgeScaleFn(ir, scene.scales);
  const orthogonal = router.id === 'orthogonal';
  // Laços não passam pelos roteadores nem pelo desvio: não há direção entre um
  // nó e ele mesmo.
  const between = ir.edges.some(isLoop) ? { ...ir, edges: ir.edges.filter((e) => !isLoop(e)) } : ir;

  let routed = router.route(between, rects, config.router || {});
  const shapeOf = new Map(ir.nodes.map((n) => [n.id, n.hasChildren ? 'rect' : n.shape || 'rect']));
  routed = routeThroughTexts(between, routed, rects, labels, { router: router.id, slides: (id) => shapeOf.get(id) === 'rect' });
  if (detour) routed = applyObstacleRouting(between, routed, rects, resolver, { nodePad: config.collision?.nodePad, labels, scaleOf });
  // Single invariant: anchors never end inside a foreign container.
  const out = new Map(clipAnchorsToContainerFaces(between, routed, rects, resolver.ancestors));
  if (between !== ir) for (const [id, re] of routeLoops(ir, rects, { orthogonal, labels })) out.set(id, re);
  // Por último, as pontas: contorno da forma, ângulo de chegada, toco e colisor.
  return placeEndpoints(ir, out, rects, { router: router.id, routerOpts: config.router || {}, scaleOf, slide: detour });
}
