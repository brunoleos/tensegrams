// O corpo de uma ponta (spec pontas-de-aresta): tamanho, lugar e quem entra nele.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { bodyAt, boxOf, cornersOf, overlaps } from '../../src/routing/end-body.js';
import { endLengths, readEndBlock } from '../../src/dsl/endpoint-params.js';
import { DEFAULT_CONFIG } from '../../src/dsl/config.js';
import { enters, routesOf } from '../_util/routes.js';
import { desenhar } from '../../bench/desenhar.mjs';
import { conferir } from '../../bench/dsl/regras.mjs';
import { CONJUNTOS } from '../../bench/dsl/conjuntos.mjs';
import { MODES } from '../../src/dsl/config-schema.js';

const ARROW = 12, params = (p) => readEndBlock({ stub: 0, neck: '0.25 * arrow', spacing: 'head + 0.5 * arrow', style: 'filledArrow', ...p }, (m) => { throw new Error(m); });
const size = (p, e = {}, k) => endLengths(params(p), e, DEFAULT_CONFIG, k).body;

describe('tamanho', () => {
  test('com desenho: a seta mais o `neck`, na largura do `spacing`', () => assert.deepEqual(size({}), { long: 15, wide: 18 }));
  test('sem desenho: só o `neck`, e a largura da linha no lugar da seta', () => assert.deepEqual(size({ style: 'none' }), { long: 3, wide: 1.5 + 6 }));
  test('cada ponta tem o seu: o desenho de uma não muda a outra', () => {
    const [re] = routesOf({ nodes: { a: [0, 0], b: [0, 200], c: [300, 0], d: [300, 200] }, edges: [['a', 'b', { start: { style: 'none' }, end: { style: 'filledArrow' } }]] });
    assert.deepEqual(re.bodies.map(({ at }) => Math.max(...at.map((p) => p.x)) - Math.min(...at.map((p) => p.x))), [7.5, 18]);
  });
  test('com o `spacing` menor que o desenho, a largura é a dele', () => {
    assert.deepEqual(size({ spacing: 0 }), { long: 15, wide: 12 });
    assert.deepEqual(size({ spacing: 0, style: 'none' }), { long: 3, wide: 1.5 });
  });
  test('a linha dobra a um raio do corpo, sem passar do toco', () => {
    const fold = (stub, radius) => endLengths(params({ stub }), { radius }, DEFAULT_CONFIG).fold;
    assert.deepEqual([fold('2 * arrow', 8), fold('2 * arrow', 80), fold(0, 8)], [15 + 8, 24, 15]);
  });
  test('um comprimento em `line` segue a escala', () => assert.equal(size({ neck: '1 * line' }, {}, 1 / 2).long, ARROW / 2 + 8));
});

test('sai do contato na direção da ponta, também inclinado', () => {
  const r = (ps) => ps.map((p) => [Math.round(p.x * 100) / 100 + 0, Math.round(p.y * 100) / 100 + 0]);
  assert.deepEqual(r(bodyAt({ x: 10, y: 20 }, { x: 0, y: 1 }, { long: 15, wide: 18 })), [[1, 20], [1, 35], [19, 35], [19, 20]]);
  const s = Math.SQRT1_2;
  assert.deepEqual(r(bodyAt({ x: 0, y: 0 }, { x: s, y: s }, { long: 10 / s, wide: 2 / s }))[1], [9, 11]);
});

test('encostar não é entrar, e um corpo sem largura não pega ninguém', () => {
  const b = bodyAt({ x: 0, y: 0 }, { x: 1, y: 0 }, { long: 15, wide: 18 }), at = (x, y) => cornersOf({ x, y, width: 10, height: 10 });
  assert.deepEqual([at(15, 0), at(14, 0), at(0, 9), at(0, 8)].map((q) => overlaps(b, q)), [false, true, false, true]);
  assert.equal(overlaps(b, at(14, 0), 2), false, 'até 2, não conta');
  assert.equal(overlaps(bodyAt({ x: 0, y: 5 }, { x: 1, y: 0 }, { long: 15, wide: 0 }), at(5, 0)), false);
  // inclinado: a caixa em volta dele tocaria, ele não
  const d = Math.SQRT1_2;
  assert.equal(overlaps(bodyAt({ x: 0, y: 0 }, { x: d, y: d }, { long: 40, wide: 4 }), at(18, 0)), false);
});

test('a rota devolve o corpo de cada ponta, no lugar dela', () => {
  const [re] = routesOf({ nodes: { a: [0, 0], b: [0, 200] }, edges: [['a', 'b']] });
  assert.deepEqual(re.bodies.map(({ node, at }) => [node, Math.min(...at.map((p) => p.y)), Math.max(...at.map((p) => p.y)), Math.max(...at.map((p) => p.x)) - Math.min(...at.map((p) => p.x))]), [['a', 48, 51, 7.5], ['b', 185, 200, 18]]);
});

describe('a linha vai por fora do corpo das pontas alheias', () => {
  const thick = 'edge: { thickness: 4 }';
  // `corpo`: quantas linhas passam por dentro do corpo de uma ponta que não é delas
  const over = (list) => list.flatMap((re) => list.filter((o) => o !== re).flatMap((o) => o.bodies.filter(({ at }) => enters(re.points, boxOf(at), -1)))).length;
  // `pedidos` fica de frente para `banco`, e a linha para `fila` sobe entre os dois.
  const scene = { nodes: { pedidos: [212, 0], banco: [0, 0], fila: [-100, -120] }, edges: [['pedidos', 'banco'], ['pedidos', 'fila']] };
  test('entre dois nós de frente, a linha dobra antes da seta que chega no outro', () => {
    for (const mode of ['manhattan', 'straight', 'curved']) {
      const out = routesOf({ ...scene, config: `router: { mode: ${mode} }\n${thick}` });
      assert.equal(over(out), 0, `${mode}: ${JSON.stringify(out.map((re) => re.points))}`);
    }
  });
  test('sem corredor ali, a ponta usa outro contato', () => {
    // 48 entre os dois: os corpos da própria aresta, e mais nada
    const out = routesOf({ ...scene, nodes: { ...scene.nodes, pedidos: [192, 0] }, config: thick });
    assert.equal(over(out), 0, JSON.stringify(out.map((re) => re.points)));
    assert.notEqual(out[1].points[0].x, 192);
  });
  test('sem desvio (`avoidNodes: false`) ou com uma camada de sobreposição em comum, a linha pode passar', () => {
    const cross = (more, opts) => over(routesOf({
      nodes: { a: [0, 0, 144, 48, more], b: [0, 200, 144, 48, more], c: [-300, 167], d: [300, 167] },
      edges: [['a', 'b', more], ['c', 'd', { ...more, mode: 'straight' }]], ...opts,
    }));
    assert.deepEqual([cross({}), cross({ overlap: ['x'] }), cross({}, { avoid: false, config: 'collision: { avoidNodes: false }' })], [0, 1, 1]);
  });
  test('num lado sem lugar para todas, cada linha segue reta pela sua ponta', () => {
    // três setas grossas pedem 48 cada uma, e o lado tem 48 ao todo
    const nodes = { t: [0, 0], a: [400, -120], b: [400, 0], c: [400, 120] }, config = `${thick}\nendpoints: { end: { snap: { angles: [90] } } }`;
    const out = routesOf({ nodes, edges: [['a', 't'], ['b', 't'], ['c', 't']], config });
    assert.deepEqual(out.map((re) => re.points.length), [4, 2, 4], JSON.stringify(out.map((re) => re.points)));
  });
  // Cenas em que o corredor entre dois nós é do tamanho dos corpos, ou quase.
  const tight = `collision: { nodePad: 0.75 * line }\n${thick}`, passes = 'a linha não passa sobre a ponta alheia', back = 'a linha não volta sobre si', apart = 'um trecho não corre em cima de outro';
  for (const [id, config, regra] of [
    ['03-arquitetura × 01-padrao', thick, passes], ['arquitetura-2', thick, passes],   // ao separar as linhas de um corredor, nenhuma vai parar sobre uma ponta
    ['03-arquitetura × 01-padrao', thick, back],   // o toco encurta, e a linha dobra antes da seta
    ['A3', thick, 'cada modo dobra do seu jeito'], ['estados-5', tight, apart],
  ]) test(`${id}, com ${config === thick ? 'setas grossas' : 'setas grossas e folga pequena'}: ${regra}`, () => {
    const s = [...CONJUNTOS.reais(), ...CONJUNTOS.exemplos()].find((c) => c.id === id);
    assert.deepEqual(conferir(desenhar(s.dsl, { ...s, config }), MODES, regra), []);
  });
});
