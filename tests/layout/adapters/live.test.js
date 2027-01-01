import { LINE } from '../../../src/dsl/text-metrics.js';
import { NODE_MIN } from '../../_util/config.js';
import { DEFAULT_CONFIG } from '../../../src/dsl/config.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { adapter } from '../../../src/layout/adapters/live/index.js';
import { buildIR } from '../../../src/dsl/ir.js';
import { parse } from '../../../src/dsl/parser.js';
import { applyCollapseFilter } from '../../../src/layout/collapse-filter.js';
import { pinnedIR, startPinned } from '../../_util/session-pins.js';

const NODE_GAP = DEFAULT_CONFIG.collision.nodePad;

// In Node (no requestAnimationFrame), the live adapter does NOT auto-tick.
// Consumer drives it manually via session.tick() — that's what we exercise here.

function start(src) {
  const ir = pinnedIR(src);
  return startPinned(adapter.start, ir, {});
}

function runUntilSettled(session, maxTicks = 600) {
  let t = 0;
  while (session.alpha >= 0.005 && t < maxTicks) {
    session.tick();
    t++;
  }
  return t;
}

describe('live adapter — caps & lifecycle', () => {
  test('declares interactive caps', () => {
    assert.equal(adapter.caps.interactive, true);
    assert.equal(adapter.id, 'live');
  });

  test('emits initial tick and (eventually) end', async () => {
    const ir = pinnedIR(`
a: { label: A }   # @70,24
b: { label: B }   # @270,24
`);
    const session = startPinned(adapter.start, ir);
    let ticks = 0;
    session.on('tick', () => ticks++);
    await new Promise(r => session.on('end', r));
    assert.ok(ticks >= 1);
  });

  test('stop() halts further ticks', () => {
    const session = start(`
connections:
  - [a, b]

a: { label: A }
b: { label: B }
`);
    session.stop();
    const before = session.positions.get('a')?.x;
    session.tick();
    session.tick();
    const after = session.positions.get('a')?.x;
    assert.equal(before, after);
  });
});

describe('live adapter — pins', () => {
  test('pinned node stays at its pin position', () => {
    const session = start(`
connections:
  - [a, b]
  - [a, c]

a: { label: A }   # @120,104
b: { label: B }
c: { label: C }
`);
    runUntilSettled(session);
    const pa = session.positions.get('a');
    assert.equal(pa.x, 120 - NODE_MIN.width / 2);
    assert.equal(pa.y, 104 - NODE_MIN.height / 2);
  });

  test('non-pinned nodes do move from their seed', () => {
    const session = start(`
connections:
  - [a, b]
  - [b, c]

a: { label: A }
b: { label: B }
c: { label: C }
`);
    const seedA = { ...session.positions.get('a') };
    runUntilSettled(session);
    const finalA = session.positions.get('a');
    // Either x or y must change.
    assert.ok(
      Math.abs(finalA.x - seedA.x) > 0.01 || Math.abs(finalA.y - seedA.y) > 0.01,
      'expected unpinned node to move during simulation',
    );
  });
});

describe('live adapter — regiões rígidas (sempre relativas a uma âncora)', () => {
  const center = (s, id) => { const p = s.positions.get(id); return [p.x + p.width / 2, p.y + p.height / 2]; };

  test('reta vertical rígida ancorada num nó: o centro fica na reta', () => {
    const session = start(`
connections:
  - [a, b]

a: { label: A, region: { shape: line, x: 10 * line, anchor: b, k: rigid } }
b: { label: B }
`);
    runUntilSettled(session);
    assert.ok(Math.abs(center(session, 'a')[0] - center(session, 'b')[0] - 10 * LINE) < 1e-3);
  });

  test('reta horizontal rígida nos próprios membros: ficam alinhados', () => {
    const session = start(`
regions:
  linha: { shape: line, y: 0, anchor: members, k: rigid }
connections:
  - [a, b]

a: { label: A, region: linha }
b: { label: B, region: linha }
c: { label: C }
`);
    runUntilSettled(session);
    assert.ok(Math.abs(center(session, 'a')[1] - center(session, 'b')[1]) < 1e-3);
  });

  test('círculo rígido mantém o nó dentro do raio em volta da âncora', () => {
    const session = start(`
connections:
  - [hub, client]

hub: { label: Hub }   # @70,24
client: { label: Client, region: { shape: circle, r: 12 * line, anchor: hub, k: rigid } }
far: { label: Far }
`);
    runUntilSettled(session);
    const [cx, cy] = center(session, 'client');
    // O disco encolhe para o nó caber inteiro (meia-largura do nó).
    const d = Math.hypot(cx - 70, cy - 24);
    const max = 12 * LINE - NODE_MIN.width / 2;
    assert.ok(d <= max + 0.01, `expected distance ≤ ${max}, got ${d}`);
  });

  test('retângulo rígido mantém o nó inteiro dentro, centrado na âncora', () => {
    const session = start(`
connections:
  - [a, b]

a: { label: A, region: { shape: rect, w: 19 * line, h: 16 * line, anchor: b, k: rigid } }
b: { label: B, overlap: [o] }   # @570,524
c: { label: C, overlap: [o] }
`);
    runUntilSettled(session);
    const pa = session.positions.get('a');
    // retângulo de 19 × 16 linhas centrado em b (570, 524)
    const [x0, x1, y0, y1] = [570 - 9.5 * LINE, 570 + 9.5 * LINE, 524 - 8 * LINE, 524 + 8 * LINE];
    assert.ok(pa.x >= x0 - 1e-3 && pa.x + pa.width <= x1 + 1e-3, `x ${pa.x}..${pa.x + pa.width} fora de [${x0}, ${x1}]`);
    assert.ok(pa.y >= y0 - 1e-3 && pa.y + pa.height <= y1 + 1e-3, `y ${pa.y}..${pa.y + pa.height} fora de [${y0}, ${y1}]`);
  });
});

describe('live adapter — containers from children', () => {
  test('container bbox derived from member positions', () => {
    const session = start(`
outer: { label: outer }
a: { parent: outer, label: A }   # @70,24
b: { parent: outer, label: B }   # @270,124
`);
    runUntilSettled(session);
    const c = session.containers.get('outer');
    assert.ok(c, 'expected container "outer"');
    assert.ok(c.width >= 200);
    assert.ok(c.height >= 100);
  });
});

describe('live adapter — drag / release', () => {
  test('update({drag}) moves the node to the requested position', () => {
    const session = start(`
connections:
  - [a, b]

a: { label: A }
b: { label: B }
`);
    session.tick();
    session.update({ drag: { id: 'a', x: 999, y: 777 } });
    session.tick();
    const pa = session.positions.get('a');
    assert.equal(pa.x, 999);
    assert.equal(pa.y, 777);
  });

  test('release after drag returns the body to the sim (flow mode)', () => {
    const ir = pinnedIR(`
connections:
  - [a, b]
  - [b, c]

a: { label: A }
b: { label: B }
c: { label: C }
`);
    const session = startPinned(adapter.start, ir, { live: { interactionMode: 'flow' } });
    session.update({ drag: { id: 'b', x: 500, y: 500 } });
    for (let i = 0; i < 5; i++) session.tick();
    assert.equal(session.positions.get('b').x, 500);
    session.update({ release: 'b' });
    runUntilSettled(session);
    const pb = session.positions.get('b');
    assert.ok(
      Math.abs(pb.x - 500) > 1 || Math.abs(pb.y - 500) > 1,
      'expected b to move after release in flow mode',
    );
  });

  test('nó fixado na sessão: soltar sem fixar devolve o nó às forças', () => {
    const session = start(`
connections:
  - [a, b]

a: { label: A }   # @80,44
b: { label: B }
`);
    session.update({ drag: { id: 'a', x: 999, y: 999 } });
    session.tick();
    session.update({ release: 'a', pin: true });
    runUntilSettled(session);
    const pa = session.positions.get('a');
    assert.equal(pa.x, 999);
    assert.equal(pa.y, 999);
  });
});

describe('live adapter — central attractor', () => {
  test('nós livres convergem para o centro da própria cena', () => {
    const session = start(`
connections:
  - [a, b]
  - [b, c]

a: { label: A, overlap: [o] }
b: { label: B, overlap: [o] }
c: { label: C, overlap: [o] }
`);
    runUntilSettled(session);
    // Mesma camada de sobreposição → nada afasta os corpos; o atrator puxa
    // todos para o centro da cena (a média deles ao nascer, não a origem do mundo).
    const cs = ['a', 'b', 'c'].map((id) => { const p = session.positions.get(id); return [p.x + p.width / 2, p.y + p.height / 2]; });
    const mx = (cs[0][0] + cs[1][0] + cs[2][0]) / 3, my = (cs[0][1] + cs[1][1] + cs[2][1]) / 3;
    cs.forEach(([cx, cy], i) => assert.ok(Math.hypot(cx - mx, cy - my) < 40, `nó ${i} longe do centro: ${cx - mx},${cy - my}`));
  });
});

describe('live adapter — collision layers', () => {
  // Rectangle-intersection test on settled positions.
  function overlaps(a, b) {
    return !(a.x + a.width <= b.x || b.x + b.width <= a.x ||
             a.y + a.height <= b.y || b.y + b.height <= a.y);
  }
  function anyOverlap(positions) {
    const arr = Array.from(positions.values());
    for (let i = 0; i < arr.length; i++)
      for (let j = i + 1; j < arr.length; j++)
        if (overlaps(arr[i], arr[j])) return [arr[i], arr[j]];
    return null;
  }

  test('nodes sharing a collision layer settle without overlap', () => {
    const ir = pinnedIR(`
connections:
  - [hub, client1]
  - [hub, client2]
  - [hub, client3]
  - [hub, worker]
  - [worker, service]
  - [service, queue]

hub:     { label: Hub }   # @70,24
client1: { label: Client A }
client2: { label: Client B }
client3: { label: Client C }
worker:  { label: Worker }
service: { label: Service }
queue:   { label: Queue }
`);
    const session = startPinned(adapter.start, ir, {});
    runUntilSettled(session);
    const hit = anyOverlap(session.positions);
    assert.equal(hit, null, hit ? `still overlapping: ${JSON.stringify(hit)}` : '');
  });

  // Nós com uma camada de sobreposição em comum podem se sobrepor.
  test('nodes sharing an overlap layer are free to overlap', () => {
    const ir = pinnedIR(`
connections:
  - [hub, a]
  - [hub, b]

hub: { label: Hub, overlap: [o] }   # @70,24
a: { label: A, overlap: [o] }
b: { label: B, overlap: [o] }
`);
    const session = startPinned(adapter.start, ir, {});
    runUntilSettled(session);
    // Mesma camada → nada os separa: o atrator central os junta na origem,
    // sobrepostos.
    assert.equal(overlaps(session.positions.get('a'), session.positions.get('b')), true);
    assert.equal(overlaps(session.positions.get('a'), session.positions.get('hub')), true);
  });

  // Sem declarar nada, ninguém se sobrepõe.
  test('by default (no overlap layer) nodes never overlap', () => {
    const ir = pinnedIR(`
connections:
  - [hub, a]
  - [hub, b]

hub: { label: Hub }   # @70,24
a: { label: A }
b: { label: B }
`);
    const session = startPinned(adapter.start, ir, {});
    runUntilSettled(session);
    const P = session.positions;
    for (const [x, y] of [['a', 'b'], ['a', 'hub'], ['b', 'hub']]) {
      assert.equal(overlaps(P.get(x), P.get(y)), false, `${x} sobrepõe ${y}`);
    }
  });

  // Camada em comum libera só entre os membros; quem está fora continua
  // separado deles.
  test('an overlap layer frees only its members, not outsiders', () => {
    const ir = pinnedIR(`
connections:
  - [hub, a]
  - [hub, b]

hub: { label: Hub, overlap: [o] }   # @70,24
a: { label: A, overlap: [o] }
b: { label: B }
`);
    const session = startPinned(adapter.start, ir, { collision: { nodePad: 12 } });
    runUntilSettled(session);
    const P = session.positions;
    assert.equal(overlaps(P.get('a'), P.get('hub')), true, 'a e hub compartilham a camada');
    assert.equal(overlaps(P.get('b'), P.get('hub')), false, 'b está fora da camada');
    assert.equal(overlaps(P.get('b'), P.get('a')), false, 'b está fora da camada');
  });

  test('kill-switch: opts.live.collision=false disables resolution', () => {
    const ir = pinnedIR(`
connections:
  - [a, b]

a: { label: A }
b: { label: B }
`);
    const session = startPinned(adapter.start, ir, { live: { collision: false } });
    runUntilSettled(session);
    const arr = Array.from(session.positions.values());
    const overlap = arr[0].x + arr[0].width > arr[1].x && arr[1].x + arr[1].width > arr[0].x
                 && arr[0].y + arr[0].height > arr[1].y && arr[1].y + arr[1].height > arr[0].y;
    assert.equal(overlap, true);
  });

  test('both sides share a layer → split push, no overlap', () => {
    const ir = pinnedIR(`
a: { label: A }
b: { label: B }
`);
    const session = startPinned(adapter.start, ir, {});
    runUntilSettled(session);
    assert.equal(overlaps(session.positions.get('a'), session.positions.get('b')), false);
  });

  test('PADDED BBoxes (rect+nodePad) overlap at most 1 px at rest', () => {
    // The collision contract is the PADDED BBox, not the raw shape: same-layer
    // padded BBoxes must never overlap once the sim has settled. Soft impulse
    // alone is elastic and freezes with residual overlap inside the pad zone —
    // this test locks in the hard separation guarantee.
    const ir = pinnedIR(`
a: { label: A }
b: { label: B }
`);
    const session = startPinned(adapter.start, ir, {});
    runUntilSettled(session);
    const a = session.positions.get('a');
    const b = session.positions.get('b');
    const pad = NODE_GAP;
    const inflate = (r) => ({ x: r.x - pad, y: r.y - pad, width: r.width + 2 * pad, height: r.height + 2 * pad });
    const ia = inflate(a), ib = inflate(b);
    const gapX = Math.max(ib.x - (ia.x + ia.width), ia.x - (ib.x + ib.width));
    const gapY = Math.max(ib.y - (ia.y + ia.height), ia.y - (ib.y + ib.height));
    // Contato P puro (ADR-0011): a zona de folga pode ceder alguns
    // décimos de pixel no repouso; o retângulo real nunca se sobrepõe.
    assert.ok(Math.max(gapX, gapY) >= -1,
      `padded BBoxes overlap (gapX=${gapX}, gapY=${gapY}): a@(${a.x},${a.y}) b@(${b.x},${b.y})`);
  });

  test('sibling containers sharing a layer separate', () => {
    const ir = pinnedIR(`
box1: { label: box1 }
a: { parent: box1, label: A }   # @70,24
b: { parent: box1, label: B }   # @150,24
box2: { label: box2 }
c: { parent: box2, label: C }
d: { parent: box2, label: D }
`);
    const session = startPinned(adapter.start, ir, {});
    runUntilSettled(session);
    const r1 = session.containers.get('box1');
    const r2 = session.containers.get('box2');
    assert.equal(overlaps(r1, r2), false,
      `containers still overlap: ${JSON.stringify(r1)} vs ${JSON.stringify(r2)}`);
  });

  test('foreign leaf is pushed out of a container sharing its layer', () => {
    const ir = pinnedIR(`
box: { label: box }
inner1: { parent: box, label: I1 }   # @70,24
inner2: { parent: box, label: I2 }   # @150,24
loose: { label: L }
`);
    const session = startPinned(adapter.start, ir, {});
    runUntilSettled(session);
    const c = session.containers.get('box');
    const loose = session.positions.get('loose');
    assert.equal(overlaps(loose, c), false,
      `loose at ${JSON.stringify(loose)} still overlaps box ${JSON.stringify(c)}`);
  });

  test('os filhos ficam dentro do container, e ele não sai de onde nasceu', () => {
    // A caixa cresce com o conteúdo, em volta do centro onde nasceu.
    const ir = pinnedIR(`
box: { label: box }
c1: { parent: box, label: C1 }
c2: { parent: box, label: C2 }
`);
    const session = startPinned(adapter.start, ir, {});
    const mid = (r) => [r.x + r.width / 2, r.y + r.height / 2], born = mid(session.containers.get('box'));
    let ended = false;
    session.on('end', () => { ended = true; });
    for (let t = 0; !ended && t < 3000; t++) session.tick();
    assert.ok(ended, 'assenta');
    const box = session.containers.get('box');
    const now = mid(box);
    assert.ok(Math.hypot(now[0] - born[0], now[1] - born[1]) < 1e-3, `container andou de ${born} para ${now}`);
    for (const id of ['c1', 'c2']) {
      const r = session.positions.get(id);
      assert.ok(r.x >= box.x && r.y >= box.y && r.x + r.width <= box.x + box.width && r.y + r.height <= box.y + box.height, `${id} fora do container`);
    }
    assert.equal(overlaps(session.positions.get('c1'), session.positions.get('c2')), false);
  });
});

describe('live adapter — frozen mode (default)', () => {
  test('during drag, all OTHER bodies stay frozen at their current pos', () => {
    const ir = pinnedIR(`
connections:
  - [a, b]
  - [b, c]

a: { label: A }
b: { label: B }
c: { label: C }
`);
    const session = startPinned(adapter.start, ir, {}); // default: frozen
    runUntilSettled(session);
    const aBefore = { ...session.positions.get('a') };
    const cBefore = { ...session.positions.get('c') };
    session.update({ drag: { id: 'b', x: 700, y: -200 } });
    for (let i = 0; i < 20; i++) session.tick();
    const aAfter = session.positions.get('a');
    const cAfter = session.positions.get('c');
    assert.equal(aBefore.x, aAfter.x);
    assert.equal(aBefore.y, aAfter.y);
    assert.equal(cBefore.x, cAfter.x);
    assert.equal(cBefore.y, cAfter.y);
  });

  test('on release, the dropped body re-enters the sim (no drop-point pin)', () => {
    const ir = pinnedIR(`
connections:
  - [a, b]
  - [b, c]

a: { label: A }
b: { label: B }
c: { label: C }
`);
    const session = startPinned(adapter.start, ir, {});
    runUntilSettled(session);
    session.update({ drag: { id: 'b', x: 800, y: 800 } });
    for (let i = 0; i < 5; i++) session.tick();
    session.update({ release: 'b' });
    runUntilSettled(session);
    // b is no longer pinned at the drop point — it re-enters the sim and
    // the central attractor pulls it back toward the origin.
    const bAfter = session.positions.get('b');
    assert.ok(
      Math.abs(bAfter.x - 800) > 1 || Math.abs(bAfter.y - 800) > 1,
      `b should re-enter the sim after release; got ${JSON.stringify(bAfter)}`,
    );
  });

  test('a body dropped earlier still freezes during a later drag, then re-enters the sim', () => {
    const ir = pinnedIR(`
connections:
  - [a, b]
  - [b, c]

a: { label: A }
b: { label: B }
c: { label: C }
`);
    const session = startPinned(adapter.start, ir, {});
    runUntilSettled(session);
    session.update({ drag: { id: 'b', x: 800, y: 800 } });
    for (let i = 0; i < 3; i++) session.tick();
    session.update({ release: 'b' });
    runUntilSettled(session);
    const bAfterFirst = { ...session.positions.get('b') };
    // Dragging c freezes every OTHER body — including b — for the
    // duration of the drag.
    session.update({ drag: { id: 'c', x: -200, y: -200 } });
    for (let i = 0; i < 20; i++) session.tick();
    const bDuringSecond = session.positions.get('b');
    assert.equal(bDuringSecond.x, bAfterFirst.x);
    assert.equal(bDuringSecond.y, bAfterFirst.y);
    // Releasing c returns it to the sim too — nothing stays pinned.
    session.update({ release: 'c' });
    runUntilSettled(session);
    const cFinal = session.positions.get('c');
    assert.ok(
      Math.abs(cFinal.x - (-200)) > 1 || Math.abs(cFinal.y - (-200)) > 1,
      `c should re-enter the sim after release; got ${JSON.stringify(cFinal)}`,
    );
  });
});

describe('live adapter — flow mode (opt-in)', () => {
  test('release returns the dragged body to forces', () => {
    const ir = pinnedIR(`
connections:
  - [a, b]
  - [b, c]

a: { label: A }
b: { label: B }
c: { label: C }
`);
    const session = startPinned(adapter.start, ir, { live: { interactionMode: 'flow' } });
    session.update({ drag: { id: 'b', x: 600, y: 600 } });
    for (let i = 0; i < 5; i++) session.tick();
    session.update({ release: 'b' });
    runUntilSettled(session);
    const after = session.positions.get('b');
    // In flow mode, b drifts away from (600,600) under the central attractor.
    assert.ok(
      Math.abs(after.x - 600) > 5 || Math.abs(after.y - 600) > 5,
      `flow mode should let b drift; got ${JSON.stringify(after)}`,
    );
  });
});

describe('live adapter — container with all children filtered out still has a rect', () => {
  test('empty container is committed with the size its title needs', () => {
    // Container recolhido: o filho sai da IR e o container vira um nó do
    // tamanho que o título pede, seja qual for o size declarado.
    const full = pinnedIR(`
empty: { label: empty, size: [5 * line, 2 * line] }
_e_child: { parent: empty, label: ' ' }
`);
    const ir = applyCollapseFilter(full, new Set(['empty']));
    assert.ok(!ir.nodes.some((n) => n.id === '_e_child'));
    const session = startPinned(adapter.start, ir, {});
    runUntilSettled(session);
    const rect = session.containers.get('empty');
    assert.ok(rect, 'empty container must be committed');
    assert.equal(session.positions.has('empty'), false);
    assert.deepEqual([rect.width, rect.height], [NODE_MIN.width, NODE_MIN.height]);
  });

  test('empty container coexists with sibling leaves', () => {
    const ir = pinnedIR(`
empty: { label: empty }
_e_child: { parent: empty, label: ' ' }
sibling: { label: S }
`);
    const session = startPinned(adapter.start, ir, {});
    runUntilSettled(session);
    assert.ok(session.containers.get('empty'));
    assert.ok(session.positions.get('sibling'));
  });
});

describe('live adapter — warm restart via seedPositions', () => {
  // The pipeline snapshots positions before stopping the previous
  // session and passes them as `live.seedPositions` to the next, so
  // DSL/config edits don't re-explode the diagram.
  test('seeded bodies start exactly at the supplied (centered) coords', () => {
    const ir = pinnedIR(`
a: { label: A }
b: { label: B }
`);
    const seedPositions = new Map([
      ['a', { x: 100, y: 200, width: NODE_MIN.width, height: NODE_MIN.height }],
      ['b', { x: 400, y: 200, width: NODE_MIN.width, height: NODE_MIN.height }],
    ]);
    const session = startPinned(adapter.start, ir, { live: { seedPositions } });
    // Inspect the very first commit — no ticks driven yet.
    const a = session.positions.get('a');
    const b = session.positions.get('b');
    assert.equal(a.x, 100);
    assert.equal(a.y, 200);
    assert.equal(b.x, 400);
    assert.equal(b.y, 200);
  });

  test('bodies missing from the seed fall back to the circle seed', () => {
    const ir = pinnedIR(`
a: { label: A }
b: { label: B }
`);
    const seedPositions = new Map([
      ['a', { x: 500, y: 500, width: NODE_MIN.width, height: NODE_MIN.height }],
      // b absent: should not crash, should land on the circle.
    ]);
    const session = startPinned(adapter.start, ir, { live: { seedPositions } });
    const a = session.positions.get('a');
    const b = session.positions.get('b');
    assert.equal(a.x, 500);
    // b on the radius-180+ ring around the origin → far from (500,500).
    const distFromSeed = Math.hypot(b.x - 500, b.y - 500);
    assert.ok(distFromSeed > 100, `b should not be at seed pos, got ${b.x},${b.y}`);
  });

  test('warm restart starts at <=alphaKick instead of full alpha=1', () => {
    const ir = pinnedIR(`a: { label: A }`);
    const seedPositions = new Map([
      ['a', { x: 0, y: 0, width: NODE_MIN.width, height: NODE_MIN.height }],
    ]);
    const session = startPinned(adapter.start, ir, { live: { seedPositions } });
    // DEFAULTS.alphaKick is 0.5 — warm restart shouldn't exceed it
    // (no seedAlpha supplied → max(0, 0.5) = 0.5).
    assert.ok(session.alpha <= 0.5 + 1e-9,
      `warm restart alpha should be <= alphaKick (0.5), got ${session.alpha}`);
  });

  test('cold start (no seed) still uses alpha=1', () => {
    const ir = pinnedIR(`a: { label: A }`);
    const session = startPinned(adapter.start, ir, {});
    assert.ok(session.alpha >= 0.999,
      `cold start alpha should be ~1, got ${session.alpha}`);
  });

  test('seed for ids that do NOT match any body → cold start', () => {
    // Drill-in / layout-switch case: the seed snapshot belongs to a
    // different view, so the new IR shouldn't inherit the lower alpha.
    const ir = pinnedIR(`a: { label: A }`);
    const seedPositions = new Map([
      ['ghost1', { x: 100, y: 100, width: NODE_MIN.width, height: NODE_MIN.height }],
      ['ghost2', { x: 200, y: 200, width: NODE_MIN.width, height: NODE_MIN.height }],
    ]);
    const session = startPinned(adapter.start, ir, { live: { seedPositions } });
    assert.ok(session.alpha >= 0.999,
      `disjoint-seed restart should be cold, got alpha=${session.alpha}`);
  });

  test('seeded body keeps its position after settling (no drift back to origin past it)', () => {
    // Single isolated body with seed near origin → central attractor
    // already happy → no significant motion expected.
    const ir = pinnedIR(`a: { label: A }`);
    const seedPositions = new Map([
      ['a', { x: -NODE_MIN.width / 2, y: -NODE_MIN.height / 2, width: NODE_MIN.width, height: NODE_MIN.height }], // center exactly at (0,0)
    ]);
    const session = startPinned(adapter.start, ir, { live: { seedPositions } });
    runUntilSettled(session);
    const a = session.positions.get('a');
    // Centered at origin → x = -width/2, y = -height/2.
    assert.equal(a.x, -NODE_MIN.width / 2);
    assert.equal(a.y, -24);
  });
});

describe('live adapter — config knobs', () => {
  test('opts.collision.nodePad widens the gap between colliding nodes', () => {
    const src = `
a: { label: A }
b: { label: B }
`;
    const tight = startPinned(adapter.start, pinnedIR(src), { collision: { nodePad: 4 } });
    const wide  = startPinned(adapter.start, pinnedIR(src), { collision: { nodePad: 90 } });
    runUntilSettled(tight);
    runUntilSettled(wide);
    const gap = (s) => {
      const a = s.positions.get('a'), b = s.positions.get('b');
      return Math.hypot(
        (a.x + a.width / 2) - (b.x + b.width / 2),
        (a.y + a.height / 2) - (b.y + b.height / 2),
      );
    };
    assert.ok(gap(wide) > gap(tight) + 50,
      `expected larger nodePad → larger gap, got tight=${gap(tight)} wide=${gap(wide)}`);
  });
});

describe('live adapter — warmKick separado do alphaKick (R04)', () => {
  const SRC = `
connections:
  - [a, b]
a: { size: [2.5 * line, 2 * line] }
b: { size: [2.5 * line, 2 * line] }
`;
  const irOf = () => pinnedIR(SRC);

  test('warm restart (edição da DSL) parte de warmKick, não de alphaKick', () => {
    const s0 = startPinned(adapter.start, irOf(), {});
    const seed = new Map(s0.positions);
    s0.stop();
    const s1 = startPinned(adapter.start, irOf(), { live: { seedPositions: seed, seedAlpha: 0 } });
    assert.equal(s1.alpha, 0.01);
    s1.stop();
  });

  test('seedAlpha maior que warmKick é respeitado', () => {
    const s0 = startPinned(adapter.start, irOf(), {});
    const seed = new Map(s0.positions);
    s0.stop();
    const s1 = startPinned(adapter.start, irOf(), { live: { seedPositions: seed, seedAlpha: 0.3 } });
    assert.equal(s1.alpha, 0.3);
    s1.stop();
  });

  test('drag continua reaquecendo com alphaKick', () => {
    const s0 = startPinned(adapter.start, irOf(), {});
    const seed = new Map(s0.positions);
    s0.stop();
    const s1 = startPinned(adapter.start, irOf(), { live: { seedPositions: seed, seedAlpha: 0 } });
    const a = s1.positions.get('a');
    s1.update({ drag: { id: 'a', x: a.x + 10, y: a.y } });
    assert.ok(s1.alpha >= 0.5, `alpha=${s1.alpha}`);
    s1.stop();
  });
});
