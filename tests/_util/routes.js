// Rotas de uma cena de caixas dadas, sem motor: a geometria exata do teste.
//
//   routesOf({ nodes: { a: [x, y, w, h, attrs] }, edges: [['a', 'b', attrs]],
//              config: 'yaml', texts: { 0: [x, y, w, h] }, ...opções de routeAll })
//   → [rota de cada aresta], na ordem
import { routeAll } from '../../src/routing/route-all.js';
import { buildCollisionResolver } from '../../src/layout/collision.js';
import { parseConfig } from '../../src/dsl/config.js';
import { readEndBlock } from '../../src/dsl/endpoint-params.js';

const never = (m) => { throw new Error(m); };

export const box = ([x, y, width = 144, height = 48]) => ({ x, y, width, height });

export function routesOf({ nodes, edges, config = '', texts = {}, avoid = true, scales, ...opts }) {
  const parsed = parseConfig(config);
  if (parsed.warnings.length) never(JSON.stringify(parsed.warnings));
  const parents = new Set(Object.values(nodes).map((n) => n[4]?.parent).filter(Boolean));
  const ir = {
    nodes: Object.entries(nodes).map(([id, n]) => {
      const { endpoints, overlap = [], parent = null, ...attrs } = n[4] || {};
      return { id, hasChildren: parents.has(id), parent, overlap: new Set(overlap), ...attrs, ...(endpoints && { endpoints: readEndBlock(endpoints, never, { sides: true }) }) };
    }),
    edges: edges.map(([source, target, { start = {}, end = {}, overlap = [], ...attrs } = {}], i) => ({
      id: `e${i}`, source, target, overlap: new Set(overlap), ...attrs, ends: { start: readEndBlock(start, never), end: readEndBlock(end, never) },
    })),
  };
  const all = Object.entries(nodes).map(([id, n]) => [id, box(n)]);
  const scene = {
    positions: new Map(all.filter(([id]) => !parents.has(id))), containers: new Map(all.filter(([id]) => parents.has(id))),
    scales: scales && new Map(Object.entries(scales)),
    labels: new Map(Object.entries(texts).map(([i, t]) => [`e${i}`, box(t)])),
  };
  const out = routeAll(ir, scene, { config: parsed.options, resolver: buildCollisionResolver(ir, { avoidAllNodes: avoid }), ...opts });
  return ir.edges.map((e) => out.get(e.id));
}

// Algum trecho passa pelo interior da caixa, crescida de `pad`? (Amostrado.)
export function enters(points, r, pad = 0) {
  return points.slice(1).some((q, i) => {
    const p = points[i];
    for (let k = 0; k <= 60; k++) {
      const x = p.x + ((q.x - p.x) * k) / 60, y = p.y + ((q.y - p.y) * k) / 60;
      if (x > r.x - pad + 1e-3 && x < r.x + r.width + pad - 1e-3 && y > r.y - pad + 1e-3 && y < r.y + r.height + pad - 1e-3) return true;
    }
    return false;
  });
}

// Quantas vezes duas linhas se cruzam em trechos (tocar a ponta não conta).
export function crossings(a, b) {
  const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  let n = 0;
  for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) {
    const [p, q, r, s] = [a[i - 1], a[i], b[j - 1], b[j]];
    if (side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0) n++;
  }
  return n;
}
