// Regiões no motor inteiro (compile-world): ESPECIFICACAO 6.1–6.5.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { startLayoutV2 } from '../../src/layout/compile-world.js';

const run = (src, opts = {}) => {
  const s = startLayoutV2(buildIR(parse(src)), opts);
  let ended = false;
  s.on('end', () => { ended = true; });
  for (let t = 0; !ended && t < 3000; t++) s.tick();
  return s;
};
const center = (s, id) => { const r = s.positions.get(id); return [r.x + r.width / 2, r.y + r.height / 2]; };

describe('ordem (6.5)', () => {
  // Declarados fora de ordem no YAML e ligados em estrela: o motor os
  // deixa na ordem do `order` ao longo do eixo, na reta rígida.
  const SRC = `
regions:
  nivel: { shape: line, y: 0, k: rigid, order: x }
connections:
  - [c, a]
  - [c, b]
  - [c, d]
c: { region: nivel, order: 3 }
a: { region: nivel, order: 1 }
d: { region: nivel, order: 4 }
b: { region: nivel, order: 2 }
`;
  test('na reta, na ordem declarada, sem sobreposição no eixo', () => {
    const s = run(SRC);
    const xs = ['a', 'b', 'c', 'd'].map((id) => center(s, id));
    for (const [, y] of xs) assert.ok(Math.abs(y) < 1e-6, `fora da reta: y=${y}`);
    for (let i = 0; i + 1 < xs.length; i++) {
      assert.ok(xs[i + 1][0] - xs[i][0] >= 140 + 24 - 0.5, `ordem/separação ${i}: ${xs[i][0]} → ${xs[i + 1][0]}`);
    }
  });
  test('nascem já na ordem (cold start), antes de qualquer passo', () => {
    const s = startLayoutV2(buildIR(parse(SRC)), {});
    const xs = ['a', 'b', 'c', 'd'].map((id) => center(s, id)[0]);
    for (let i = 0; i + 1 < xs.length; i++) assert.ok(xs[i] <= xs[i + 1], JSON.stringify(xs));
  });
  test('arrastar um nó para o outro lado não inverte a ordem', () => {
    const s = run(SRC, { live: { interactionMode: 'flow' } });
    const [cx] = center(s, 'c');
    for (let i = 0; i < 60; i++) { s.update({ drag: { id: 'a', x: cx + 400, y: -24 } }); s.tick(); }
    s.update({ release: 'a' });
    for (let i = 0; i < 600; i++) s.tick();
    const order = ['a', 'b', 'c', 'd'].map((id) => center(s, id)[0]);
    for (let i = 0; i + 1 < order.length; i++) assert.ok(order[i] < order[i + 1], JSON.stringify(order));
  });
});

describe('anel rígido ancorado num nó (R3a, R6)', () => {
  const SRC = `
regions:
  anel: { shape: ring, x: 0, y: 0, r: [200, 240], anchor: hub, k: rigid }
connections:
  - [hub, a]
  - [hub, b]
hub: { label: Hub }
a: { region: anel }
b: { region: anel }
`;
  const dist = (s, id) => { const [hx, hy] = center(s, 'hub'), [x, y] = center(s, id); return Math.hypot(x - hx, y - hy); };
  test('os membros ficam na faixa do anel em volta do hub', () => {
    const s = run(SRC);
    for (const id of ['a', 'b']) { const d = dist(s, id); assert.ok(d >= 200 - 1e-6 && d <= 240 + 1e-6, `${id} a ${d}`); }
  });
  test('arrastar o hub leva o anel junto', () => {
    const s = run(SRC, { live: { interactionMode: 'flow' } });
    for (let i = 0; i < 40; i++) { s.update({ drag: { id: 'hub', x: 900, y: 700 } }); s.tick(); }
    for (const id of ['a', 'b']) { const d = dist(s, id); assert.ok(d >= 200 - 1e-3 && d <= 240 + 1e-3, `${id} a ${d} do hub arrastado`); } // float32 longe da origem
  });
});

describe('repelir com targets: all (R2)', () => {
  test('área proibida rígida: nenhum centro de nó fica dentro dela', () => {
    const s = run(`
regions:
  proibida: { shape: rect, x: -150, y: -150, w: 300, h: 300, effect: repel, targets: all, k: rigid, reach: 0 }
connections:
  - [a, b]
  - [b, c]
a: {}
b: {}
c: {}
`);
    for (const id of ['a', 'b', 'c']) {
      const [x, y] = center(s, id);
      assert.ok(!(x > -150 && x < 150 && y > -150 && y < 150), `${id} em (${x}, ${y})`);
    }
  });
  test('com força: empurra para fora do alcance contra o atrator central', () => {
    const near = (k) => {
      const s = run(`
regions:
  r: { shape: point, x: 0, y: 0, effect: repel, k: ${k}, reach: 400, targets: all }
a: {}
`);
      const [x, y] = center(s, 'a');
      return Math.hypot(x, y);
    };
    assert.ok(near(6) > near(0) + 50, `k 6: ${near(6)}; k 0: ${near(0)}`);
  });
});

describe('atrator central no perfil linear limitado (R1)', () => {
  test('um nó longe (6000 px) é puxado para dentro do alcance (2000 px)', () => {
    // Além do alcance a força satura (não cresce com a distância): o nó
    // anda com força constante e entra no alcance antes do motor esfriar.
    const s = run(`a: {}\n`, { live: { seedPositions: new Map([['a', { x: 6000, y: 0, width: 140, height: 48 }]]), seedAlpha: 1 } });
    const [x, y] = center(s, 'a');
    assert.ok(Math.hypot(x, y) < 2000, `a terminou a ${Math.hypot(x, y).toFixed(0)} px da origem`);
  });
});

describe('regiões e nós fixos ou âncoras', () => {
  test('a região não age sobre o próprio nó que a ancora (senão ele foge dela)', () => {
    const s = run(`
regions:
  r: { shape: point, x: 0, y: 0, effect: repel, k: 8, reach: 300, anchor: hub, targets: all }
connections:
  - [hub, a]
hub: {}
a: {}
`);
    const [x, y] = center(s, 'hub');
    assert.ok(Math.hypot(x, y) < 200, `hub fugiu para ${x.toFixed(0)}, ${y.toFixed(0)}`);
  });
  test('regra rígida não move nó fixo (ponto rígido vence)', () => {
    const s = run(`
regions:
  fixo: { shape: point, x: 0, y: 0, k: rigid }
  linha: { shape: line, y: 300, k: rigid }
connections:
  - [a, b]
a: { region: [fixo, linha] }
b: { region: linha }
`);
    // b (livre) faz o motor andar; a reta rígida vale para b, não para a.
    // O ponto vem antes da reta: sem o filtro de `pinned`, a reta seria a
    // última projeção e levaria a para y = 300.
    assert.ok(Math.abs(center(s, 'b')[1] - 300) < 1e-6, 'b na reta');
    const [x, y] = center(s, 'a');
    assert.ok(Math.abs(x) < 1e-6 && Math.abs(y) < 1e-6, `a foi para ${x}, ${y}`);
  });
});
