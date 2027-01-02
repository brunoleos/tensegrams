// O corredor das linhas (spec arestas): trechos da mesma direção não correm um em cima do outro;
// sem lugar, os nós dos dois lados se afastam, e o nó cresce quando as pontas não cabem nele.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, addBody, STRIDE, X, Y } from '../../src/physics/world.js';
import { createCorridor } from '../../src/layout/corridor.js';
import { createRooms } from '../../src/layout/room.js';
import { desenhar } from '../../bench/desenhar.mjs';
import { conferir } from '../../bench/dsl/regras.mjs';
import { adapter } from '../../src/layout/adapters/live/index.js';

const rect = (d, id) => d.nodes.find((n) => n.id === id).rect;

describe('a regra de dois corpos', () => {
  const scene = (bx, by, more = {}) => {
    const world = createWorld(4), [a, b] = [[0, 0], [bx, by]].map(([x, y]) => addBody(world, { x, y, invMass: 1, halfW: 10, halfH: 10 }));
    const rule = createCorridor({ a, b, axis: 'x', gap: 30, within: 5, share: () => [1 / 2, 1 / 2], ...more });
    rule.apply(world);
    return [a, b].map((s) => [world.data[s * STRIDE + X], world.data[s * STRIDE + Y]]);
  };
  test('abre o vão no eixo dela, metade cada um, também com um acima do outro', () => {
    assert.deepEqual(scene(40, 0), [[-5, 0], [45, 0]]);
    assert.deepEqual(scene(40, 24), [[-5, 0], [45, 24]], 'o vão de 4 no outro eixo não basta');
  });
  test('não age com o vão aberto, nem em quem foi para longe ou para o outro lado', () => {
    for (const [x, y] of [[50, 0], [40, 26], [-40, 0]]) assert.deepEqual(scene(x, y), [[0, 0], [x, y]], `${x},${y}`);
  });
});

describe('na cena', () => {
  // três arestas descem pelo mesmo vão entre duas colunas
  const DSL = 'connections:\n  - [a, x]\n  - [b, y]\n  - [c, z]\n  - [a, y]\n  - [b, z]\n  - [c, x]\n', THICK = 'collision: { nodePad: 0.375 * line }\nedge: { thickness: 4 }\nendpoints: { snap: { angles: [90, 270] } }\n';
  test('os nós se afastam até as linhas caberem lado a lado, e a cena para', () => {
    const d = desenhar(DSL, { config: THICK });
    assert.ok(d.assentou && d.sessao.gaps.some((g) => g.axis), JSON.stringify(d.sessao.gaps));
    assert.deepEqual(conferir(d, [null], 'um trecho não corre em cima de outro'), []);
  });
  test('com `spacing: 0`, as linhas podem se sobrepor, e ninguém se afasta por elas', () => {
    const d = desenhar(DSL, { config: THICK.replace('{ snap:', '{ spacing: 0, snap:') });
    assert.ok(!d.sessao.gaps.some((g) => g.axis && g.gap > 48 + 2 * 8 + 1), JSON.stringify(d.sessao.gaps));
  });
  test('a dobra tem o arco inteiro, mesmo junto da seta', () => {
    const d = desenhar(DSL, { config: THICK });
    assert.deepEqual(conferir(d, [null], 'a dobra é arredondada'), []);
  });
});

describe('o nó cresce para as pontas caberem', () => {
  const four = (size = '') => `connections:\n${[1, 2, 3, 4].map((i) => `  - [n${i}, a]`).join('\n')}\na: { endpoints: { snap: { angles: [90] } }${size} }\n`, THICK = 'edge: { thickness: 4 }\n';
  test('o lado passa a ter o comprimento das quatro caixas, e a outra dimensão não muda', () => {
    const d = desenhar(four(), { config: THICK }), r = rect(d, 'a');
    // três distâncias de 48 entre as setas, e meia seta em cada extremo
    assert.ok(Math.abs(r.height - (3 * 48 + 32)) < 1, String(r.height));
    assert.equal(r.width, 144);
  });
  test('um tamanho declarado não muda', () => assert.equal(rect(desenhar(four(', size: [9 * line, 3 * line]'), { config: THICK }), 'a').height, 48));
  test('quem cita o tamanho dele recebe o de antes', () => assert.equal(rect(desenhar(`${four()}b: { size: [auto, a.height] }\n`, { config: THICK }), 'b').height, 48));
  test('antes de crescer, a ponta procura outro lado do nó', () => {
    const d = desenhar(four().replace('endpoints: { snap: { angles: [90] } }', ''), { config: THICK });
    assert.equal(rect(d, 'a').height, 48);
  });
  test('numa edição ele continua do tamanho que tem, enquanto a aresta existir', () => {
    const d = desenhar(four(), { config: THICK }), s = d.sessao;
    const again = (ir) => { const t = adapter.start(ir, { ...d.config, live: { ...d.config.live, seedPositions: s.seeds, sceneCenter: s.sceneCenter, gaps: s.gaps } }); while (!t.settled) t.tick(); return t.positions.get('a').height; };
    assert.equal(again(d.ir), rect(d, 'a').height);
    assert.equal(again({ ...d.ir, edges: [] }), 48);
  });
});

describe('os pedidos, um a um', () => {
  const ask = (a, b, more) => ({ edge: 'e:a|b', a, b, ...more }), base = () => desenhar('connections:\n  - [a, b]\n  - [b, c]\na: { parent: caixa }\nb: { parent: caixa }\nc: { parent: caixa }\ncaixa: {}\n').sessao;
  test('um vão que não é positivo não é pedido', () => assert.equal(base().room([ask('a', 'b', { gap: -10 })]), false));
  test('o corredor por onde não passa mais ninguém fecha, quando outro é aberto', () => {
    const s = base(), axes = () => s.gaps.filter((g) => g.axis).map((g) => [g.a, g.b]);
    assert.equal(s.room([ask('a', 'b', { axis: 'y', within: 0, gap: 90 })]), true);
    assert.deepEqual(axes(), [['a', 'b']]);
    s.room([ask('b', 'c', { axis: 'y', within: 0, gap: 90 }), ask('a', 'b', { axis: 'y', within: 0, gap: 90, used: true })]);
    assert.deepEqual(axes(), [['a', 'b'], ['b', 'c']], 'ainda usado');
    s.room([ask('a', 'c', { axis: 'x', within: 0, gap: 200 })]);
    assert.deepEqual(axes(), [['a', 'c']]);
  });
  test('a caixa acompanha o conteúdo enquanto ele se afasta', () => {
    const s = base(), inside = () => { const c = s.containers.get('caixa'); return ['a', 'b', 'c'].every((id) => { const r = s.positions.get(id); return r.x >= c.x - 1 && r.y >= c.y - 1 && r.x + r.width <= c.x + c.width + 1 && r.y + r.height <= c.y + c.height + 1; }); };
    s.room([ask('a', 'b', { gap: 300 })]);
    for (let i = 0; i < 25; i++) { s.tick(); assert.ok(inside(), `passo ${i}`); }
  });
});

test('quem pede espaço pede de novo a cada `every` passos enquanto é atendido, e depois só com a cena parada', () => {
  const asked = [], answers = [true, true, false, false], s = { settled: false, room: () => answers.shift() ?? false };
  let t = 0;
  const makeRoom = createRooms(s, 3, () => { asked.push(t); return []; });
  for (; t < 20; t++) { s.settled = t === 4 || t === 15; makeRoom(); }
  assert.deepEqual(asked, [4, 7, 10, 15]);
});
