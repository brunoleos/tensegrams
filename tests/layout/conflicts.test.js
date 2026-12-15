// Aviso de regras que não puderam valer juntas (ESPECIFICACAO R7, T4, seção 9).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { startLayoutV2 } from '../../src/layout/compile-world.js';
import { startNested } from '../../src/layout/nested.js';
import { conflictMessage } from '../../src/layout/conflicts.js';

const settle = (s) => {
  let ended = false;
  s.on('end', () => { ended = true; });
  for (let t = 0; !ended && t < 3000; t++) s.tick();
  assert.ok(ended, 'o motor não assentou');
  return s;
};
// Toda regra se apoia num elemento (P7): os pontos rígidos ficam presos ao
// nó `o`, que fica longe (25 linhas abaixo) para não se misturar à cena.
// x e y em linhas de texto (P8).
const run = (src, opts = {}) => settle(startLayoutV2(buildIR(parse(`${src}o: {}\n`)), opts));
const center = (s, id) => { const r = s.positions.get(id); return [r.x + r.width / 2, r.y + r.height / 2]; };
const point = (x, y, on = 'o') => `{ shape: point, x: ${x} * line, y: ${y - 25} * line, anchor: ${on}, k: rigid }`;

describe('conflitos de regras', () => {
  test('cena sem conflito: nada a avisar', () => {
    const s = run(`
regions:
  p: ${point(0, 0)}
  q: ${point(18, 0)}
connections:
  - [a, b]
a: { region: p }
b: { region: q }
`);
    assert.deepEqual(s.conflicts(), []);
  });

  test('R7: duas regiões rígidas sem ponto em comum avisam, e vale a declarada por último', () => {
    const s = run(`
regions:
  p: ${point(0, 0)}
  q: ${point(25, 0)}
  r: ${point(0, 18)}
connections:
  - [a, b]
a: { region: [p, q] }
b: { region: r }
`);
    const cs = s.conflicts();
    assert.equal(cs.length, 1, JSON.stringify(cs));
    assert.deepEqual(cs[0], { kind: 'rigid', node: 'a', regions: ['p', 'q'], broken: ['p'], pinned: false });
    // q (a última) é a que vale: o centro de a está em x 400 em relação à cena
    const [ax] = center(s, 'a'), [bx] = center(s, 'b');
    assert.ok(Math.abs(ax - bx - 400) < 1, `a em ${ax}, b em ${bx}`);
    assert.match(conflictMessage(cs[0]), /"a": as regiões rígidas p, q não têm ponto em comum; vale a declarada por último \(q\)/);
  });

  test('seção 9: dois nós fixados no mesmo lugar ficam sobrepostos e avisam', () => {
    const s = run(`
regions:
  p: ${point(0, 0)}
  q: ${point(0, 0)}
connections:
  - [a, b]
a: { region: p }
b: { region: q }
`);
    const cs = s.conflicts();
    assert.deepEqual(cs, [{ kind: 'overlap', nodes: ['a', 'b'] }]);
    assert.match(conflictMessage(cs[0]), /"a" e "b" ficaram sobrepostos/);
  });

  test('sobrepostos com camada de sobreposição em comum: não avisa', () => {
    const s = run(`
regions:
  p: ${point(0, 0)}
  q: ${point(0, 0)}
connections:
  - [a, b]
a: { region: p, overlap: [vidro] }
b: { region: q, overlap: [vidro] }
`);
    assert.deepEqual(s.conflicts(), []);
  });

  test('com live.collision: false a sobreposição não é conflito', () => {
    const s = run(`
regions:
  p: ${point(0, 0)}
  q: ${point(0, 0)}
connections:
  - [a, b]
a: { region: p }
b: { region: q }
`, { live: { collision: false } });
    assert.deepEqual(s.conflicts(), []);
  });

  test('T4: ordem contra região rígida — uma das duas fica de fora, e avisa', () => {
    // b deve vir depois de a no eixo x, mas está preso 300 à esquerda dele.
    const s = run(`
regions:
  linha: { shape: line, y: 0, anchor: members, k: rigid, order: x }
  pa: ${point(18, 0)}
  pb: ${point(0, 0)}
connections:
  - [a, b]
a: { region: [linha, pa], order: 1 }
b: { region: [linha, pb], order: 2 }
`);
    const cs = s.conflicts();
    assert.ok(cs.length > 0, 'devia avisar');
    assert.ok(cs.every((c) => c.kind === 'rigid' || c.kind === 'order'), JSON.stringify(cs));
  });

  test('nó fixado na sessão fora da sua região rígida: fixar vence, e avisa', () => {
    const SRC = `
regions:
  p: ${point(0, 0)}
connections:
  - [a, b]
a: { region: p }
b: {}
`;
    const first = run(SRC);
    const ra = first.positions.get('a');
    const pins = new Map([['a', { x: ra.x + 500, y: ra.y }]]);
    const s = run(SRC, { live: { userPins: pins, seedPositions: first.positions } });
    const cs = s.conflicts().filter((c) => c.kind === 'rigid');
    assert.equal(cs.length, 1, JSON.stringify(s.conflicts()));
    assert.equal(cs[0].pinned, true);
    assert.match(conflictMessage(cs[0]), /"a": fixado fora da região rígida p; fixar na sessão vence a região/);
  });

  const ORDERED = `
regions:
  linha: { shape: line, y: 0, anchor: members, k: rigid, order: x }
connections:
  - [a, b]
  - [b, c]
a: { region: linha, order: 1 }
b: { region: linha, order: 2 }
c: { region: linha, order: 3 }
`;
  test('ordem respeitada: nada a avisar', () => {
    assert.deepEqual(run(ORDERED).conflicts(), []);
  });

  test('ordem invertida por um nó fixado na sessão: avisa', () => {
    const first = run(ORDERED);
    const ra = first.positions.get('a');
    // a e c fixados, c bem à esquerda de a: a ordem não tem como valer (com
    // um só fixado, a ordem empurra os outros e continua valendo)
    const pins = new Map([['a', { x: ra.x, y: ra.y }], ['c', { x: ra.x - 600, y: ra.y }]]);
    const s = run(ORDERED, { live: { userPins: pins, seedPositions: first.positions } });
    const order = s.conflicts().filter((c) => c.kind === 'order');
    assert.equal(order.length, 1, JSON.stringify(s.conflicts()));
    assert.equal(order[0].region, 'linha');
  });

  test('a sessão aninhada junta os conflitos de todos os níveis', () => {
    const s = settle(startNested(buildIR(parse(`
regions:
  p: { ${point(0, 0, 'z').slice(2, -2)}, parent: g }
  q: { ${point(0, 0, 'z').slice(2, -2)}, parent: g }
connections:
  - [a, b]
  - [x, y]
g: { label: G }
x: { parent: g, region: p }
y: { parent: g, region: q }
z: { parent: g }
a: {}
b: {}
`))));
    assert.deepEqual(s.conflicts(), [{ kind: 'overlap', nodes: ['x', 'y'] }]);
  });
});

describe('conflictMessage', () => {
  test('região rígida sozinha que não pôde valer', () => {
    assert.match(conflictMessage({ kind: 'rigid', node: 'a', regions: ['p'], broken: ['p'], pinned: false }),
      /"a": a região rígida p não pôde valer/);
  });
  test('duas regiões com a última fora: não diz que a última vale', () => {
    const m = conflictMessage({ kind: 'rigid', node: 'a', regions: ['p', 'q'], broken: ['q'], pinned: false });
    assert.doesNotMatch(m, /vale a declarada por último/);
  });
  test('ordem invertida', () => {
    assert.match(conflictMessage({ kind: 'order', region: 'linha', nodes: ['a', 'b'] }),
      /região linha: "b" ficou antes de "a", contra a ordem declarada/);
  });
});
