// P7 (spec premissas): não há coordenada absoluta. Deslocar a cena inteira por
// um vetor qualquer desloca o resultado pelo mesmo vetor: nada no motor se
// apoia num ponto do mundo.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { startLayoutV2 } from '../../src/layout/compile-world.js';
import { EXAMPLES } from '../../src/dsl/examples.js';
import { NODE_MIN } from '../../src/dsl/text-metrics.js';

const settle = (s, max = 3000) => {
  let ended = false;
  s.on('end', () => { ended = true; });
  for (let t = 0; !ended && t < max; t++) s.tick();
  return s;
};
const rectsOf = (s) => new Map([...s.positions, ...s.containers]);

// Parte de uma cena já assentada (posições P), reaquece com alpha 0,5 em P e
// em P + T, e compara. T é múltiplo de 1/8 px para a soma em float32 ser exata.
function shiftedRun(src, T, opts = {}) {
  const base = settle(startLayoutV2(buildIR(parse(src)), opts));
  const P = new Map([...base.positions].map(([id, r]) => [id, { ...r }]));
  const run = (dx, dy, pins) => {
    const seeds = new Map([...P].map(([id, r]) => [id, { ...r, x: r.x + dx, y: r.y + dy }]));
    const userPins = pins ? new Map(pins.map((id) => [id, { x: seeds.get(id).x, y: seeds.get(id).y }])) : undefined;
    return settle(startLayoutV2(buildIR(parse(src)), { ...opts, live: { ...(opts.live || {}), seedPositions: seeds, seedAlpha: 0.5, userPins } }));
  };
  return { run, T };
}

function assertShifted(a, b, T, tol, what) {
  const A = rectsOf(a), B = rectsOf(b);
  assert.equal(A.size, B.size);
  let worst = 0;
  for (const [id, r] of A) {
    const q = B.get(id);
    worst = Math.max(worst, Math.abs(q.x - r.x - T[0]), Math.abs(q.y - r.y - T[1]),
      Math.abs(q.width - r.width), Math.abs(q.height - r.height));
  }
  assert.ok(worst <= tol, `${what}: maior desvio ${worst} px`);
}

const T = [4096.5, -2048.25];

describe('deslocar a cena desloca o resultado por igual (P7)', () => {
  for (const name of Object.keys(EXAMPLES)) {
    test(`exemplo ${name}`, () => {
      const { run } = shiftedRun(EXAMPLES[name]);
      assertShifted(run(0, 0), run(T[0], T[1]), T, 0.5, name);
    });
  }

  test('com um nó fixado na sessão longe do resto', () => {
    const src = `
connections:
  - [a, b]
  - [b, c]
  - [c, d]
a: {}
b: {}
c: {}
d: {}
`;
    const { run } = shiftedRun(src);
    assertShifted(run(0, 0, ['a']), run(T[0], T[1], ['a']), T, 0.5, 'fixado');
  });

  test('o atrator central não puxa para a origem do mundo', () => {
    // Um nó só, semeado longe da origem: sem ponto absoluto, ele não tem
    // para onde ir e fica onde nasceu.
    const s = settle(startLayoutV2(buildIR(parse('a: {}\n')), {
      live: { seedPositions: new Map([['a', { x: 5000, y: 3000, width: NODE_MIN.width, height: NODE_MIN.height }]]), seedAlpha: 1 },
    }));
    const r = s.positions.get('a');
    assert.ok(Math.abs(r.x - 5000) < 1e-3 && Math.abs(r.y - 3000) < 1e-3, `a foi para ${r.x}, ${r.y}`);
  });

  test('regiões com cada tipo de âncora', () => {
    const src = `
regions:
  nivel1: { shape: line, y: 0, anchor: members, k: rigid, order: x }
  nivel2: { shape: line, y: 10 * line, anchor: { region: nivel1 }, k: rigid }
  longe:  { shape: circle, r: 4 * line, y: -16 * line, anchor: hub, effect: repel, targets: all }
  perto:  { shape: point, anchor: { layer: grupo }, k: 2 }
  orbita: { shape: ring, r: [11 * line, 14 * line], anchor: hub, k: rigid }
connections:
  - [a, c]
  - [b, d]
  - [hub, s1]
a: { region: nivel1, order: 1 }
b: { region: nivel1, order: 2 }
c: { region: nivel2 }
d: { region: nivel2 }
hub: { viewLayers: [grupo] }
s1: { region: orbita }
s2: { region: orbita, viewLayers: [grupo] }
e: { region: perto }
`;
    const { run } = shiftedRun(src);
    assertShifted(run(0, 0), run(T[0], T[1]), T, 0.5, 'regiões');
  });
});

describe('centro da cena atravessa a edição (estado de sessão)', () => {
  const src = `
connections:
  - [a, b]
  - [b, c]
a: { weight: 1 }
b: { weight: 0 }
c: {}
`;
  test('warm restart usa o centro da sessão anterior, não o centróide atual', () => {
    const base = settle(startLayoutV2(buildIR(parse(src))));
    const c0 = base.sceneCenter;
    assert.equal(c0.length, 2);
    const seeds = new Map([...base.positions].map(([id, r]) => [id, { ...r }]));
    const far = [c0[0] + 300, c0[1] - 200];
    const s = startLayoutV2(buildIR(parse(src)), { live: { seedPositions: seeds, seedAlpha: 0.5, sceneCenter: far } });
    assert.deepEqual(s.sceneCenter, far);
    // sem o centro repassado: recalcula pelo que está na cena agora
    const s2 = startLayoutV2(buildIR(parse(src)), { live: { seedPositions: seeds, seedAlpha: 0.5 } });
    let cx = 0, cy = 0;
    for (const r of seeds.values()) { cx += r.x + r.width / 2; cy += r.y + r.height / 2; }
    assert.ok(Math.abs(s2.sceneCenter[0] - cx / seeds.size) < 1e-3);
    assert.ok(Math.abs(s2.sceneCenter[1] - cy / seeds.size) < 1e-3);
  });
  test('cold start ignora o centro repassado; valor inválido também', () => {
    const cold = startLayoutV2(buildIR(parse(src)), { live: { sceneCenter: [9999, 9999] } });
    assert.ok(Math.abs(cold.sceneCenter[0]) < 2000);
    const base = settle(startLayoutV2(buildIR(parse(src))));
    const seeds = new Map([...base.positions].map(([id, r]) => [id, { ...r }]));
    const bad = startLayoutV2(buildIR(parse(src)), { live: { seedPositions: seeds, sceneCenter: [NaN, 0] } });
    assert.ok(bad.sceneCenter.every(Number.isFinite));
  });
  test('deslocar sementes e centro juntos desloca o resultado por igual', () => {
    const base = settle(startLayoutV2(buildIR(parse(src))));
    const run = (dx, dy) => {
      const seeds = new Map([...base.positions].map(([id, r]) => [id, { ...r, x: r.x + dx, y: r.y + dy }]));
      const c = base.sceneCenter;
      return settle(startLayoutV2(buildIR(parse(src)), { live: { seedPositions: seeds, seedAlpha: 0.5, sceneCenter: [c[0] + dx, c[1] + dy] } }));
    };
    assertShifted(run(0, 0), run(T[0], T[1]), T, 0.5, 'centro repassado');
  });
});

describe('âncoras sem ponto do mundo (P7)', () => {
  // Reaquece a mesma IR em P e em P + T e compara.
  const shiftedIR = (src, patch) => {
    const mk = () => { const g = buildIR(parse(src)); patch?.(g); return g; };
    const base = settle(startLayoutV2(mk()));
    const P = new Map([...base.positions].map(([id, r]) => [id, { ...r }]));
    const at = (dx, dy) => settle(startLayoutV2(mk(), { live: {
      seedPositions: new Map([...P].map(([id, r]) => [id, { ...r, x: r.x + dx, y: r.y + dy }])), seedAlpha: 0.5,
    } }));
    return [at(0, 0), at(T[0], T[1])];
  };

  test('âncora no próprio container (a que o motor aninhado usa dentro dele) anda com a cena', () => {
    const [a, b] = shiftedIR(`
regions:
  p: { shape: point, x: -9.5 * line, anchor: members, k: rigid }
  q: { shape: point, x: 3 * line, anchor: members, k: rigid }
connections:
  - [a, b]
a: { region: p }
b: { region: q }
`, (g) => { for (const r of g.regions.values()) r.anchor = { container: true }; });
    assertShifted(a, b, T, 0.5, 'âncora no container');
    const ca = a.positions.get('a'), cb = a.positions.get('b');
    assert.ok(Math.abs(cb.x + cb.width / 2 - ca.x - ca.width / 2 - 200) < 1, 'b 200 à direita de a, sem se ampliar');
  });

  test('região sem elemento onde se apoiar não vale (não cai num ponto do mundo)', () => {
    const src = `
regions:
  vazia: { shape: rect, w: 125 * line, h: 125 * line, anchor: { layer: ninguem }, effect: repel, targets: all, k: rigid, reach: 0 }
connections:
  - [a, b]
a: {}
b: {}
`;
    const g = buildIR(parse(src));
    const s = settle(startLayoutV2(g));
    assert.ok(g.warnings.some((w) => /a camada "ninguem" não tem nós; a região não vale/.test(w.msg)), JSON.stringify(g.warnings));
    const [x, y] = shiftedIR(src);
    assertShifted(x, y, T, 0.5, 'região sem apoio');
    // sem a região, a cena é a mesma de uma descrição sem ela
    const plain = settle(startLayoutV2(buildIR(parse('connections:\n  - [a, b]\na: {}\nb: {}\n'))));
    assertShifted(s, plain, [0, 0], 0.5, 'região sem apoio ignorada');
  });
});
