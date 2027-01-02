// Desenha uma descrição sem navegador, pelo mesmo caminho do app (app/pipeline.js):
// leitura, o que está à vista, motor até parar, rota e texto. Usado pelas medidas da
// prova e pela suíte da DSL.
import { parse } from '../src/dsl/parser.js';
import { buildIR } from '../src/dsl/ir.js';
import { parseConfig } from '../src/dsl/config.js';
import { projectIR } from '../src/controls/abstraction.js';
import { applyLayerFilter } from '../src/layout/layer-filter.js';
import { applyCollapseFilter } from '../src/layout/collapse-filter.js';
import { adapter } from '../src/layout/adapters/live/index.js';
import { buildCollisionResolver } from '../src/layout/collision.js';
import { edgeScaleFn } from '../src/layout/scale-of.js';
import { routeAll } from '../src/routing/route-all.js';
import { asksForRoom, createRooms } from '../src/layout/room.js';
import { titlesOf } from '../src/routing/titles.js';
import { sampled } from '../src/routing/finish.js';

const MAX_TICKS = 3000;

// vista: { entrar: container, esconder: [camadas de visão], recolher: [containers] }
export function desenhar(dsl, { config: texto = '', vista = {}, live } = {}) {
  const lidaConfig = parseConfig(texto), config = lidaConfig.options, lida = buildIR(parse(dsl), config);
  Object.assign(config.live, live);
  const ir = applyCollapseFilter(applyLayerFilter(projectIR(lida, vista.entrar || null), new Set(vista.esconder)), new Set(vista.recolher), config);
  const t0 = performance.now(), sessao = adapter.start(ir, config);
  const passos = assentar(ir, config, sessao);
  const motor = performance.now() - t0;
  return { ...comRotas({ lida, ir, config, sessao }), avisos: [...lida.errors, ...lida.warnings, ...lidaConfig.errors, ...lidaConfig.warnings], assentou: sessao.settled, passos, motor, vista };
}

// Anda até parar, e abre espaço para as pontas e os textos que não couberam, como o app. → passos
export function assentar(ir, config, sessao, max = MAX_TICKS) {
  const resolver = buildCollisionResolver(ir, { avoidAllNodes: config.collision.avoidNodes, defaultWeight: config.collision.weight });
  const abrirEspaco = createRooms(sessao, config.live.roomEvery, () => asksForRoom(ir, routeAll(ir, sessao, { config, resolver })));
  let passos = 0;
  for (;;) {
    if (!sessao.settled && passos < max) { sessao.tick(); passos++; }
    if (!abrirEspaco() && (sessao.settled || passos >= max)) return passos;
  }
}

// As rotas e a geometria de um arranjo pronto; `modo` troca o da config, sem mexer nos nós.
export function comRotas({ lida, ir, config: base, sessao }, modo) {
  const config = modo ? { ...base, router: { ...base.router, mode: modo } } : base;
  const resolver = buildCollisionResolver(ir, { avoidAllNodes: config.collision.avoidNodes, defaultWeight: config.collision.weight });
  const t0 = performance.now(), rotas = routeAll(ir, sessao, { config, resolver }), rota = performance.now() - t0;
  const scaleOf = edgeScaleFn(ir, sessao.scales);
  const titles = titlesOf(ir, sessao.containers, (id) => sessao.scales.get(id) ?? 1, config);
  const nodes = ir.nodes.map((n) => {
    const rect = sessao.positions.get(n.id) || sessao.containers.get(n.id), scale = sessao.scales.get(n.id) ?? 1;
    const title = titles.get(n.id) || null;
    return { id: n.id, parent: n.parent, container: !!n.hasChildren && !n.collapsed, rect, scale, title };
  });
  const edges = ir.edges.filter((e) => rotas.has(e.id)).map((e) => {
    const r = rotas.get(e.id);
    return { id: e.id, source: e.source, target: e.target, scale: scaleOf(e), points: r.curve ? sampled(r.points[0], r.curve, config.curve.samples) : r.points, text: e.label ? r.text || sessao.labels.get(e.id) : null, curve: !!r.curve };
  });
  return { lida, ir, config, sessao, rotas, nodes, edges, rota };
}
