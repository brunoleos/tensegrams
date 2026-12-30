// O texto desliza na linha da sua aresta (spec arestas): lugar livre mais perto do
// meio; sem lugar, a linha passa pelo espaço que o motor guardou.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { routesOf, box, enters } from '../_util/routes.js';
import { placeTexts } from '../../src/routing/texts.js';
import { MODES } from '../../src/dsl/config-schema.js';

const mid = (r) => [r.x + r.width / 2, r.y + r.height / 2];
const cover = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const near = (got, want, eps = 3) => assert.ok(Math.hypot(got[0] - want[0], got[1] - want[1]) <= eps, `${got} em vez de ${want}`);

describe('com lugar livre na linha', () => {
  // o motor guardou o espaço longe da linha reta entre os dois
  const scene = { nodes: { a: [0, 0], b: [0, 300] }, edges: [['a', 'b']], texts: { 0: [120, 160, 60, 14] } };
  for (const mode of MODES) {
    test(`${mode}: o texto fica no meio dela, e ela não dobra por causa dele`, () => {
      const [re] = routesOf({ ...scene, config: `router: { mode: ${mode} }` });
      assert.equal(re.points.length, 2);
      near(mid(re.text), [72, 174]);
      assert.deepEqual([re.text.width, re.text.height], [60, 14]);
    });
  }
  test('outra linha passa pelo meio: o texto fica ao lado dela', () => {
    const [ab] = routesOf({ nodes: { a: [0, 0], b: [0, 300], c: [-300, 150], d: [300, 150] }, edges: [['a', 'b'], ['c', 'd']], texts: { 0: [40, 160, 60, 14] } });
    const [cd] = routesOf({ nodes: { a: [0, 0], b: [0, 300], c: [-300, 150], d: [300, 150] }, edges: [['c', 'd'], ['a', 'b']], texts: { 1: [40, 160, 60, 14] } });
    assert.equal(ab.points.length, 2);
    assert.equal(enters(cd.points, ab.text), false, JSON.stringify([ab.text, cd.points]));
    assert.ok(Math.abs(mid(ab.text)[1] - 174) < 30, 'o mais perto do meio que dá');
  });
  test('duas linhas vizinhas com texto: um não encosta no outro', () => {
    const [p, q] = routesOf({ nodes: { a: [0, 0], b: [0, 300] }, edges: [['a', 'b'], ['a', 'b']], texts: { 0: [0, 160, 60, 14], 1: [80, 160, 60, 14] } });
    assert.equal(cover(p.text, q.text), false, JSON.stringify([p.text, q.text]));
  });
});

describe('sem lugar livre na linha', () => {
  // O caminho mais curto passa por um vão de 60, e o texto tem 200.
  const nodes = { a: [0, 0], b: [0, 300], e: [-132, 60, 174, 228], d: [102, 60, 174, 228] };
  test('a linha passa pelo espaço que o motor guardou', () => {
    const [re] = routesOf({ nodes, edges: [['a', 'b']], texts: { 0: [310, 160, 200, 14] } });
    assert.deepEqual(mid(re.text), [410, 167]);
    assert.ok(enters(re.points, re.text), JSON.stringify(re.points));
    for (const id of ['e', 'd']) assert.equal(enters(re.points, box(nodes[id])), false, id);
  });
  test('com um texto que cabe no vão, ela segue reta', () => {
    const [re] = routesOf({ nodes, edges: [['a', 'b']], texts: { 0: [310, 160, 20, 14] } });
    assert.equal(re.points.length, 2);
  });
});

describe('em movimento', () => {
  test('parte dos textos do passo anterior: quem não coube continua no espaço guardado', () => {
    const memory = {}, scene = { nodes: { a: [0, 0], b: [0, 300], e: [-132, 60, 174, 228], d: [102, 60, 174, 228] }, edges: [['a', 'b']], texts: { 0: [310, 160, 200, 14] }, memory };
    const [still] = routesOf(scene), [moved] = routesOf({ ...scene, moving: true });
    assert.deepEqual(moved.points, still.points);
    assert.deepEqual([...memory.held], ['e0']);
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

test('o texto não cobre as setas da própria linha', () => {
  const line = [{ x: 0, y: 0 }, { x: 100, y: 0 }], put = (width, arrows) => placeTexts({ texts: [{ id: 'e', width, height: 14, k: 1 }], bodies: [{ x: -50, y: -20, width: 50, height: 40 }, { x: 100, y: -20, width: 50, height: 40 }], fixed: new Map(), lines: new Map([['e', line]]), arrows: new Map([['e', arrows]]) });
  assert.deepEqual(put(86, [0, 0]).homeless, []);
  assert.deepEqual(put(86, [0, 12]).homeless, ['e']);
  const { boxes, homeless } = put(70, [0, 12]);
  assert.deepEqual(homeless, []);
  assert.ok(boxes.get('e').x + 70 <= 88 + 1e-6);
});
