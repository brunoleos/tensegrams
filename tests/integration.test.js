// End-to-end: DSL text → parser → IR → layout adapter → router → final positions.
// No DOM; tests the pipeline as wired in main.js.

import { NODE_MIN } from '../src/dsl/text-metrics.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { getLayoutAdapter } from '../src/layout/registry.js';
import { projectIR } from '../src/controls/abstraction.js';
import { buildCollisionResolver } from '../src/layout/collision.js';
import { routeAll } from '../src/routing/route-all.js';
import { parseConfig } from '../src/dsl/config.js';
import { MODES } from '../src/dsl/config-schema.js';
import { pinnedIR, startPinned } from './_util/session-pins.js';

// Sem requestAnimationFrame no Node, o motor é dirigido por session.tick()
// até emitir 'end' (repouso).
function settle(session, maxTicks = 3000) {
  let ended = false;
  session.on('end', () => { ended = true; });
  for (let t = 0; !ended && t < maxTicks; t++) session.tick();
  return ended;
}

// Como no app: arestas desviam de todo nó que não é ponta (spec desvio-de-nos).
const route = (ir, session, mode) => routeAll(ir, session, { config: parseConfig(`router: { mode: ${mode} }`).options, resolver: buildCollisionResolver(ir, { avoidAllNodes: true }) });

async function pipeline(src, { mode = 'manhattan', focused = null } = {}) {
  const ir = projectIR(pinnedIR(src), focused);
  const adapter = await getLayoutAdapter();
  const session = startPinned(adapter.start, ir, {});
  assert.ok(settle(session), 'o motor assenta');
  const routed = route(ir, session, mode);
  return { ir, positions: session.positions, containers: session.containers, routed };
}

const SRC = `
options:
  title: Test

connections:
  - [api, db]
  - [api, cache]
  - [api, auth]
  - [auth, worker]

api:
  label: API
  viewLayers: [public]

db:
  label: Database
  viewLayers: [data]

cache:
  label: Redis
  viewLayers: [infra]

backend:
  label: Backend
  viewLayers: [infra]

auth:
  parent: backend
  label: Auth

worker:
  parent: backend
  label: Worker
`;

describe('pipeline — live + manhattan', () => {
  test('renders all leaf nodes', async () => {
    const r = await pipeline(SRC);
    const leafIds = r.ir.nodes.filter(n => !n.hasChildren).map(n => n.id);
    for (const id of leafIds) {
      assert.ok(r.positions.has(id), `missing position for ${id}`);
    }
  });

  test('renders the container', async () => {
    const r = await pipeline(SRC);
    assert.ok(r.containers.has('backend'));
  });

  test('routes every edge', async () => {
    const r = await pipeline(SRC);
    for (const e of r.ir.edges) {
      const re = r.routed.get(e.id);
      assert.ok(re, `missing routed edge ${e.id}`);
      assert.ok(re.points.length >= 2);
    }
  });
});

describe('pipeline — live + straight', () => {
  test('respects pinned nodes', async () => {
    const r = await pipeline(`
a:
  label: A
   # @80,44
`, { mode: 'straight' });
    assert.deepEqual(r.positions.get('a'), { x: 80 - NODE_MIN.width / 2, y: 44 - NODE_MIN.height / 2, width: NODE_MIN.width, height: NODE_MIN.height });
  });
});

describe('pipeline — projection (abstraction drill-in)', () => {
  test('focused container yields only its subtree', async () => {
    const r = await pipeline(SRC, { focused: 'backend' });
    const ids = r.ir.nodes.map(n => n.id).sort();
    assert.deepEqual(ids, ['auth', 'worker']);
  });

  test('focused subtree has its single internal edge', async () => {
    const r = await pipeline(SRC, { focused: 'backend' });
    assert.equal(r.ir.edges.length, 1);
    assert.equal(r.routed.size, 1);
  });
});

describe('pipeline — todo modo funciona com o motor', () => {
  for (const mode of MODES) {
    test(`${mode}: toda aresta tem rota`, async () => {
      const r = await pipeline(SRC, { mode });
      assert.equal(r.routed.size, r.ir.edges.length);
    });
  }
});

describe('pipeline — collision layers + obstacle routing', () => {
  const COLL = `
connections:
  - [a, b]

a:
  label: A
   # @70,24
b:
  label: B
   # @470,24
blk:
  label: Block
   # @260,24
`;
  // Pins put the obstacle (blk) between a and b, so this exercises real
  // obstacle routing. (blk ficava em y −30…18, fora da reta y = 24 entre as
  // âncoras: o teste nunca exercitou um desvio de verdade.)
  async function routeCOLL(mode, src = COLL) {
    const ir = pinnedIR(src);
    const adapter = await getLayoutAdapter();
    const session = startPinned(adapter.start, ir, {});
    assert.ok(settle(session));
    return { re: route(ir, session, mode).get(ir.edges[0].id), blk: session.positions.get('blk') };
  }
  // O desvio de verdade: a rota sai da reta e nenhum trecho passa pelo
  // interior de blk (o teste antigo só conferia que havia um path).
  function assertAvoids(re, blk) {
    assert.ok(re.points.length > 2, 'a aresta desvia de blk');
    const inside = (p) => p.x > blk.x && p.x < blk.x + blk.width && p.y > blk.y && p.y < blk.y + blk.height;
    for (let i = 0; i + 1 < re.points.length; i++) {
      const p = re.points[i], q = re.points[i + 1];
      for (let k = 0; k <= 20; k++) {
        const t = k / 20;
        assert.ok(!inside({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }), `trecho ${i} atravessa blk`);
      }
    }
  }
  for (const mode of MODES) {
    test(`live + ${mode}: a aresta contorna blk`, async () => {
      const { re, blk } = await routeCOLL(mode);
      assertAvoids(re, blk);
    });
  }

  // Aresta e nó na mesma camada de sobreposição → a aresta passa por cima.
  test('live + straight: aresta e blk na mesma camada de sobreposição → sem desvio', async () => {
    const src = COLL.replace('  label: Block\n', '  label: Block\n  overlap: [wire]\n')
      + '? [a, b]\n: { overlap: [wire] }\n';
    const { re } = await routeCOLL('straight', src);
    assert.equal(re.points.length, 2, `esperava a reta, veio ${JSON.stringify(re.points)}`);
  });

  test('overlap da aresta sobrevive junto com viewLayers', () => {
    const ir = pinnedIR(`
connections:
  - [a, b]

? [a, b]
: { overlap: [wire], viewLayers: [net] }
`);
    assert.deepEqual([...ir.edges[0].overlap], ['wire']);
    assert.deepEqual(ir.edges[0].layers, ['net']);
  });
});
