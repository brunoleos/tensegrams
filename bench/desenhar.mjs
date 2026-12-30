// Desenha uma descrição sem navegador, pelo mesmo caminho do app (app/pipeline.js):
// leitura, o que está à vista, motor até parar, rota e texto. Usado pelas medidas da
// prova e pela suíte da DSL.
import { parse } from '../src/dsl/parser.js';
import { buildIR } from '../src/dsl/ir.js';
import { parseConfig } from '../src/dsl/config.js';
import { CONTAINER_HEADER, containerTitleSize } from '../src/dsl/text-metrics.js';
import { projectIR } from '../src/controls/abstraction.js';
import { applyLayerFilter } from '../src/layout/layer-filter.js';
import { applyCollapseFilter } from '../src/layout/collapse-filter.js';
import { adapter } from '../src/layout/adapters/live/index.js';
import { buildCollisionResolver } from '../src/layout/collision.js';
import { edgeScaleFn } from '../src/layout/scale-of.js';
import { routeAll } from '../src/routing/route-all.js';
import { sampled } from '../src/routing/finish.js';

const MAX_TICKS = 3000;

// vista: { entrar: container, esconder: [camadas de visão], recolher: [containers] }
export function desenhar(dsl, { config: texto = '', vista = {}, live } = {}) {
  const lida = buildIR(parse(dsl)), lidaConfig = parseConfig(texto), config = lidaConfig.options;
  Object.assign(config.live, live);
  const ir = applyCollapseFilter(applyLayerFilter(projectIR(lida, vista.entrar || null), new Set(vista.esconder)), new Set(vista.recolher));
  const t0 = performance.now(), sessao = adapter.start(ir, config);
  let passos = 0;
  while (!sessao.settled && passos < MAX_TICKS) { sessao.tick(); passos++; }
  const motor = performance.now() - t0;
  return { ...comRotas({ lida, ir, config, sessao }), avisos: [...lida.errors, ...lida.warnings, ...lidaConfig.errors, ...lidaConfig.warnings], assentou: sessao.settled, passos, motor, vista };
}

// As rotas e a geometria de um arranjo pronto; `modo` troca o da config, sem mexer nos nós.
export function comRotas({ lida, ir, config: base, sessao }, modo) {
  const config = modo ? { ...base, router: { ...base.router, mode: modo } } : base;
  const resolver = buildCollisionResolver(ir, { avoidAllNodes: config.collision.avoidNodes, defaultWeight: config.collision.weight });
  const t0 = performance.now(), rotas = routeAll(ir, sessao, { config, resolver }), rota = performance.now() - t0;
  const scaleOf = edgeScaleFn(ir, sessao.scales);
  const nodes = ir.nodes.map((n) => {
    const rect = sessao.positions.get(n.id) || sessao.containers.get(n.id), scale = sessao.scales.get(n.id) ?? 1;
    const title = n.hasChildren && !n.collapsed ? { x: rect.x, y: rect.y, width: Math.min(rect.width, containerTitleSize(n.label).width * scale), height: CONTAINER_HEADER * scale } : null;
    return { id: n.id, parent: n.parent, container: !!n.hasChildren && !n.collapsed, rect, scale, title };
  });
  const edges = ir.edges.filter((e) => rotas.has(e.id)).map((e) => {
    const r = rotas.get(e.id);
    return { id: e.id, source: e.source, target: e.target, scale: scaleOf(e), points: r.curve ? sampled(r.points[0], r.curve) : r.points, text: e.label ? r.text || sessao.labels.get(e.id) : null, curve: !!r.curve };
  });
  return { lida, ir, config, sessao, rotas, nodes, edges, rota };
}
