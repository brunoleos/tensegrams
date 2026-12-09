// End-to-end: DSL text → parser → IR → layout adapter → router → final positions.
// No DOM; tests the pipeline as wired in main.js.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/dsl/parser.js';
import { buildIR } from '../src/dsl/ir.js';
import { getLayoutAdapter } from '../src/layout/registry.js';
import { getRouter } from '../src/routing/registry.js';
import { projectIR } from '../src/controls/abstraction.js';
import { buildCollisionResolver } from '../src/layout/collision.js';
import { applyObstacleRouting } from '../src/routing/obstacle-route.js';

// Sem requestAnimationFrame no Node, o motor é dirigido por session.tick()
// até emitir 'end' (repouso).
function settle(session, maxTicks = 3000) {
  let ended = false;
  session.on('end', () => { ended = true; });
  for (let t = 0; !ended && t < maxTicks; t++) session.tick();
  return ended;
}

async function pipeline(src, { routerId = 'orthogonal', focused = null } = {}) {
  const ir = projectIR(buildIR(parse(src)), focused);
  const adapter = await getLayoutAdapter();
  const router = await getRouter(routerId);
  const session = adapter.start(ir, {});
  assert.ok(settle(session), 'o motor assenta');
  const routed = router.route(ir, session.positions);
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

describe('pipeline — live + orthogonal', () => {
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
  region: { shape: point, x: 80, y: 44, k: rigid }
`, { routerId: 'straight' });
    assert.deepEqual(r.positions.get('a'), { x: 10, y: 20, width: 140, height: 48 });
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

describe('pipeline — every router works with the live engine', () => {
  for (const routerId of ['straight', 'orthogonal', 'curved']) {
    test(`router ${routerId} produces routed edges`, async () => {
      const r = await pipeline(SRC, { routerId });
      assert.ok(r.routed.size > 0);
    });
  }
});

describe('pipeline — collision layers + obstacle routing', () => {
  const COLL = `
connections:
  - [a, b]

a:
  label: A
  region: { shape: point, x: 70, y: 24, k: rigid }
b:
  label: B
  region: { shape: point, x: 470, y: 24, k: rigid }
blk:
  label: Block
  region: { shape: point, x: 260, y: 24, k: rigid }
`;
  // Pins put the obstacle (blk) between a and b, so this exercises real
  // obstacle routing. (blk ficava em y −30…18, fora da reta y = 24 entre as
  // âncoras: o teste nunca exercitou um desvio de verdade.)
  async function routeCOLL(routerId, src = COLL) {
    const ir = buildIR(parse(src));
    const adapter = await getLayoutAdapter();
    const router = await getRouter(routerId);
    const session = adapter.start(ir, {});
    assert.ok(settle(session));
    const rects = new Map(session.positions);
    for (const [id, rc] of session.containers) rects.set(id, rc);
    const raw = router.route(ir, rects);
    // Como no app: arestas desviam de todo nó que não é ponta (S4/V2).
    const resolver = buildCollisionResolver(ir, { avoidAllNodes: true });
    const out = applyObstacleRouting(ir, raw, rects, resolver, {
      orthogonal: routerId === 'orthogonal',
    });
    return { re: out.get(ir.edges[0].id), blk: rects.get('blk') };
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
  {
    for (const routerId of ['straight', 'orthogonal', 'curved']) {
      test(`live + ${routerId}: collision attrs route cleanly`, async () => {
        const { re, blk } = await routeCOLL(routerId);
        assert.ok(re && re.points.length >= 2, 'edge should be routed');
        if (routerId !== 'orthogonal') assertAvoids(re, blk);
      });
    }
  }
  // Regressão (M4): enforcePerpendicularLegs desfazia o desvio do A* no
  // ortogonal e a aresta atravessava blk.
  test('live + orthogonal: a aresta contorna blk', async () => {
    const { re, blk } = await routeCOLL('orthogonal');
    assertAvoids(re, blk);
  });

  // S4: aresta e nó na mesma camada de sobreposição → a aresta passa por cima.
  test('live + straight: aresta e blk na mesma camada de sobreposição → sem desvio', async () => {
    const src = COLL.replace('  region: { shape: point, x: 260, y: 24, k: rigid }\n', '  region: { shape: point, x: 260, y: 24, k: rigid }\n  overlap: [wire]\n')
      + '? [a, b]\n: { overlap: [wire] }\n';
    const { re } = await routeCOLL('straight', src);
    assert.equal(re.points.length, 2, `esperava a reta, veio ${JSON.stringify(re.points)}`);
  });

  test('overlap da aresta sobrevive junto com viewLayers', () => {
    const ir = buildIR(parse(`
connections:
  - [a, b]

? [a, b]
: { overlap: [wire], viewLayers: [net] }
`));
    assert.deepEqual([...ir.edges[0].overlap], ['wire']);
    assert.deepEqual(ir.edges[0].layers, ['net']);
  });
});
