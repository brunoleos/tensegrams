// O lugar do texto na linha da sua aresta (spec arestas): o livre mais perto do meio; sem
// nenhum, a rota o marca, e a linha passa pelo corpo que o motor lhe der. `texts` são esses
// corpos.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { bodyAt, boxOf } from '../../src/routing/end-body.js';
import { routesOf, box, enters } from '../_util/routes.js';
import { edgeTextSize } from '../../src/dsl/text-metrics.js';
import { placeTexts as place } from '../../src/routing/texts.js';
import { DEFAULT_CONFIG } from '../_util/config.js';
import { MODES } from '../../src/dsl/config-schema.js';

const placeTexts = (scene) => place({ text: DEFAULT_CONFIG.text, ...scene });
const body = (...o) => { const at = bodyAt(...o); return { at, box: boxOf(at) }; };

const mid = (r) => [r.x + r.width / 2, r.y + r.height / 2];
const cover = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const near = (got, want, eps = 3) => assert.ok(Math.hypot(got[0] - want[0], got[1] - want[1]) <= eps, `${got} em vez de ${want}`);

const label = 'enviar a confirmação', size = edgeTextSize(label);

describe('com lugar livre na linha', () => {
  const scene = { nodes: { a: [0, 0], b: [0, 300] }, edges: [['a', 'b', { label }]] };
  for (const mode of MODES) {
    test(`${mode}: o texto fica no meio dela, e ela não dobra por causa dele`, () => {
      const [re] = routesOf({ ...scene, config: `router: { mode: ${mode} }` });
      assert.equal(re.points.length, 2);
      near(mid(re.text), [72, 174]);
      assert.deepEqual([re.text.width, re.text.height], [size.width, size.height]);
      assert.equal(re.homeless, undefined);
    });
  }
  test('outra linha passa pelo meio: o texto fica ao lado dela', () => {
    const [ab, cd] = routesOf({ nodes: { a: [0, 0], b: [0, 300], c: [-300, 150], d: [300, 150] }, edges: [['a', 'b', { label }], ['c', 'd']] });
    assert.equal(ab.points.length, 2);
    assert.equal(enters(cd.points, ab.text), false, JSON.stringify([ab.text, cd.points]));
    assert.ok(Math.abs(mid(ab.text)[1] - 174) < 30, 'o mais perto do meio que dá');
  });
  test('duas linhas vizinhas com texto: um não encosta no outro', () => {
    const [p, q] = routesOf({ nodes: { a: [0, 0], b: [0, 300] }, edges: [['a', 'b', { label: 'vai' }], ['a', 'b', { label: 'vem' }]] });
    assert.equal(cover(p.text, q.text), false, JSON.stringify([p.text, q.text]));
    assert.deepEqual([p.homeless, q.homeless], [undefined, undefined]);
  });
});

describe('sem lugar livre na linha', () => {
  // O caminho mais curto passa por um vão de 60, e o texto tem mais de 100.
  const nodes = { a: [0, 0], b: [0, 300], e: [-132, 40, 174, 268], d: [102, 40, 174, 268] };
  test('a rota o marca, com o comprimento da linha: é quem pede espaço', () => {
    const [re] = routesOf({ nodes, edges: [['a', 'b', { label }]] });
    assert.equal(re.points.length, 2);
    assert.ok(Math.abs(re.homeless - 252) < 1, `${re.homeless}`);
  });
  for (const mode of MODES) test(`${mode}: com um corpo no motor, a linha passa por ele`, () => {
    const body = [310, 160, 100, 14], [re] = routesOf({ nodes, edges: [['a', 'b', { label }]], texts: { 0: body }, config: `router: { mode: ${mode} }` });
    assert.deepEqual(re.text, box(body), 'o texto não sai do seu colisor');
    assert.equal(re.homeless, undefined);
    assert.ok(enters(re.points, re.text), JSON.stringify(re.points));
    if (mode !== 'curved') for (const id of ['e', 'd']) assert.equal(enters(re.points, box(nodes[id])), false, id);
  });
  test('quem pede não depende do modo: noutro, o texto fica onde coube na rota de medida', () => {
    // Em manhattan a linha desce rente a `b`, com o texto justo ao lado dele; reta, ela se
    // inclina para `b` logo depois do toco, e o texto o cobriria.
    const b = [Math.ceil(72 + size.width / 2 + DEFAULT_CONFIG.text.fromNode) + 1, 52, 144, 200];
    const at = (mode) => routesOf({ nodes: { a: [0, 0], b }, edges: [['a', 'b', { label }]], config: `router: { mode: ${mode} }\nendpoints: { stub: 0.5 * arrow }` })[0];
    const measured = at('manhattan');
    for (const mode of MODES) {
      const re = at(mode);
      assert.equal(re.homeless, undefined, mode);
      assert.equal(cover(re.text, box(b)), false, `${mode}: ${JSON.stringify([re.text, b, re.points])}`);
      assert.deepEqual(re.text, measured.text, mode);
    }
  });
});

describe('containers', () => {
  const inside = (r, o) => r.x >= o.x && r.y >= o.y && r.x + r.width <= o.x + o.width && r.y + r.height <= o.y + o.height;
  // `a` fica fora, e `b`, dentro de `c`: a linha entra pela esquerda
  const nodes = { a: [-400, 100, 60, 48], c: [0, 0, 900, 260], b: [700, 100, 144, 48, { parent: 'c' }] }, wall = box(nodes.c);
  const textIn = (config, more = {}) => routesOf({ nodes: { ...nodes, ...more }, edges: [['a', 'b', { label }]], config })[0].text;
  test('o texto entra no container em que a aresta entra, sem tocar a parede', () => {
    const t = textIn('');
    assert.ok(inside(t, wall), JSON.stringify(t));
    // com o meio da linha em cima da parede, ele fica de um lado dela
    const u = textIn('', { a: [-760, 100, 60, 48] });
    assert.ok(inside(u, wall) || u.x + u.width <= 0, JSON.stringify(u));
  });
  test('com `text.enter: false`, fica fora', () => {
    const t = textIn('text: { enter: false }');
    assert.ok(t.x + t.width <= 0, JSON.stringify(t));
  });
  test('entre dois nós do mesmo container, fica dentro dele', () => {
    const [re] = routesOf({ nodes: { c: [0, 0, 400, 400], a: [20, 60, 144, 48, { parent: 'c' }], b: [20, 300, 144, 48, { parent: 'c' }] }, edges: [['a', 'b', { label }]] });
    assert.ok(inside(re.text, box([0, 0, 400, 400])), JSON.stringify(re.text));
    // a linha sai dele para contornar `m`; o texto, não
    const c = [0, 0, 300, 440], [out] = routesOf({ nodes: { c, a: [80, 60, 144, 48, { parent: 'c' }], m: [5, 200, 290, 40, { parent: 'c' }], b: [80, 330, 144, 48, { parent: 'c' }] }, edges: [['a', 'b', { label: 'vai' }]] });
    assert.ok(out.points.some((p) => p.x < 0 || p.x > 300), JSON.stringify(out.points));
    assert.ok(inside(out.text, box(c)), JSON.stringify(out.text));
  });
  test('a camada de sobreposição libera a linha, e não o texto', () => {
    const m = [-20, 60, 184, 220, { overlap: ['x'] }], [re] = routesOf({ nodes: { a: [0, 0], b: [0, 500], m }, edges: [['a', 'b', { label, overlap: ['x'] }]] });
    assert.ok(enters(re.points, box(m)), 'a linha passa sobre o nó');
    assert.equal(cover(re.text, box(m)), false, JSON.stringify(re.text));
  });
  test('nem sobre um container aberto: por cima dele, a linha passa; dentro dele, só entra o texto de quem entra', () => {
    const c = [-60, 60, 264, 300, { overlap: ['x'] }], [re] = routesOf({ nodes: { a: [0, 0], b: [0, 560], c, d: [-50, 300, 40, 40, { parent: 'c' }] }, edges: [['a', 'b', { label, overlap: ['x'] }]] });
    assert.ok(enters(re.points, box(c)), 'a linha passa sobre o container');
    assert.equal(cover(re.text, box(c)), false, JSON.stringify(re.text));
  });
});

describe('placeTexts', () => {
  const line = [{ x: 0, y: 0 }, { x: 200, y: 0 }], t = { id: 't', width: 40, height: 14, k: 1 };
  test('quem tem menos escolha vai primeiro', () => {
    // `u` só tem o meio, que é também o preferido de `t`, o primeiro da lista
    const short = [{ x: 80, y: 12 }, { x: 120, y: 12 }];
    const { homeless, boxes } = placeTexts({ texts: [t, { ...t, id: 'u' }], lines: new Map([['t', line], ['u', short]]), bodies: [], fixed: new Map() });
    assert.deepEqual(homeless, []);
    assert.equal(cover(boxes.get('t'), boxes.get('u')), false);
  });
  test('sem lugar, volta em `homeless`, e ainda assim fica no meio da linha', () => {
    const { homeless, boxes } = placeTexts({ texts: [t], lines: new Map([['t', line]]), bodies: [{ x: -10, y: -10, width: 220, height: 20 }], fixed: new Map() });
    assert.deepEqual(homeless, ['t']);
    assert.deepEqual(mid(boxes.get('t')), [100, 0]);
  });
});

test('o texto não cobre as pontas da própria linha', () => {
  const end = [body({ x: 100, y: 0 }, { x: -1, y: 0 }, { long: 12, wide: 18 })];
  const line = [{ x: 0, y: 0 }, { x: 100, y: 0 }], put = (width, ends) => placeTexts({ texts: [{ id: 'e', width, height: 14, k: 1 }], bodies: [{ x: -50, y: -20, width: 50, height: 40 }, { x: 100, y: -20, width: 50, height: 40 }], fixed: new Map(), lines: new Map([['e', line]]), ends });
  assert.deepEqual(put(86, []).homeless, []);
  assert.deepEqual(put(86, end).homeless, ['e']);
  const { boxes, homeless } = put(70, end);
  assert.deepEqual(homeless, []);
  assert.ok(boxes.get('e').x + 70 <= 88 + 1e-6);
});

describe('texto e ponta', () => {
  const t = { id: 't', width: 40, height: 14, k: 1 };
  test('a ponta é reta: o texto não a cobre nem depois da dobra', () => {
    // toco de 8, seta de 32: a linha dobra, e passa de novo embaixo da seta
    const bent = [[0, 0], [0, 8], [-40, 8], [-40, 24], [10, 24], [10, 90]].map(([x, y]) => ({ x, y }));
    const { boxes, homeless } = placeTexts({ texts: [{ ...t, width: 70 }], lines: new Map([['t', bent]]), bodies: [], fixed: new Map(), ends: [body({ x: 0, y: 0 }, { x: 0, y: 1 }, { long: 32, wide: 1 })] }), b = boxes.get('t');
    assert.deepEqual(homeless, []);
    assert.equal(cover(b, { x: -0.5, y: 0, width: 1, height: 32 }), false, JSON.stringify(b));
  });
});

test('o texto não cobre a seta de outra aresta, que é mais larga que a linha', () => {
  // `u` chega embaixo, 26 ao lado do meio de `t`: a linha dela não toca o texto; o corpo da ponta, sim
  const t = { id: 't', width: 40, height: 14, k: 1 }, lines = new Map([['t', [{ x: 0, y: 0 }, { x: 0, y: 200 }]], ['u', [{ x: 26, y: 80 }, { x: 26, y: 400 }]]]);
  const put = (ends) => placeTexts({ texts: [t], lines, bodies: [], fixed: new Map(), ends }).boxes.get('t');
  assert.deepEqual(mid(put([])), [0, 100]);
  const box = put([body({ x: 26, y: 80 }, { x: 0, y: 1 }, { long: 40, wide: 48 })]);
  // e guarda dele a mesma distância que guarda de uma linha, 2
  assert.ok(box.y + box.height <= 78 + 1e-6 || box.y >= 122 - 1e-6, JSON.stringify(box));
});
