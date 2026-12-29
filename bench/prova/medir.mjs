// Mede a legibilidade das doze cenas da prova e dos diagramas gerados, sem
// navegador: motor até parar, rota e texto.
//
//   node bench/prova/medir.mjs [--so prova|gerados] [--ids A4,E1] [--modo straight]
//                              [--live '{"tension":0}'] [--salvar a.json] [--contra b.json]
//
// `--salvar` guarda as medidas desta versão; `--contra` compara com as de outra.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { parseConfig } from '../../src/dsl/config.js';
import { CONTAINER_HEADER, containerTitleSize } from '../../src/dsl/text-metrics.js';
import { adapter } from '../../src/layout/adapters/live/index.js';
import { buildCollisionResolver } from '../../src/layout/collision.js';
import { edgeScaleFn } from '../../src/layout/scale-of.js';
import { routeAll } from '../../src/routing/route-all.js';
import { sampled } from '../../src/routing/finish.js';
import { gerados } from './gerados.mjs';
import { MEDIDAS, comparar, medidas } from './medidas.mjs';

const args = process.argv.slice(2), arg = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? null : args[i + 1]; };
const dir = new URL('./diagramas/', import.meta.url);
const prova = () => Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.yaml')).sort().map((f) => [f.slice(0, -5), readFileSync(new URL(f, dir), 'utf8')]));
const sets = { prova, gerados }, only = arg('ids')?.split(',');
const MAX_TICKS = 3000;

export function desenhar(dsl, { modo, live } = {}) {
  const ir = buildIR(parse(dsl)), config = parseConfig(modo ? `router: { mode: ${modo} }` : '').options;
  Object.assign(config.live, live);
  const t0 = performance.now(), s = adapter.start(ir, config);
  let passos = 0;
  while (!s.settled && passos < MAX_TICKS) { s.tick(); passos++; }
  const t1 = performance.now(), resolver = buildCollisionResolver(ir, { avoidAllNodes: true });
  const routes = routeAll(ir, s, { config, resolver }), t2 = performance.now(), scaleOf = edgeScaleFn(ir, s.scales);
  const nodes = ir.nodes.map((n) => {
    const rect = s.positions.get(n.id) || s.containers.get(n.id), scale = s.scales.get(n.id) ?? 1;
    const title = n.hasChildren ? { x: rect.x, y: rect.y, width: Math.min(rect.width, containerTitleSize(n.label).width * scale), height: CONTAINER_HEADER * scale } : null;
    return { id: n.id, parent: n.parent, container: !!n.hasChildren, rect, scale, title };
  });
  const edges = ir.edges.filter((e) => routes.has(e.id)).map((e) => {
    const r = routes.get(e.id);
    return { id: e.id, source: e.source, target: e.target, scale: scaleOf(e), points: r.curve ? sampled(r.points[0], r.curve) : r.points, text: e.label ? r.text || s.labels.get(e.id) : null, curve: !!r.curve };
  });
  return { nodes, edges, passos, motor: t1 - t0, rota: t2 - t1 };
}

if (import.meta.url === `file://${process.argv[1]}`) main();

function main() {
  const out = {};
  for (const [set, load] of Object.entries(sets)) {
    if (arg('so') && arg('so') !== set) continue;
    out[set] = {};
    const tempo = { passos: 0, motor: 0, rota: 0 };
    for (const [id, dsl] of Object.entries(load())) {
      if (only && !only.includes(id)) continue;
      const d = desenhar(dsl, { modo: arg('modo'), live: arg('live') ? JSON.parse(arg('live')) : {} });
      out[set][id] = { ...medidas(d), passos: d.passos };
      for (const k in tempo) tempo[k] += d[k];
    }
    report(set, out[set], tempo);
  }
  if (arg('salvar')) writeFileSync(arg('salvar'), `${JSON.stringify(out, null, 1)}\n`);
}

function report(set, now, tempo) {
  const before = arg('contra') ? JSON.parse(readFileSync(arg('contra'), 'utf8'))[set] : now, c = comparar(before || now, now);
  const f = (v, name) => (MEDIDAS[name].media ? v.toFixed(2) : String(Math.round(v)));
  console.log(`\n${set}: ${c.cenas} cenas, ${tempo.passos} passos, ${(tempo.motor / tempo.passos).toFixed(2)} ms por passo, rota ${Math.round(tempo.rota)} ms`);
  for (const [name, l] of Object.entries(c.linhas)) {
    console.log(`  ${MEDIDAS[name].grupo.padEnd(7)}${name.padEnd(17)}${(arg('contra') ? `${f(l.antes, name)} → ` : '').padStart(9)}${f(l.depois, name).padStart(5)}${arg('contra') ? `   melhor em ${l.melhorou}, pior em ${l.piorou}` : ''}`);
  }
  if (arg('contra')) console.log(`  nota: cabo ${(100 * c.nota.cabo).toFixed(0)}%, leitor ${(100 * c.nota.leitor).toFixed(0)}% (bússola, não veredito)`);
}
