// Linhas no mesmo corredor ficam lado a lado (spec arestas).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { crossings, enters, routesOf, box } from '../_util/routes.js';
import { separate } from '../../src/routing/lanes.js';
import { DEFAULT_CONFIG } from '../_util/config.js';
import { desenhar } from '../../bench/desenhar.mjs';
import { conferir } from '../../bench/dsl/regras.mjs';
import { CONJUNTOS } from '../../bench/dsl/conjuntos.mjs';

const P = (...xy) => xy.map(([x, y]) => ({ x, y }));
const line = (id, points, more = {}) => ({ id, points, k: 1, gap: 18, least: [12, 12], ...more });
const run = (lines, bodies = []) => { const out = separate(lines, () => bodies, DEFAULT_CONFIG); return lines.map((l) => out.get(l.id)); };
// a coordenada do trecho do meio
const mid = (points, k) => points[2][k];

describe('trechos sobrepostos', () => {
  const Z = (y0, y1, x0 = 0, x1 = 400) => P([x0, y0], [200, y0], [200, y1], [x1, y1]);

  test('a parede de um container conta como uma linha que não anda', () => {
    const wall = P([202, -100], [600, -100], [600, 500], [202, 500], [202, -100]), out = separate([line('a', Z(0, 300))], () => [], DEFAULT_CONFIG, [wall]);
    assert.deepEqual([...out.keys()], ['a']);
    assert.ok(Math.abs(mid(out.get('a'), 'x') - 184) < 0.2, JSON.stringify(out.get('a')));
    // bem em cima dela, a linha sai para o lado em que tem mais lugar
    const on = P([200, -100], [600, -100], [600, 500], [200, 500], [200, -100]);
    for (const [x, side] of [[150, 1], [210, -1]]) {
      const moved = mid(separate([line('a', Z(0, 300))], () => [{ rect: { x, y: 100, width: 40, height: 40 }, pad: 0 }], DEFAULT_CONFIG, [on]).get('a'), 'x');
      assert.ok(Math.abs(moved - 200 - 18 * side) < 0.2, `${x}: ${moved}`);
    }
    // quem só a atravessa não se mexe
    assert.deepEqual(separate([line('b', Z(0, 300, 0, 400).map((p) => (p.x === 200 ? { ...p, x: 120 } : p)))], () => [], DEFAULT_CONFIG, [wall]).get('b')[1], { x: 120, y: 0 });
  });

  test('presa entre duas paredes mais juntas que as distâncias pedidas, a linha fica no meio', () => {
    const box = (x0, x1) => P([x0, -100], [x1, -100], [x1, 400], [x0, 400], [x0, -100]);
    const x = mid(separate([line('a', Z(0, 300), { gap: 48 })], () => [], DEFAULT_CONFIG, [box(-200, 200), box(248, 600)]).get('a'), 'x');
    assert.ok(Math.abs(x - 224) < 4, `${x}`);
  });

  test('afastam-se até a distância pedida, metade cada um, sem mexer nas pontas', () => {
    const [a, b] = run([line('a', Z(0, 300)), line('b', Z(50, 350))]);
    assert.ok(Math.abs(Math.abs(mid(a, 'x') - mid(b, 'x')) - 18) < 0.2, JSON.stringify([a, b]));
    assert.ok(Math.abs(mid(a, 'x') + mid(b, 'x') - 400) < 0.2);
    assert.deepEqual([a[0], a.at(-1), b[0], b.at(-1)], [...P([0, 0], [400, 300], [0, 50], [400, 350])]);
  });
  test('a ordem é a do lado para onde cada uma sai: não se cruzam por causa da separação', () => {
    for (const [p, q] of [
      [Z(0, 300), Z(50, 350)],                                      // Z e Z: cruzam-se uma vez, de qualquer jeito
      [Z(0, 300), P([400, 50], [200, 50], [200, 250], [400, 250])], // um U aberto para a direita, dentro
      [P([0, 0], [200, 0], [200, 300], [0, 300]), P([400, 50], [200, 50], [200, 250], [400, 250])],
    ]) for (const [x, y] of [[p, q], [q, p]]) {
      const [a, b] = run([line('a', x), line('b', y)]), fewest = crossings(a, b);
      const shift = (l, d) => l.map((v, i) => (i === 1 || i === 2 ? { ...v, x: v.x + d } : v));
      const either = Math.min(crossings(shift(x, -9), shift(y, 9)), crossings(shift(x, 9), shift(y, -9)));
      assert.equal(fewest, either, JSON.stringify([a, b]));
    }
  });
  test('duas que viram juntas mantêm a ordem nos dois trechos', () => {
    const out = [[0, 0], [100, 0], [100, 200], [300, 200], [300, 400], [500, 400]], ins = [[0, 40], [100, 40], [100, 200], [300, 200], [300, 300], [500, 300]];
    const [a, b] = run([line('a', P(...out)), line('b', P(...ins))]);
    assert.equal(crossings(a, b), Math.min(...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([u, v]) => {
      const s = (l, k) => l.map((p, i) => ({ x: p.x + (i === 1 || i === 2 ? 9 * u * k : i === 3 || i === 4 ? 9 * u * k : 0), y: p.y + (i === 2 || i === 3 ? 9 * v * k : 0) }));
      return crossings(s(P(...out), 1), s(P(...ins), -1));
    })));
  });
  test('sem lugar, a distância diminui, e ninguém invade a folga de um nó', () => {
    const walls = [{ rect: { x: 0, y: 100, width: 180, height: 100 }, pad: 6 }, { rect: { x: 220, y: 100, width: 180, height: 100 }, pad: 6 }];
    const lines = run([0, 1, 2, 3].map((i) => line(`l${i}`, Z(i * 10, 300 + i * 10))), walls), xs = lines.map((l) => mid(l, 'x')).sort((a, b) => a - b);
    assert.ok(xs[0] >= 186 - 1e-6 && xs.at(-1) <= 214 + 1e-6, String(xs));
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] > 4, String(xs));
  });
  test('um encontro mais curto que meia linha de texto não separa ninguém', () => {
    const lines = [line('a', Z(0, 200)), line('b', Z(195, 400))];
    assert.deepEqual(run(lines), lines.map((l) => l.points));
  });
  test('distância zero: ficam onde a rota as pôs', () => {
    const lines = [line('a', Z(0, 300), { gap: 0 }), line('b', Z(50, 350), { gap: 0 })];
    assert.deepEqual(run(lines), lines.map((l) => l.points));
  });
  test('o trecho junto de um toco inclinado não anda: a ponta chegaria torta', () => {
    const slanted = P([190, 0], [200, 20], [200, 300], [400, 300]), [a] = run([line('a', slanted), line('b', Z(50, 350))]);
    assert.deepEqual(a, slanted);
  });
});

describe('quem aperta o corredor', () => {
  const Z = (y0, y1, x0 = 0, x1 = 400) => P([x0, y0], [200, y0], [200, y1], [x1, y1]);
  const walls = [{ rect: { x: 0, y: 100, width: 190, height: 100 }, pad: 0, of: 'e' }, { rect: { x: 210, y: 100, width: 180, height: 100 }, pad: 0, of: 'd' }];
  const narrow = (lines, bodies) => { const out = []; separate(lines, () => bodies, DEFAULT_CONFIG, [], out); return out.flatMap(({ c, pairs }) => pairs.filter((p) => p.lack > 0).map((p) => [c, p.lo.node, p.hi.node, Math.round(p.lack)])); };
  const of = (id) => ({ of: [`${id}0`, `${id}1`], fold: [12, 12] });
  test('três linhas num vão de 20 pedem 36: faltam 16 entre os dois nós', () => {
    const lines = [0, 1, 2].map((i) => line(`l${i}`, Z(i * 10, 300 + i * 10), of(`l${i}`)));
    assert.deepEqual(narrow(lines, walls), [['x', 'e', 'd', 16]]);
  });
  test('uma linha espremida entre dois nós pede a folga dos dois', () => {
    // o vão tem 6, e ela pede 6 de cada lado
    const close = [{ rect: { x: 0, y: 100, width: 197, height: 100 }, pad: 6, of: 'e' }, { rect: { x: 203, y: 100, width: 180, height: 100 }, pad: 6, of: 'd' }];
    assert.deepEqual(narrow([line('a', Z(0, 300), of('a'))], close), [['x', 'e', 'd', 6]]);
  });
  test('uma linha só pede o lugar das suas duas dobras', () => {
    // entre as pontas há 20, e cada uma quer 12 até a dobra
    assert.deepEqual(narrow([line('a', P([190, 0], [200, 0], [200, 300], [210, 300]), of('a'))], []), [['x', 'a0', 'a1', 4]]);
  });
  test('três que pedem uma volta ficam em fila: nenhuma em cima da outra', () => {
    // `a` e `c` juntas, e `c` e `b` também, se ordenam pelo lado para onde saem; `a` e `b`, pelo lugar
    const lines = [line('a', P([400, 60], [200, 60], [200, 220], [400, 220])), line('b', P([400, 40], [201.6, 40], [201.6, 200], [0, 200])), line('c', P([400, 0], [200.8, 0], [200.8, 240], [400, 240]))];
    const xs = run(lines).map((l) => mid(l, 'x')).sort((a, b) => a - b);
    for (let i = 1; i < 3; i++) assert.ok(xs[i] - xs[i - 1] > 17, String(xs));
  });
});

describe('na cena', () => {
  // As duas passam pelo vão entre `e` e `d`, para lados opostos.
  const nodes = { a: [0, 0], b: [200, 0], e: [-60, 140], d: [134, 140], p: [0, 300], q: [200, 300] };
  const both = (config) => routesOf({ nodes, edges: [['a', 'q'], ['b', 'p']], config: `endpoints: { ${config} }` });
  const together = (a, b) => a.slice(1).some((q, i) => b.slice(1).some((s, j) => {
    const p = a[i], r = b[j];
    return Math.abs(p.x - q.x) < 1e-6 && Math.abs(r.x - s.x) < 1e-6 && Math.abs(p.x - r.x) < 8 && Math.min(Math.max(p.y, q.y), Math.max(r.y, s.y)) - Math.max(Math.min(p.y, q.y), Math.min(r.y, s.y)) > 20;
  }));
  test('duas arestas pelo mesmo vão correm separadas, sem atravessar os nós', () => {
    const [a, b] = both('spacing: 1.5 * arrow');
    assert.equal(together(a.points, b.points), false, JSON.stringify([a.points, b.points]));
    for (const re of [a, b]) for (const id of ['e', 'd']) assert.equal(enters(re.points, box(nodes[id])), false);
  });
  test('com `spacing: 0`, podem se sobrepor', () => {
    const [a, b] = both('spacing: 0');
    assert.equal(together(a.points, b.points), true, JSON.stringify([a.points, b.points]));
  });
});

describe('o que a separação respeita', () => {
  const Z = (y0, y1, x0 = 0, x1 = 400) => P([x0, y0], [200, y0], [200, y1], [x1, y1]);
  test('o menor toco: a dobra não entra na seta', () => {
    // o trecho do meio de `a` está a 13 da ponta, e `b` o empurraria para lá
    const [a] = run([line('a', Z(0, 300, 0, 213), { least: [10, 10] }), line('b', Z(50, 350))]);
    assert.ok(213 - mid(a, 'x') >= 10 - 1e-6, JSON.stringify(a));
  });
  test('o texto da própria linha: o trecho que passa por ele continua nele, e o que volta, fora', () => {
    const text = { x: 100, y: 93, width: 40, height: 14 };
    // entra no texto pela esquerda, sai por baixo e volta: um U em volta da metade dele
    const u = P([0, 0], [0, 100], [106, 100], [106, 111], [20, 111], [20, 300]);
    const [a] = run([line('a', u, { text }), line('b', P([-60, -50], [-60, 105], [160, 105], [160, 400]))]);
    assert.ok(a[1].y > 93 + 3 && a[1].y < 107 - 3, JSON.stringify(a));
    assert.ok(a[3].y >= 107 - 1e-6, JSON.stringify(a));
  });
});

test('na cena inteira, nenhuma linha corre sobre a parede de um container', () => {
  for (const id of ['arquitetura-2', 'arquitetura-4']) {
    const s = CONJUNTOS.reais().find((c) => c.id === id);
    assert.deepEqual(conferir(desenhar(s.dsl, s), [null], 'a linha não corre sobre a parede'), [], id);
  }
});
