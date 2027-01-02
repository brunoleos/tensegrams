// As pontas das arestas (spec pontas-de-aresta): contato, ângulo, toco, fila e
// espaçamento, iguais nos três modos.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { routesOf, box, crossings, enters } from '../_util/routes.js';
import { spread } from '../../src/routing/ends.js';
import { legsOf } from '../../src/routing/connect.js';
import { DEFAULT_CONFIG } from '../_util/config.js';
import { MODES } from '../../src/dsl/config-schema.js';
import { LINE } from '../../src/dsl/line.js';

const ARROW = 12;           // 8 × a espessura padrão, de 1,5
const r = (p) => [Math.round(p.x * 100) / 100 + 0, Math.round(p.y * 100) / 100 + 0];
const first = (re) => r(re.points[0]), last = (re) => r(re.points.at(-1));
const dir = (a, b) => { const x = b.x - a.x, y = b.y - a.y, l = Math.hypot(x, y); return [Math.round((x / l) * 1e4) / 1e4 + 0, Math.round((y / l) * 1e4) / 1e4 + 0]; };
const length = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
// a direção em que a aresta sai do início e do fim, para fora do nó
const leaves = (re) => (re.curve ? dir(re.points[0], re.curve[0][0]) : dir(re.points[0], re.points[1]));
const arrives = (re) => (re.curve ? dir(re.points.at(-1), re.curve.at(-1)[1]) : dir(re.points.at(-1), re.points.at(-2)));
const D = { shape: 'diamond' };

describe('contato', () => {
  test('retângulos: o meio das faces, e nunca um canto', () => {
    const [re] = routesOf({ nodes: { a: [0, 0], b: [30, 200] }, edges: [['a', 'b']] });
    assert.deepEqual([first(re), last(re)], [[72, 48], [102, 200]]);
  });
  test('losango: a seta fica de pé no vértice, nos três modos', () => {
    for (const mode of MODES) {
      const [re] = routesOf({ nodes: { a: [0, 0], b: [-28, 200, 200, 80, D] }, edges: [['a', 'b']], config: `router: { mode: ${mode} }` });
      assert.deepEqual(last(re), [72, 200], mode);
      assert.deepEqual(arrives(re), [0, -1], mode);
    }
  });
  test('trocar o modo não muda onde nem como a ponta toca o nó', () => {
    const nodes = { a: [0, 0], b: [260, 170, 120, 100, { shape: 'polygon' }], c: [-250, 190, 100, 100, { shape: 'circle' }], d: [300, -200, 160, 90, { shape: 'star' }] };
    const all = MODES.map((mode) => routesOf({ nodes, edges: [['a', 'b'], ['a', 'c'], ['d', 'a']], config: `router: { mode: ${mode} }\nendpoints: { snap: { angles: [90, 180, 270] } }` }).map((re) => [first(re), last(re), leaves(re), arrives(re)]));
    assert.deepEqual(all[1], all[0]);
    assert.deepEqual(all[2], all[0]);
  });
  test('nem com vários nós no caminho e filas nos lados: vinte cenas ao acaso', () => {
    let a = 7;
    const r = () => { a = (Math.imul(a, 1103515245) + 12345) >>> 0; return a / 4294967296; };
    for (let k = 0; k < 20; k++) {
      const nodes = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`n${i}`, [(i % 3) * 260 + r() * 60, Math.floor(i / 3) * 170 + r() * 50, 144, 48, { shape: ['rect', 'diamond', 'circle'][Math.floor(r() * 3)] }]]));
      const edges = Array.from({ length: 9 }, () => [Math.floor(r() * 8), Math.floor(r() * 8)]).filter(([x, y]) => x !== y).map(([x, y]) => [`n${x}`, `n${y}`]);
      const [m, s, c] = ['manhattan', 'straight', 'curved'].map((mode) => routesOf({ nodes, edges, config: `router: { mode: ${mode} }` }).map((re) => [first(re), last(re), leaves(re), arrives(re)]));
      assert.deepEqual(s, m, `cena ${k}`);
      assert.deepEqual(c, m, `cena ${k}`);
    }
  });
  test('any: o lugar do contorno em que a rota fica mais curta', () => {
    // caixas desencontradas que se encaram: uma vertical só, fora do meio das duas
    const [re] = routesOf({ nodes: { a: [0, 0], b: [60, 200] }, edges: [['a', 'b']], config: 'endpoints: { snap: any }' });
    assert.equal(re.points.length, 2);
    assert.equal(first(re)[0], last(re)[0]);
    const [c] = routesOf({ nodes: { a: [0, 0, 100, 100, { shape: 'circle' }], b: [300, 300, 100, 100, { shape: 'circle' }] }, edges: [['a', 'b']], config: 'router: { mode: straight }\nendpoints: { snap: any }' });
    assert.equal(c.points.length, 2, 'uma reta de centro a centro');
    assert.ok(Math.abs(c.points[0].x - (50 + 50 * Math.SQRT1_2)) < 0.1);
  });
  test('um contato sob um nó vizinho não serve: usa outro', () => {
    const nodes = { a: [0, 0], b: [0, 300], colado: [40, 50, 60, 40] };
    for (const avoid of [true, false]) assert.notDeepEqual(first(routesOf({ nodes, edges: [['a', 'b']], avoid })[0]), [72, 48], `avoidNodes: ${avoid}`);
  });
});

describe('ângulo', () => {
  // o meio da face de cima à esquerda de um hexágono: a perpendicular é inclinada
  const hex = (config, end) => routesOf({ nodes: { a: [-300, -200], h: [0, 0, 120, 100, { shape: 'polygon' }] }, edges: [['a', 'h', { end }]], config });
  const FACE = { snap: { angles: [330] } };
  test('0: um toco perpendicular à face, e o resto da rota manhattan é horizontal e vertical', () => {
    const [re] = hex('', FACE), pts = re.points;
    const [nx, ny] = arrives(re);
    assert.ok(nx < -0.1 && ny < -0.1, `chega por ${nx}, ${ny}`);
    for (let i = 1; i < pts.length - 1; i++) assert.ok(Math.abs(pts[i].x - pts[i - 1].x) < 1e-6 || Math.abs(pts[i].y - pts[i - 1].y) < 1e-6, JSON.stringify(pts));
  });
  test('90: a mesma rota chega pelo eixo, sem toco inclinado', () => {
    const [re] = hex('', { ...FACE, angle: 90 });
    assert.ok(arrives(re).includes(0) || arrives(re).includes(-0), String(arrives(re)));
  });
  test('no straight, 90 é uma linha só; um valor do meio limita o quanto ela se inclina', () => {
    const at = (angle) => routesOf({ nodes: { a: [0, 0], b: [160, 200] }, edges: [['a', 'b']], config: `router: { mode: straight }\nendpoints: { angle: ${angle}, snap: { angles: [0, 180] } }` })[0];
    assert.equal(at(90).points.length, 2);
    assert.equal(at(0).points.length, 4);
    const [x, y] = leaves(at(20));
    assert.ok(Math.abs((Math.atan2(x, y) * 180) / Math.PI - 20) < 0.1, `saiu a ${(Math.atan2(x, y) * 180) / Math.PI}`);
  });
  test('config, nó e ponta: vale o mais específico, só onde foi dito', () => {
    const nodes = (endpoints) => ({ a: [0, 0], b: [160, 200, 144, 48, { endpoints }] }), config = 'router: { mode: straight }\nendpoints: { snap: { angles: [0, 180] } }';
    const [by] = routesOf({ nodes: nodes({ angle: 90 }), edges: [['a', 'b']], config });
    assert.deepEqual(leaves(by), [0, 1], 'a outra ponta segue a config');
    assert.notDeepEqual(arrives(by), [0, -1]);
    const [end] = routesOf({ nodes: nodes({ angle: 90 }), edges: [['a', 'b', { end: { angle: 0 } }]], config });
    assert.deepEqual(arrives(end), [0, -1]);
  });
});

describe('toco', () => {
  test('uma seta e um tanto de linha retos, antes da primeira dobra', () => {
    const [re] = routesOf({ nodes: { a: [0, 0], b: [200, 300] }, edges: [['a', 'b']], config: 'endpoints: { snap: { angles: [0, 180] } }' });
    assert.ok(length(re.points[0], re.points[1]) >= 2 * ARROW && length(re.points.at(-2), re.points.at(-1)) >= 2 * ARROW);
  });
  test('cresce com a espessura da aresta', () => {
    const at = (thickness) => routesOf({ nodes: { a: [0, 0], b: [160, 400] }, edges: [['a', 'b', { thickness }]], config: 'router: { mode: straight }\nendpoints: { snap: { angles: [0, 180] } }' })[0].points;
    assert.equal(Math.round(length(at(1.5)[0], at(1.5)[1])), 24);
    assert.equal(Math.round(length(at(3)[0], at(3)[1])), 48);
  });
  test('um vizinho perto do nó: o toco para antes dele, e a aresta o contorna', () => {
    const perto = [180, -30, 100, 108], [re] = routesOf({ nodes: { a: [0, 0], b: [500, 0], perto }, edges: [['a', 'b']], config: 'endpoints: { stub: 5 * arrow, snap: { angles: [90, 270] } }' });
    assert.deepEqual(first(re), [144, 24]);
    assert.ok(re.points[1].x < 180, JSON.stringify(re.points));
    assert.equal(enters(re.points, box(perto)), false, JSON.stringify(re.points));
  });
  test('sem lugar para os dois, encolhem juntos até o corpo de cada ponta', () => {
    // o vão tem 30: os corpos pedem 3 e 15, e os 12 que sobram se repartem pelo que cada toco ainda queria, 21 e 9
    const at = (y) => routesOf({ nodes: { a: [0, 0], b: [100, y] }, edges: [['a', 'b']], config: 'endpoints: { snap: { angles: [0, 180] } }' })[0].points.map((p) => Math.round(p.y * 100) / 100);
    assert.deepEqual(at(78), [48, 59.4, 59.4, 78]);
    // num vão do tamanho dos dois corpos, a dobra fica na base do corpo da seta
    assert.deepEqual(at(66), [48, 51, 51, 66]);
  });
  test('só encolhe o toco que sai de frente para o outro nó', () => {
    const at = (angle) => { const [p, q] = routesOf({ nodes: { a: [0, 0], b: [0, 66] }, edges: [['a', 'b']], config: `endpoints: { snap: { angles: [${angle}] } }` })[0].points; return length(p, q); };
    assert.equal(at(90), 24);
  });
  test('a dobra fica antes do corpo, com o `neck` de linha à vista', () => {
    for (const neck of [0.25, 1]) {
      const { points: p } = routesOf({ nodes: { a: [0, 0], b: [100, 88] }, edges: [['a', 'b']], config: `endpoints: { stub: 0, neck: ${neck} * arrow, snap: { angles: [0, 180] } }` })[0];
      assert.ok(p.length === 4 && length(p.at(-1), p.at(-2)) >= (1 + neck) * ARROW - 1e-6, JSON.stringify(p));
    }
  });
});

describe('vértices', () => {
  const star = (n) => ({ d: [0, 0, 160, 80, D], ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`n${i}`, [[8, 200], [260, 200], [-260, 200], [8, -200], [300, -200]][i]])) });
  const used = (n, config) => { const out = routesOf({ nodes: star(n), edges: Array.from({ length: n }, (_, i) => ['d', `n${i}`]), config }); return out.map((re) => String(first(re))); };
  for (const n of [2, 3, 4]) test(`${n} ligações: um vértice para cada uma`, () => assert.equal(new Set(used(n)).size, n));
  test('cinco ligações: quatro vértices, e um deles se divide', () => assert.equal(new Set(used(5)).size, 4));
  test('sim e não: três vértices diferentes, e as saídas não se cruzam', () => {
    for (const mode of MODES) {
      const [entra, sim, nao] = routesOf({
        nodes: { a: [8, -200], d: [0, 0, 160, 80, D], x: [-200, 160], y: [216, 160] }, edges: [['a', 'd'], ['d', 'x'], ['d', 'y']],
        texts: { 1: [-140, 112, 24, 14], 2: [276, 112, 24, 14] }, config: `router: { mode: ${mode} }`,
      });
      assert.equal(new Set([last(entra), first(sim), first(nao)].map(String)).size, 3, mode);
      assert.equal(crossings(sim.points, nao.points), 0, mode);
    }
  });
  test('spacing: 0 deixa duas saídas no mesmo vértice, se for o caminho mais curto', () => {
    const nodes = { d: [0, 0, 160, 80, D], x: [-60, 200], y: [80, 200] }, out = (config) => new Set(routesOf({ nodes, edges: [['d', 'x'], ['d', 'y']], config }).map((re) => String(first(re)))).size;
    assert.equal(out(''), 2);
    assert.equal(out('endpoints: { spacing: 0 }'), 1);
  });
});

describe('fila num lado', () => {
  const fan = { t: [0, 300], a: [-200, 0], b: [0, 0], c: [200, 0] }, into = [['a', 't'], ['b', 't'], ['c', 't']];
  const onTop = 'endpoints: { snap: { angles: [0, 180] } }';
  const xs = (config, edges = into) => routesOf({ nodes: fan, edges, config }).map((re) => last(re)[0]);
  test('centrada no meio da face, na ordem dos destinos, a spacing uma da outra', () => {
    assert.deepEqual(xs(onTop), [72 - 1.5 * ARROW, 72, 72 + 1.5 * ARROW]);
    assert.deepEqual(xs(onTop, [into[2], into[0], into[1]]), [90, 54, 72], 'a ordem da descrição não importa');
  });
  test('e as linhas não se cruzam', () => {
    for (const mode of MODES) {
      const [a, b, c] = routesOf({ nodes: fan, edges: into, config: `router: { mode: ${mode} }\n${onTop}` }).map((re) => re.points);
      assert.equal(crossings(a, b) + crossings(b, c) + crossings(a, c), 0, mode);
    }
  });
  test('spacing: 0, na config ou no nó: todas no mesmo ponto', () => {
    assert.deepEqual(xs('endpoints: { snap: { angles: [0, 180] }, spacing: 0 }'), [72, 72, 72]);
    const nodes = { ...fan, t: [0, 300, 144, 48, { endpoints: { spacing: 0 } }] };
    assert.deepEqual(routesOf({ nodes, edges: into, config: onTop }).map((re) => last(re)[0]), [72, 72, 72]);
  });
  test('valores diferentes: vale a média dos dois vizinhos', () => {
    const got = xs(onTop, [['a', 't', { end: { spacing: 0 } }], ['b', 't'], ['c', 't']]);
    assert.ok(Math.abs(got[1] - got[0] - 9) < 0.02 && Math.abs(got[2] - got[1] - 18) < 0.02, String(got));
  });
  test('sem lugar para o spacing pedido, as pontas se apertam por igual dentro do lado', () => {
    const many = Array.from({ length: 12 }, (_, i) => i), nodes = { t: [0, 300], ...Object.fromEntries(many.map((i) => [`n${i}`, [i * 170 - 935, 0]])) };
    const got = routesOf({ nodes, edges: many.map((i) => [`n${i}`, 't']), config: 'endpoints: { end: { snap: { angles: [0] } } }' }).map((re) => last(re)[0]);
    const gaps = got.slice(1).map((x, i) => x - got[i]);
    assert.ok(got[0] >= 0 && got.at(-1) <= 144 && Math.max(...gaps) - Math.min(...gaps) < 0.05 && gaps[0] > 0 && gaps[0] < 18, String(got));
  });
  test('um lado recebe as que cabem nele, e quem sobra vai para outro', () => {
    // cabem 8 setas em cima: (144 - 12) / 18 e mais uma
    const many = Array.from({ length: 10 }, (_, i) => i), nodes = { t: [0, 300], ...Object.fromEntries(many.map((i) => [`n${i}`, [i * 170 - 765, 0]])) };
    const sides = routesOf({ nodes, edges: many.map((i) => [`n${i}`, 't']) }).map((re) => last(re)).map(([x, y]) => (y === 300 ? 'cima' : x === 0 ? 'esquerda' : x === 144 ? 'direita' : 'baixo'));
    const count = (s) => sides.filter((x) => x === s).length;
    assert.ok(count('cima') <= 8 && count('esquerda') <= 3 && count('direita') <= 3 && count('baixo') === 0, String(sides));
  });
  test('uma seta grossa enche um lado curto: quem chega depois vai para outro', () => {
    const at = (style) => routesOf({ nodes: { t: [0, 0], a: [400, -60], b: [400, 60] }, edges: [['a', 't', { end: { style: 'filledArrow' } }], ['b', 't', { end: { style } }]], config: 'edge: { thickness: 4 }' }).filter((re) => last(re)[0] === 144).length;
    assert.deepEqual([at('filledArrow'), at('none')], [1, 1]);
  });
  test('duas arestas paralelas: lado a lado nos dois nós, na mesma ordem', () => {
    const [p, q] = routesOf({ nodes: { a: [0, 0], b: [0, 200] }, edges: [['a', 'b'], ['a', 'b']] });
    assert.deepEqual([p, q].map((re) => re.points.length), [2, 2], 'duas verticais, mesmo com a seta só de um lado');
    assert.equal(Math.abs(first(p)[0] - first(q)[0]), 18);
    assert.deepEqual([first(p)[0], first(q)[0]], [last(p)[0], last(q)[0]]);
  });
  test('num círculo, a fila segue a curva', () => {
    const [p, q] = routesOf({ nodes: { c: [0, 0, 100, 100, { shape: 'circle' }], a: [-22, 300], b: [130, 300] }, edges: [['c', 'a'], ['c', 'b']], config: onTop });
    for (const re of [p, q]) assert.ok(Math.abs(Math.hypot(re.points[0].x - 50, re.points[0].y - 50) - 50) < 1e-6, String(first(re)));
    assert.ok(Math.abs(length(p.points[0], q.points[0]) - 7.5) < 0.2, 'sem seta ali, a distância é a de duas linhas');
  });
});

describe('spread: posições em fila', () => {
  test('cada grupo fica centrado no que queria, e grupos longe não se mexem', () => {
    assert.deepEqual(spread([10, 10, 50], [4, 4]), [8, 12, 50]);
    assert.deepEqual(spread([10, 12, 14], [4, 4]), [8, 12, 16]);
  });
  test('dentro dos limites; sem lugar, as distâncias se apertam por igual', () => {
    assert.deepEqual(spread([0, 0, 0], [4, 4], 2, 20), [2, 6, 10]);
    assert.deepEqual(spread([0, 0, 0], [40, 40], 0, 20), [0, 10, 20]);
  });
});

describe('sem degraus à toa', () => {
  test('caixas quase alinhadas: as pontas deslizam até uma linha de texto, somadas, para poupar a dobra', () => {
    for (const off of [0.3, 5, 11, 15]) {
      const [re] = routesOf({ nodes: { a: [0, 0], b: [off, 200] }, edges: [['a', 'b']] });
      assert.equal(re.points.length, 2, `${off}: ${JSON.stringify(re.points)}`);
      assert.ok(Math.abs(first(re)[0] - 72) <= LINE / 2 + 0.01);
    }
    assert.equal(routesOf({ nodes: { a: [0, 0], b: [20, 200] }, edges: [['a', 'b']] })[0].points.length, 4, 'mais que isso é um desvio de verdade');
  });
  test('mais que uma linha de texto: a dobra custa menos, e as pontas ficam no meio', () => {
    const [re] = routesOf({ nodes: { a: [0, 0], b: [LINE + 1, 200] }, edges: [['a', 'b']] });
    assert.deepEqual([first(re), last(re), re.points.length], [[72, 48], [73 + LINE, 200], 4]);
  });
  test('o vértice não cede: quem se ajeita é o lado, a linha inteira', () => {
    const [far] = routesOf({ nodes: { a: [14, 0], d: [-28, 200, 200, 80, D] }, edges: [['a', 'd']] });
    assert.deepEqual([first(far), last(far)], [[72, 48], [72, 200]]);
    const [re] = routesOf({ nodes: { a: [4, 0], d: [-28, 200, 200, 80, D] }, edges: [['a', 'd']] });
    assert.deepEqual([first(re), last(re)], [[72, 48], [72, 200]]);
  });
});

describe('com o diagrama em movimento', () => {
  test('a ponta não pula entre dois contatos quase iguais, e troca quando vale a pena', () => {
    const memory = new Map(), scene = (x) => ({ nodes: { a: [0, 0, 100, 100], b: [x, 400 - x, 100, 100] }, edges: [['a', 'b']] });
    const at = (x) => first(routesOf({ ...scene(x), memory })[0]).join(), fresh = (x) => first(routesOf(scene(x))[0]).join();
    // o ponto em que a melhor escolha muda, partindo do zero
    let x = 20;
    while (fresh(x + 1) === fresh(x)) x++;
    const shake = Array.from({ length: 24 }, (_, i) => x + [1, 0, 2, -1][i % 4]), changes = (list) => list.filter((v, i) => i && v !== list[i - 1]).length;
    assert.ok(changes(shake.map(fresh)) > 10, 'sem memória, pularia a cada passo');
    assert.ok(changes(shake.map(at)) <= 1);
    assert.notEqual(fresh(0), fresh(400));
    assert.deepEqual([at(0), at(400), at(0)], [fresh(0), fresh(400), fresh(0)]);
  });
});

describe('container', () => {
  test('aresta entre o container e um membro: fica dentro dele, de frente nas duas pontas', () => {
    const c = box([0, 0, 300, 200]);
    const [re] = routesOf({ nodes: { c: [0, 0, 300, 200], m: [40, 80, 100, 48, { parent: 'c' }] }, edges: [['c', 'm']] });
    for (const p of re.points) assert.ok(p.x >= c.x && p.x <= c.width && p.y >= c.y && p.y <= c.height, JSON.stringify(re.points));
    assert.equal(re.points.length, 2);
  });
  test('num subdiagrama reduzido, o mesmo desenho, menor', () => {
    const at = (k) => {
      const size = (l) => l.map((v) => v * k), c = (l) => [...size(l), { parent: 'c' }], d = [...size([300, 0, 160, 80]), { parent: 'c', shape: 'diamond' }];
      const nodes = { c: size([-600, -600, 2000, 2000]), a: c([0, 0, 144, 48]), b: c([190, 300, 144, 48]), m: c([60, 140, 144, 48]), d };
      return routesOf({ nodes, edges: [['a', 'b'], ['d', 'b'], ['a', 'd'], ['m', 'd']], scales: { a: k, b: k, m: k, d: k, c: 1 } }).map((re) => [re.points, re.radii]);
    };
    const flat = (x, k) => JSON.stringify(x, (key, v) => (typeof v === 'number' ? Math.round((v / k) * 100) / 100 + 0 : v));
    assert.equal(flat(at(0.2), 0.2), flat(at(1), 1));
  });
  test('caixa sem área não quebra', () => {
    for (const mode of MODES) {
      const [re] = routesOf({ nodes: { a: [0, 0, 0, 0], b: [200, 0] }, edges: [['a', 'b']], config: `router: { mode: ${mode} }` });
      assert.ok(re.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)), JSON.stringify(re.points));
    }
  });
});

describe('no limite', () => {
  test('stub: 0: a linha ainda chega de frente, e não rente ao lado', () => {
    const [re] = routesOf({ nodes: { a: [0, 0, 144, 48], b: [-66, -94, 144, 48] }, edges: [['a', 'b']], config: 'endpoints: { stub: 0 }' });
    for (const [p, q, r] of [[re.points[0], re.points[1], { x: 0, y: 0 }], [re.points.at(-1), re.points.at(-2), { x: -66, y: -94 }]]) {
      const side = Math.abs(p.x - r.x) < 1 || Math.abs(p.x - r.x - 144) < 1;
      assert.ok(side ? Math.abs(p.y - q.y) < 1e-6 : Math.abs(p.x - q.x) < 1e-6, JSON.stringify(re.points));
    }
  });
  test('fila de pontas que dividem o ponto, num lado em que não sobra nada: tem coordenada', () => {
    // lado curto e seta grossa: o arredondamento deixa `hi` um fio abaixo de `lo`
    assert.deepEqual(spread([1, 1], [0], 1, 1 - 1e-12).map((v) => Math.round(v * 1e6) / 1e6), [1, 1]);
  });
  test('o toco não encolhe duas vezes: a dobra não entra na seta', () => {
    // a chegada para a 12 da vertical de `b`, e a linha vizinha a empurra para mais perto
    const nodes = { b: [63.74, -14.6], c: [148.1, -217.73, 144, 48, { parent: 'caixa' }], d: [-43.79, -217.73, 144, 48, { parent: 'caixa' }], caixa: [-67.79, -265.73, 383.89, 120], outra: [-236.29, -98.57, 253.25, 215.97] };
    const { points: p } = routesOf({ nodes, edges: [['b', 'c'], ['b', 'd']] })[0];
    assert.ok(length(p.at(-1), p.at(-2)) >= 1.25 * ARROW - 0.01, JSON.stringify(p));
  });
  test('duas pontas num lado mais curto que a seta: cada uma no seu ponto, e longe da quina', () => {
    const [p, q] = routesOf({ nodes: { a: [0, 0, 40, 24], b: [200, -12] }, edges: [['b', 'a', { thickness: 4 }], ['b', 'a', { thickness: 4 }]], config: 'endpoints: { end: { snap: { angles: [90] } } }' }).map((re) => re.points.at(-1));
    assert.ok(Math.abs(p.y - q.y) > 6, JSON.stringify([p, q]));
    for (const { y } of [p, q]) assert.ok(y > 2 && y < 22, JSON.stringify([p, q]));
  });
  test('inclinado, o toco não passa por cima da ponta vizinha: sai na perpendicular', () => {
    const E = { config: DEFAULT_CONFIG, angle: Math.PI / 2, stub: 24, arrow: ARROW, least: 3, body: { long: 3, wide: 7.5 }, style: 'none', geo: { rect: box([0, 0, 100, 100]) } }, pt = { x: 50, y: 100, nx: 0, ny: 1 }, toward = { x: 150, y: 150 };
    const at = (...others) => legsOf(E, pt, 'straight', toward, others)[0].d;
    assert.ok(at().x > 0.5);
    assert.deepEqual(at({ rect: { x: 60, y: 100, width: 8, height: 15 } }), { x: 0, y: 1 });
  });
  test('contato a um fio do eixo: a linha sai no eixo, e não inclinada', () => {
    const E = { config: DEFAULT_CONFIG, angle: 0, stub: 24, arrow: ARROW, least: 15, body: { long: 15, wide: 18 }, style: 'filledArrow', geo: { rect: box([0, 0, 100, 100]) } };
    const [leg] = legsOf(E, { x: 50, y: 100, nx: 8e-4, ny: Math.sqrt(1 - 64e-8) }, 'manhattan');
    assert.deepEqual([leg.d, leg.at], [{ x: 0, y: 1 }, { x: 50, y: 124 }]);
  });
  test('aresta entre um container e um membro, com texto: chega à parede de frente, e não rente a ela', () => {
    const [re] = routesOf({ nodes: { c: [0, 0, 480, 360], m: [146, 270, 192, 66, { parent: 'c', shape: 'diamond' }] }, edges: [['m', 'c', { thickness: 4 }]], texts: { 0: [24, 296, 92, 14] }, config: 'endpoints: { stub: 0 }' });
    const [p, q] = [re.points.at(-1), re.points.at(-2)];
    assert.ok(Math.abs(p.x) < 1e-6 ? Math.abs(p.y - q.y) < 1e-6 : Math.abs(p.x - q.x) < 1e-6, JSON.stringify(re.points));
  });
  test('a ponta que termina rente ao próprio texto ainda acha caminho por fora de um vizinho', () => {
    // o corpo enche o vão entre `b` e o texto, e `n` está entre `a` e o meio dele
    const n = [143, -4];
    const [re] = routesOf({ nodes: { a: [-25, 12], b: [33, 95], n }, edges: [['a', 'b']], texts: { 0: [99, 66, 103, 14] }, config: 'endpoints: { start: { snap: { angles: [90] } }, end: { snap: { angles: [0] } } }' });
    assert.equal(enters(re.points, box(n)), false, JSON.stringify(re.points));
    assert.ok(length(re.points.at(-1), re.points.at(-2)) >= 1.25 * ARROW - 1e-6, JSON.stringify(re.points));
  });
  test('nós a menos de dois tocos: os tocos se repartem, e a linha não volta sobre si', () => {
    const [re] = routesOf({ nodes: { a: [0, 0, 120, 60, { shape: 'circle' }], b: [1, 72, 120, 60, { shape: 'circle' }] }, edges: [['a', 'b', { thickness: 4 }]] });
    assert.ok(re.points.every((p, i) => i === 0 || p.y >= re.points[i - 1].y - 1e-6), JSON.stringify(re.points));
  });
});
