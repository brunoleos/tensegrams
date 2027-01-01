// Aviso de regras que não puderam valer juntas (spec precedencia).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { startLayoutV2 } from '../../src/layout/compile-world.js';
import { startNested } from '../../src/layout/nested.js';
import { conflictMessage } from '../../src/layout/conflicts.js';
import { LINE } from '../../src/dsl/text-metrics.js';
import { DEFAULT_CONFIG } from '../../src/dsl/config.js';
import { pinnedIR, startPinned } from '../_util/session-pins.js';
import { withRoom } from '../_util/room.js';

const NODE_GAP = DEFAULT_CONFIG.collision.nodePad;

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
const run = (src, opts = {}) => { const ir = buildIR(parse(`${src}o: {}\n`)); return settle(startLayoutV2(ir, withRoom(ir, opts))); };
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

  test('duas regiões rígidas sem ponto em comum avisam, e vale a declarada por último', () => {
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

  test('regiões rígidas no mesmo lugar: lado a lado, o mais perto que cabem, com aviso', () => {
    const s = run(`
regions:
  p: ${point(0, 0)}
  q: ${point(0, 0)}
connections:
  - [a, b]
a: { region: p }
b: { region: q }
`);
    const [a, b] = ['a', 'b'].map((id) => s.positions.get(id)), [o] = ['o'].map((id) => center(s, id));
    const gap = Math.max(Math.abs(b.y - a.y) - a.height, Math.abs(b.x - a.x) - a.width);
    assert.ok(Math.abs(gap - 2 * NODE_GAP) < 1, `vão ${gap}`);
    const m = [(center(s, 'a')[0] + center(s, 'b')[0]) / 2 - o[0], (center(s, 'a')[1] + center(s, 'b')[1]) / 2 - o[1] + 25 * LINE];
    assert.ok(Math.hypot(...m) < 1.5 * LINE, `os dois em volta do ponto: ${m}`);
    const cs = s.conflicts();
    assert.deepEqual(cs.map((c) => [c.kind, c.node]), [['rigid', 'a'], ['rigid', 'b']]);
    assert.match(conflictMessage(cs[0]), /"a": a região rígida p não pôde valer/);
  });

  test('na mesma reta rígida, os nós se separam ao longo dela, e a regra vale', () => {
    const s = run(`
regions:
  reta: { shape: line, x: 0, anchor: o, k: rigid }
${['a', 'b', 'c'].map((id) => `${id}: { region: reta }`).join('\n')}
`);
    assert.deepEqual(s.conflicts(), []);
    const [x] = center(s, 'o');
    for (const id of ['a', 'b', 'c']) assert.ok(Math.abs(center(s, id)[0] - x) < 1, id);
  });

  test('nó preso e nó livre: anda o livre', () => {
    const s = run(`
regions:
  p: ${point(0, 0)}
a: { region: p }
b: { region: { shape: point, x: line, y: -24 * line, anchor: o, k: 40 } }
`);
    assert.deepEqual(s.conflicts(), []);
    const [ox, oy] = center(s, 'o'), [x, y] = center(s, 'a');
    assert.ok(Math.hypot(x - ox, y - oy + 25 * LINE) < 1, 'a no ponto dele');
    const a = s.positions.get('a'), b = s.positions.get('b');
    assert.ok(Math.max(Math.abs(b.y - a.y) - a.height, Math.abs(b.x - a.x) - a.width) > 2 * NODE_GAP - 1);
  });

  test('texto entre dois nós presos perto demais: os nós cedem, e o aviso diz a regra', () => {
    const s = run(`
regions:
  p: ${point(0, 0)}
  q: ${point(0, 6)}
connections:
  - [a, b]
? [a, b]
: { label: "texto" }
a: { region: p }
b: { region: q }
`);
    const [t] = [...s.labels.values()], a = s.positions.get('a'), b = s.positions.get('b');
    assert.ok(t.y >= a.y + a.height + NODE_GAP - 1 && t.y + t.height + NODE_GAP - 1 <= b.y, JSON.stringify([a, t, b]));
    const said = s.conflicts().map(conflictMessage).join('; ');
    assert.match(said, /região rígida [pq] não pôde valer/);
  });

  test('texto entre dois nós fixados perto demais pela pessoa: fica coberto, com aviso', () => {
    const ir = pinnedIR('connections:\n  - [a, b]\n? [a, b]\n: { label: "um texto" }\na: {}   # @0,0\nb: {}   # @0,50\n'), s = settle(startPinned(startLayoutV2, ir, withRoom(ir)));
    const said = s.conflicts().map(conflictMessage).join('; ');
    assert.match(said, /texto «um texto»/);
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

  test('ordem contra região rígida — uma das duas fica de fora, e avisa', () => {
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
    assert.deepEqual(s.conflicts().map((c) => [c.kind, c.node]), [['rigid', 'x'], ['rigid', 'y']]);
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
