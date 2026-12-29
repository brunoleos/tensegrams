// Regras das specs que nenhum outro teste prova: cada teste falha se o THEN
// do cenário citado deixar de valer.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { LINE } from '../../src/dsl/text-metrics.js';
import { DEFAULT_CONFIG } from '../../src/dsl/config.js';
import { EXAMPLES } from '../../src/dsl/examples.js';
import { startLayoutV2 } from '../../src/layout/compile-world.js';
import { startNested } from '../../src/layout/nested.js';
import { pinnedIR, startPinned } from '../_util/session-pins.js';

const ir = (src) => buildIR(parse(src));
const flow = { live: { interactionMode: 'flow' } };
function settle(s, max = 4000) {
  let ended = false;
  s.on?.('end', () => { ended = true; });
  for (let t = 0; !ended && !s.settled && t < max; t++) s.tick();
  return s;
}
const rect = (s, id) => s.positions.get(id) || s.containers.get(id);
const center = (s, id) => { const r = rect(s, id); return [r.x + r.width / 2, r.y + r.height / 2]; };
const delta = (s, a, b) => { const p = center(s, a), q = center(s, b); return [q[0] - p[0], q[1] - p[1]]; };
const near = (got, want, eps, msg) => assert.ok(Math.hypot(got[0] - want[0], got[1] - want[1]) <= eps, `${msg}: ${got} em vez de ${want}`);
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const drag = (s, id, x, y, n = 40) => { for (let i = 0; i < n; i++) { s.update({ drag: { id, x, y } }); s.tick(); } };

const PRESO = `
regions:
  p: { shape: point, x: 20 * line, anchor: a, k: rigid }
connections:
  - [a, b]
a: { label: A }
b: { label: B, region: p }
`;

describe('spec arrasto', () => {
  test('nó com ponto rígido volta ao ponto depois de solto longe dele', () => {
    const s = settle(startLayoutV2(ir(PRESO), flow));
    drag(s, 'b', 1500, 900);
    assert.ok(Math.abs(delta(s, 'a', 'b')[1]) > 100, 'o arrasto tirou o nó do ponto');
    s.update({ release: 'b' });
    for (let i = 0; i < 900; i++) s.tick();
    near(delta(s, 'a', 'b'), [20 * LINE, 0], 1, 'deslocamento de b');
  });

  test('no modo padrão, o nó preso a uma âncora arrastada só a acompanha depois de solta', () => {
    const s = settle(startLayoutV2(ir(PRESO), {}));
    const b0 = center(s, 'b');
    drag(s, 'a', 900, 700);
    near(center(s, 'b'), b0, 1e-6, 'b parado durante o arrasto');
    s.update({ release: 'a' });
    for (let i = 0; i < 900; i++) s.tick();
    near(delta(s, 'a', 'b'), [20 * LINE, 0], 1, 'b de volta ao lado da âncora');
  });

  test('modo flow: os outros nós continuam livres durante o arrasto', () => {
    const src = 'a: {}\nb: {}\n';
    const moved = (live) => {
      const s = settle(startLayoutV2(ir(src), { live }));
      const b0 = center(s, 'b');
      const r = rect(s, 'b');
      drag(s, 'a', r.x + 10, r.y + 5, 60);
      return Math.hypot(center(s, 'b')[0] - b0[0], center(s, 'b')[1] - b0[1]);
    };
    assert.ok(moved({ interactionMode: 'flow' }) > 10, 'em flow, b sai da frente');
    assert.ok(moved({ interactionMode: 'frozen' }) < 1e-6, 'em frozen, b espera');
  });
});

describe('spec regioes', () => {
  test('forças de duas regiões sobre um nó se somam', () => {
    const step = (rs) => {
      const s = startLayoutV2(ir(`
regions:
  r1: { shape: point, x: 40 * line, anchor: a, k: 2 }
  r2: { shape: point, x: 40 * line, anchor: a, k: 2 }
a: {}
b: { region: ${rs} }
`), { live: { center: 0, collision: false } });
      const x0 = center(s, 'b')[0];
      s.tick();
      return center(s, 'b')[0] - x0;
    };
    const one = step('r1');
    assert.ok(one > 0.1, `uma região puxa (${one})`);
    assert.ok(Math.abs(step('[r1, r2]') - 2 * one) < 1e-3, 'duas puxam o dobro');
  });

  test('região da raiz com targets: all não age dentro de um container', () => {
    const src = (region) => `${region}
hub: {}
fora: {}
caixa: { size: [30 * line, 20 * line] }
x: { parent: caixa }
y: { parent: caixa }
z: { parent: caixa }
`;
    const REGION = 'regions:\n  empurra: { shape: circle, r: 60 * line, anchor: caixa, effect: repel, k: rigid, reach: 0, targets: all }';
    const com = settle(startNested(ir(src(REGION)), {}));
    const sem = settle(startNested(ir(src('')), {}));
    assert.ok(Math.hypot(...delta(com, 'caixa', 'fora')) > 55 * LINE, 'a região age na raiz');
    for (const id of ['y', 'z']) near(delta(com, 'x', id), delta(sem, 'x', id), 1e-3, `${id} em relação a x`);
  });

  test('âncora de peso 1 faz um quarto da correção diante de um nó comum', () => {
    const s = startLayoutV2(ir(`
regions:
  baixo: { shape: line, y: 6 * line, anchor: hub, k: rigid }
hub: { weight: 1 }
e: { region: baixo }
`), { live: { seedPositions: new Map([['hub', { x: -70, y: -24, width: 140, height: 48 }], ['e', { x: 200, y: 276, width: 140, height: 48 }]]), seedAlpha: 0, warmKick: 0, center: 0 } });
    s.tick();
    assert.ok(Math.abs(center(s, 'hub')[1] - (300 - 6 * LINE) / 4) < 1e-6, `hub em ${center(s, 'hub')[1]}`);
  });
});

describe('spec precedencia', () => {
  test('dois nós fixados pela pessoa no mesmo ponto ficam sobrepostos, com aviso', () => {
    const s = settle(startPinned(startLayoutV2, pinnedIR('a: {}   # @0,0\nb: {}   # @0,0\n'), {}));
    near(delta(s, 'a', 'b'), [0, 0], 1e-6, 'os dois no mesmo lugar');
    assert.ok(s.conflicts().some((c) => c.kind === 'overlap'), JSON.stringify(s.conflicts()));
  });

  test('ordem contra região rígida: vale a ordem, em qualquer ordem de declaração, e avisa', () => {
    const FILA = 'fila: { shape: line, y: 0, anchor: o, k: rigid, order: x }';
    const PONTOS = ['p1: { shape: point, x: 20 * line, anchor: o, k: rigid }', 'p2: { shape: point, x: -20 * line, anchor: o, k: rigid }'];
    for (const regs of [[FILA, ...PONTOS], [...PONTOS, FILA]]) {
      const s = settle(startLayoutV2(ir(`
regions:
  ${regs.join('\n  ')}
o: { weight: 1 }
a: { region: [fila, p1], order: 1, weight: 0 }
b: { region: [fila, p2], order: 2, weight: 0 }
`), {}), 1500);
      assert.ok(center(s, 'a')[0] < center(s, 'b')[0], `a ordem vence os dois pontos (${regs[0].slice(0, 4)} primeiro)`);
      assert.ok(s.conflicts().length > 0, 'e avisa');
    }
  });
});

describe('spec sobreposicao', () => {
  test('containers na mesma camada de sobreposição levam o conteúdo junto', () => {
    const src = (o) => `
regions:
  p: { shape: point, x: 0, y: 0, anchor: c1, k: rigid }
c1: { overlap: [m], size: [20 * line, 12 * line] }
c2: { ${o}size: [20 * line, 12 * line], region: p }
x: { parent: c1 }
y: { parent: c2 }
`;
    const s = settle(startNested(ir(src('overlap: [m], ')), {}));
    assert.ok(overlaps(rect(s, 'x'), rect(s, 'y')), 'os membros ficam uns sobre os outros');
    assert.deepEqual(s.conflicts(), [], 'sem aviso');
  });

  test('pai e filho não se empurram: o membro fica dentro do container', () => {
    const s = settle(startNested(ir('caixa: { size: [30 * line, 20 * line] }\nx: { parent: caixa }\n'), {}));
    assert.ok(overlaps(rect(s, 'x'), rect(s, 'caixa')));
    assert.deepEqual(s.conflicts(), []);
  });
});

describe('spec posicionamento', () => {
  const far = (more = {}) => new Map([['a', { x: -400, y: -90, width: 144, height: 48 }], ['b', { x: 400, y: 60, width: 144, height: 48 }], ...Object.entries(more)]);
  const LINK = 'connections:\n  - [a, b]\na: {}\nb: {}\n';
  const start = (src, live = {}) => settle(startLayoutV2(ir(src), { live: { seedPositions: far(), seedAlpha: 1, center: 0, ...live } }));
  const gap = 2 * DEFAULT_CONFIG.collision.nodePad;

  test('dois nós ligados se aproximam até a folga entre eles, e param alinhados', () => {
    const [dx, dy] = delta(start(LINK), 'a', 'b').map(Math.abs);
    assert.ok(Math.min(dx, dy) < 0.5, `desalinho ${Math.min(dx, dy)}`);
    assert.ok(Math.abs(dx - 144 - gap) < 5 || Math.abs(dy - 48 - gap) < 5, `distância ${dx}, ${dy}`);
  });
  test('com `tension: 0`, a aresta não puxa ninguém', () => {
    const free = delta(start('a: {}\nb: {}\n'), 'a', 'b');
    near(delta(start(LINK, { tension: 0 }), 'a', 'b'), free, 1e-6, 'ligados, sem tração');
  });
  test('com três vizinhos parados abaixo, o nó se alinha com o do meio, e não com a média', () => {
    // uma fila sem vão em que ele caiba; `p` é bem mais largo, e puxa a média para lá
    const box = (x, y, width = 144) => ({ x, y, width, height: 48 });
    const src = 'connections:\n  - [n, p]\n  - [n, q]\n  - [n, r]\nn: {}\np: { size: [48 * line, 3 * line] }\nq: {}\nr: {}\n';
    const at = { p: box(-860, 400, 768), q: box(-80, 400), r: box(80, 400) };
    const s = start(src, { seedPositions: new Map([['n', box(300, 0)], ...Object.entries(at)]), userPins: new Map(Object.entries(at)) });
    assert.ok(Math.abs(delta(s, 'q', 'n')[0]) < 1, `a ${delta(s, 'q', 'n')[0]} do meio`);
  });
  test('o nó fixado não cede ao cabo: só o outro anda', () => {
    const pin = { x: -400, y: -90, width: 144, height: 48 }, s = start(LINK, { userPins: new Map([['a', pin]]) }), a = s.positions.get('a');
    assert.deepEqual([a.x, a.y], [pin.x, pin.y]);
    assert.ok(s.positions.get('b').x < 0, 'b veio até ele');
  });
});

describe('spec descricao', () => {
  for (const [name, src] of Object.entries(EXAMPLES)) {
    test(`exemplo ${name}: nenhum aviso, e o mesmo arranjo ao abrir duas vezes do zero`, () => {
      assert.deepEqual(ir(src).warnings, []);
      const [p, q] = [0, 1].map(() => settle(startNested(ir(src), {})));
      for (const [id, r] of p.positions) assert.deepEqual({ ...q.positions.get(id) }, { ...r }, id);
    });
  }
});
