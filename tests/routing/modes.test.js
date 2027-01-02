// Os modos de roteamento e o desvio de nós (specs arestas e desvio-de-nos).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { routesOf, box, enters } from '../_util/routes.js';
import { sampled } from '../../src/routing/finish.js';
import { MODES } from '../../src/dsl/config-schema.js';
import { DEFAULT_CONFIG } from '../../src/dsl/config.js';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { adapter } from '../../src/layout/adapters/live/index.js';
import { buildCollisionResolver } from '../../src/layout/collision.js';
import { routeAll } from '../../src/routing/route-all.js';
import { gerados } from '../../bench/prova/gerados.mjs';

const PAD = 24; // a folga padrão, de 1,5 linha
const drawn = (re) => (re.curve ? sampled(re.points[0], re.curve, 40) : re.points);
const axial = (points) => points.slice(1).every((q, i) => Math.abs(q.x - points[i].x) < 1e-6 || Math.abs(q.y - points[i].y) < 1e-6);
const mode = (m, rest = '') => `router: { mode: ${m}${rest} }`;
// a acima de b, desalinhados, sem nada entre os dois
const SKEW = { a: [0, 0], b: [500, 300] };
// m no meio do caminho de a a b
const WALL = { a: [0, 0], m: [-20, 150, 200, 48], b: [16, 300] };

describe('o modo diz só como a aresta dobra', () => {
  test('manhattan: só trechos horizontais e verticais', () => {
    const [re] = routesOf({ nodes: SKEW, edges: [['a', 'b']] });
    assert.ok(re.points.length > 2 && axial(re.points), JSON.stringify(re.points));
  });
  test('straight: um só trecho, inclinado, liga os dois tocos', () => {
    const { points } = routesOf({ nodes: SKEW, edges: [['a', 'b']], config: mode('straight') })[0];
    assert.equal(points.length, 4);
    assert.ok(!axial(points.slice(1, 3)));
  });
  test('curved: uma curva sem vértice', () => {
    const [re] = routesOf({ nodes: SKEW, edges: [['a', 'b']], config: mode('curved') });
    assert.equal(re.curve.length, 1);
    assert.equal(re.radii, undefined);
  });
  test('uma aresta com mode e radius próprios: só ela muda', () => {
    const [p, q, r] = routesOf({ nodes: { ...SKEW, c: [-500, 300] }, edges: [['a', 'b', { mode: 'curved' }], ['a', 'c'], ['a', 'c', { radius: 3 }]] });
    assert.ok(p.curve && !q.curve && axial(q.points));
    assert.deepEqual([new Set(q.radii.map(Math.round)), new Set(r.radii.map(Math.round))], [new Set([8]), new Set([3])]);
  });
  test('router.radius: o raio de cada vértice, também no straight; 0 é canto vivo', () => {
    const at = (m, v) => routesOf({ nodes: SKEW, edges: [['a', 'b']], config: mode(m, `, radius: ${v}`) })[0].radii;
    assert.ok(at('manhattan', '0.5 * line').every((r) => Math.abs(r - 8) < 1e-6));
    assert.ok(at('straight', '2 * line').every((r) => r > 8));
    assert.deepEqual(new Set(at('manhattan', 0)), new Set([0]));
  });
});

describe('desvio', () => {
  for (const m of MODES) {
    test(`${m}: contorna o nó do caminho, com folga, e não passa por trás dos próprios nós`, () => {
      const [re] = routesOf({ nodes: WALL, edges: [['a', 'b']], config: mode(m) }), line = drawn(re);
      assert.equal(enters(line, box(WALL.m), m === 'curved' ? 2 : PAD * 0.9), false, JSON.stringify(re.points));
      for (const id of ['a', 'b']) assert.equal(enters(line, box(WALL[id])), false, id);
      if (m === 'manhattan') assert.ok(axial(re.points));
    });
  }
  test('straight com ângulo livre: vai direto do nó ao canto que contorna, sem dobra no toco', () => {
    const { points } = routesOf({ nodes: WALL, edges: [['a', 'b']], config: `${mode('straight')}\nendpoints: { angle: 90 }` })[0];
    assert.equal(points.length, 4, JSON.stringify(points));
  });
  test('com ângulo livre, a ponta não se inclina se a seta cobriria o texto de outra aresta', () => {
    // a linha de `a` a `b` sai da direita de `a` para baixo; ao lado, o texto de um laço
    const scene = (text) => routesOf({ nodes: { a: [0, 0], b: [400, 300] }, edges: [['a', 'b', { thickness: 3, start: { style: 'filledArrow' } }], ['a', 'a']], texts: { 1: text }, config: `${mode('straight')}\nendpoints: { angle: 90, stub: 2 * arrow }` })[0].points;
    const [p, q] = scene([150, -60, 20, 14]), [u, v] = scene([146, 34, 20, 14]);
    assert.ok(q.y - p.y > 1, `longe da seta, sai inclinada: ${JSON.stringify([p, q])}`);
    assert.ok(Math.abs(v.y - u.y) < 1e-6, `perto dela, sai reta: ${JSON.stringify([u, v])}`);
  });
  test('nós desencontrados, sem vão na horizontal: nada fica atrás dos dois', () => {
    for (const m of MODES) for (const x of [60, 100, 140, -100]) {
      const nodes = { a: [0, 0], b: [x, 200] }, line = drawn(routesOf({ nodes, edges: [['a', 'b']], config: mode(m) })[0]);
      for (const id of ['a', 'b']) assert.equal(enters(line, box(nodes[id])), false, `${m}, ${x}: ${JSON.stringify(line)}`);
    }
  });
  test('straight contorna em qualquer ângulo, e não em degraus', () => {
    const { points } = routesOf({ nodes: { a: [0, 0], m: [250, 0], b: [600, 40] }, edges: [['a', 'b']], config: mode('straight') })[0];
    assert.ok(points.slice(1, -1).some((q, i) => i > 0 && !axial([points[i], q])), JSON.stringify(points));
  });
  test('quem não está no caminho não provoca desvio', () => {
    const alone = routesOf({ nodes: { a: [0, 0], b: [0, 300] }, edges: [['a', 'b']] })[0].points;
    const beside = routesOf({ nodes: { a: [0, 0], b: [0, 300], c: [200, 150] }, edges: [['a', 'b']] })[0].points;
    assert.deepEqual(beside, alone);
  });
  test('entre dois nós encostados na folga, a aresta passa, mesmo que falte uma fração de unidade', () => {
    // vão de 47,9 entre p e q: duas folgas de 24 menos o que o motor deixa
    const nodes = { a: [0, 0], b: [0, 400], p: [-60, 180, 208, 48], q: [195.9, 180, 198, 48] };
    const { points } = routesOf({ nodes, edges: [['a', 'b']] })[0];
    assert.ok(points.every((p) => p.x > 0) && points.some((p) => p.x > 148 && p.x < 195.9), `deu a volta por fora: ${JSON.stringify(points)}`);
  });
  test('sem caminho com a folga, passa apertada; por cima, nunca', () => {
    const nodes = { a: [0, 0], b: [0, 400], p: [-2000, 180, 2100, 48], q: [120, 180, 2000, 48] };
    const { points } = routesOf({ nodes, edges: [['a', 'b']] })[0];
    assert.ok(points.some((p) => p.x > 100 && p.x < 120), `não achou o vão: ${JSON.stringify(points)}`);
    for (const id of ['p', 'q']) assert.equal(enters(points, box(nodes[id])), false, JSON.stringify(points));
  });
  test('bordas quase na mesma altura não deixam degrau, e a linha não volta sobre si', () => {
    const inside = { parent: 'caixa' }, nodes = { a: [6.52, -41.76], b: [6.87, 51.6], c: [-90.61, -158.87, 144, 48, inside], d: [21.76, -254.88, 144, 48, inside], e: [101.35, -158.84, 144, 48, inside], caixa: [-114.61, -302.88, 383.95, 216.03] };
    const { points } = routesOf({ nodes, edges: [['b', 'd'], ['c', 'caixa']] })[0];
    points.slice(1).forEach((q, i) => { const p = points[i], x = Math.abs(q.x - p.x), y = Math.abs(q.y - p.y); assert.ok(Math.min(x, y) < 1e-9 && Math.max(x, y) > 0.5, JSON.stringify(points)); });
    points.slice(2).forEach((q, i) => { const p = points[i], m = points[i + 1]; assert.ok((m.x - p.x) * (q.x - m.x) + (m.y - p.y) * (q.y - m.y) > -1e-9, JSON.stringify(points)); });
  });
  test('com nodePad: 0, ainda contorna: folga nenhuma não é desvio nenhum', () => {
    for (const m of MODES) assert.equal(enters(drawn(routesOf({ nodes: WALL, edges: [['a', 'b']], config: `${mode(m)}\ncollision: { nodePad: 0 }` })[0]), box(WALL.m)), false, m);
  });
  test('com um nó fixado sobre um container alheio, a aresta ainda contorna os outros', () => {
    const nodes = { c: [-400, -100, 1000, 700], f: [-380, 500, 60, 40, { parent: 'c' }], ...WALL };
    for (const m of MODES) assert.equal(enters(drawn(routesOf({ nodes, edges: [['a', 'b']], config: mode(m) })[0]), box(WALL.m)), false, m);
  });
  test('avoidNodes desligado, ou a mesma camada de sobreposição: passa direto', () => {
    const straightDown = [{ x: 72, y: 48 }, { x: 72, y: 300 }], nodes = { ...WALL, b: [0, 300] };
    assert.deepEqual(routesOf({ nodes, edges: [['a', 'b']], avoid: false })[0].points, straightDown);
    const m = [...nodes.m, { overlap: ['fio'] }];
    assert.deepEqual(routesOf({ nodes: { ...nodes, m }, edges: [['a', 'b', { overlap: ['fio'] }]] })[0].points, straightDown);
    assert.notDeepEqual(routesOf({ nodes: { ...nodes, m }, edges: [['a', 'b']] })[0].points, straightDown);
  });
  test('arestas não se evitam: podem se cruzar', () => {
    const [h, v] = routesOf({ nodes: { a: [-300, 0], b: [300, 0], c: [0, -200], d: [0, 200] }, edges: [['a', 'b'], ['c', 'd']] });
    assert.deepEqual([h.points.length, v.points.length], [2, 2]);
  });
  test('detour: false (quadro fora do orçamento): a rota simples, com as mesmas pontas', () => {
    const [re] = routesOf({ nodes: { ...WALL, b: [0, 300] }, edges: [['a', 'b']], detour: false });
    assert.equal(re.points.length, 2);
  });
});

describe('cenas inteiras, em `manhattan`', () => {
  // Tocos que se cruzam por um triz num vão apertado já caíram numa ligação direta,
  // inclinada, que nenhuma cena montada à mão mostrava.
  const all = gerados();
  for (const id of ['arquitetura-2', 'estados-1', 'fluxo-7']) {
    test(`${id}: todo trecho é horizontal ou vertical, com a cena andando e parada`, () => {
      const ir = buildIR(parse(all[id])), s = adapter.start(ir, DEFAULT_CONFIG), resolver = buildCollisionResolver(ir, { avoidAllNodes: true }), memory = {};
      const check = (when) => {
        for (const [e, { points }] of routeAll(ir, s, { config: DEFAULT_CONFIG, resolver, memory })) {
          assert.ok(points.slice(1).every((q, i) => Math.min(Math.abs(q.x - points[i].x), Math.abs(q.y - points[i].y)) < 1), `${when}, ${e}: ${JSON.stringify(points)}`);
        }
      };
      // os primeiros passos, com os nós ainda empilhados, não contam
      for (let n = 0; !s.settled && n < 1500; n++) { s.tick(); if (n > 20 && n % 25 === 0) check(`passo ${n}`); }
      check('parada');
    });
  }
});

test('o modo não muda a ponta, nem quando um texto não cabe na linha', () => {
  const scene = { nodes: { a: [12, 51], b: [209, 49], c: [43, 171], d: [216, 185] }, edges: [['a', 'd'], ['b', 'c'], ['a', 'b']], texts: { 0: [33, 126, 90, 14], 1: [175, 117, 90, 14], 2: [71, 188, 90, 14] } };
  const at = (mode) => routesOf({ ...scene, config: `router: { mode: ${mode} }` }).map((re) => [re.points[0], re.points.at(-1)].map((p) => [p.x, p.y].map((v) => Math.round(v * 100) / 100)));
  for (const mode of ['straight', 'curved']) assert.deepEqual(at(mode), at('manhattan'), mode);
});
