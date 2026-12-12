// P7 (ESPECIFICACAO): não há coordenada absoluta. Deslocar a cena inteira por
// um vetor qualquer desloca o resultado pelo mesmo vetor: nada no motor se
// apoia num ponto do mundo.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { startLayoutV2 } from '../../src/layout/compile-world.js';
import { EXAMPLES } from '../../src/dsl/examples.js';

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
      live: { seedPositions: new Map([['a', { x: 5000, y: 3000, width: 140, height: 48 }]]), seedAlpha: 1 },
    }));
    const r = s.positions.get('a');
    assert.ok(Math.abs(r.x - 5000) < 1e-3 && Math.abs(r.y - 3000) < 1e-3, `a foi para ${r.x}, ${r.y}`);
  });

  test('regiões com cada tipo de âncora', () => {
    const src = `
regions:
  nivel1: { shape: line, y: 0, anchor: members, k: rigid, order: x }
  nivel2: { shape: line, y: 160, anchor: { region: nivel1 }, k: rigid }
  longe:  { shape: circle, r: 60, y: -260, anchor: scene, effect: repel, targets: all }
  perto:  { shape: point, anchor: { layer: grupo }, k: 2 }
  orbita: { shape: ring, r: [180, 220], anchor: hub, k: rigid }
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
