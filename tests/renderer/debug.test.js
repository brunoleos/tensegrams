// A depuração na tela (spec depuracao; src/renderer/debug.js).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { installDOM, makeSVG } from '../dom-mock.js';
import { desenhar } from '../../bench/desenhar.mjs';
import { CONJUNTOS } from '../../bench/dsl/conjuntos.mjs';
import { NODE_ATTRS, EDGE_ATTRS } from '../../src/dsl/attr-set.js';
import { END_PARAMS } from '../../src/dsl/endpoint-params.js';
import { REGION_KEYS } from '../../src/dsl/regions-ir.js';
import { LINE } from '../../src/dsl/line.js';

installDOM();
const { DEBUG_LAYERS, SEEN, debugMarks, renderDebug } = await import('../../src/renderer/debug.js');

const VIEW = { x: -5000, y: -5000, width: 10000, height: 10000 };
const sceneOf = (dsl, more = {}) => {
  const d = desenhar(dsl, more);
  return { ir: d.ir, layout: { positions: d.sessao.positions, containers: d.sessao.containers, scales: d.sessao.scales, routedEdges: d.rotas }, opts: d.config, session: d.sessao, visible: VIEW, ...more };
};
const marks = (layer, dsl, more) => debugMarks(layer, sceneOf(dsl, more));
const having = (list, key, value) => list.filter((m) => key in m && (value === undefined || m[key] === value));

test('toda chave da DSL se vê no desenho ou numa camada', () => {
  const shown = new Set([...SEEN, ...Object.values(DEBUG_LAYERS).flatMap((l) => l.mostra)]);
  const keys = [...[...NODE_ATTRS].map((k) => `nó.${k}`), ...[...EDGE_ATTRS].map((k) => `aresta.${k}`), ...END_PARAMS.map((k) => `ponta.${k}`), ...[...REGION_KEYS].map((k) => `região.${k}`)];
  assert.deepEqual(keys.filter((k) => !shown.has(k)), [], 'sem lugar para ver');
  assert.deepEqual([...shown].filter((k) => !keys.includes(k)), [], 'não existe na DSL');
});

describe('cada camada, em toda possibilidade da DSL', () => {
  // Um terço das cenas da suíte (bench/dsl), e as de regra rígida, que têm conflito.
  const cenas = CONJUNTOS.um().filter((s, i) => i % 3 === 0 || s.escolha.efeito === 'atrai e prende').map((s) => [s.id, sceneOf(s.dsl, s)]);
  for (const layer of Object.keys(DEBUG_LAYERS)) test(layer, () => {
    let total = 0;
    for (const [id, scene] of cenas) {
      const before = JSON.stringify([...scene.session.positions]), list = debugMarks(layer, scene);
      for (const m of list) for (const [k, v] of Object.entries(m)) assert.ok(typeof v !== 'number' || Number.isFinite(v), `${id}: ${layer} ${k}=${v}`);
      assert.equal(JSON.stringify([...scene.session.positions]), before, id);
      total += list.length;
    }
    assert.ok(total > 0, 'não desenhou nada');
  });
});

describe('caixas', () => {
  test('a folga acompanha a escala do container', () => {
    const list = marks('caixas', 'a: { parent: c }\nb: { parent: c }\nc: { size: [10 * line, 8 * line] }\nx: {}\n');
    const scene = sceneOf('a: { parent: c }\nb: { parent: c }\nc: { size: [10 * line, 8 * line] }\nx: {}\n'), k = scene.layout.scales.get('a');
    const gap = (id) => scene.layout.positions.get(id).x - having(list, 'data-node', id)[0].x;
    assert.ok(k < 0.8, `o conteúdo devia estar reduzido: ${k}`);
    assert.ok(Math.abs(gap('x') - 1.5 * LINE) < 0.01 && Math.abs(gap('a') - 1.5 * LINE * k) < 0.01, `${gap('x')} ${gap('a')}`);
  });
  test('container, texto, peso e nó fixado aparecem', () => {
    const list = marks('caixas', 'connections:\n  - [a, b]\na: { parent: c, weight: 0.8 }\nb: { parent: c }\nc: {}\n? [a, b]\n: { label: sim }\n');
    assert.deepEqual([...new Set(having(list, 'data-kind').map((m) => m['data-kind']))].sort(), ['container', 'node', 'text']);
    assert.equal(having(list, 'data-weight', 'a')[0].text, 'peso 0,8');
  });
});

describe('regiões', () => {
  const dsl = 'regions:\n  z: { shape: line, y: 9 * line, anchor: a, order: x }\na: {}\nb: { region: z, order: 1 }\nc: { region: z, order: 2 }\n';
  test('sem `draw`: núcleo, alcance, âncora, alvos e ordem', () => {
    const list = marks('regioes', dsl);
    for (const key of ['data-core', 'data-reach', 'data-anchor']) assert.equal(having(list, key, 'z').length, 1, key);
    assert.deepEqual(having(list, 'data-member').map((m) => m['data-member']), ['b', 'c']);
    assert.deepEqual(having(list, 'data-order').map((m) => m.text), ['ordem 1', 'ordem 2']);
  });
  test('quem não cumpre fica vermelho, e o conflito aparece', () => {
    const both = 'regions:\n  p: { shape: point, x: 15 * line, anchor: a, k: rigid }\n  q: { shape: point, x: -15 * line, anchor: a, k: rigid }\na: {}\nb: { region: [p, q] }\n';
    assert.deepEqual(having(marks('regioes', both), 'data-member').map((m) => m['data-ok']), [false, true]);
    assert.equal(having(marks('conflitos', both), 'data-conflict', 'rigid').length, 1);
  });
});

test('pontas: os contatos da forma, o usado, o ângulo, o toco e o espaço', () => {
  const list = marks('pontas', 'connections:\n  - [a, b]\na: { shape: diamond }\n? [a, b]\n: { end: { angle: 30 }, start: { snap: any } }\n');
  assert.equal(having(list, 'data-any', 'a').length, 1);
  assert.equal(having(list, 'data-contact', 'b').length, 4);
  assert.equal(having(list, 'data-used').length, 2);
  assert.deepEqual(having(list, 'data-angle').map((m) => m['data-angle']), ['b']);
  assert.equal(having(list, 'data-stub').length, 2);
  assert.equal(having(list, 'data-spacing').length, 2);
});

test('com um nó selecionado, pontas, rotas e forças são só as dele', () => {
  const dsl = 'connections:\n  - [a, b]\n  - [c, d]\n';
  assert.deepEqual([...new Set(having(marks('rotas', dsl, { selectedId: 'a' }), 'data-route').map((m) => m['data-route']))], ['e:a|b']);
  assert.deepEqual([...new Set(having(marks('pontas', dsl, { selectedId: 'a' }), 'data-used').map((m) => m['data-edge']))], ['e:a|b']);
  assert.ok(having(marks('forcas', dsl), 'data-force', 'cabo').length > 1);
  assert.deepEqual([...new Set(having(marks('forcas', dsl, { selectedId: 'a' }), 'data-force').map((m) => m['data-node']))], ['a']);
});

test('rotas, textos e nomes', () => {
  const dsl = 'connections:\n  - [a, b]\na: { viewLayers: [base] }\n? [a, b]\n: { label: sim, mode: curved, onHidden: promote }\n';
  assert.match(having(marks('rotas', dsl), 'data-mode')[0].text, /só esta: curved/);
  assert.ok(having(marks('rotas', dsl), 'data-control').length > 0);
  assert.equal(having(marks('textos', dsl), 'data-text').length, 1);
  assert.equal(having(marks('textos', dsl), 'data-held').length, 1);
  assert.deepEqual(having(marks('nomes', dsl), 'data-name').map((m) => m.text), ['a · visão: base', 'b', 'a–b · promote']);
});

test('só desenha as camadas ligadas, e some ao desligar', () => {
  const svg = makeSVG(), scene = sceneOf('connections:\n  - [a, b]\n');
  const ids = () => new Set([...svg.querySelectorAll('.collision-debug')].flatMap((g) => [...g.children].map((c) => c.getAttribute('data-debug'))));
  renderDebug(svg, new Set(['caixas', 'nomes']), scene);
  assert.deepEqual([...ids()], ['caixas', 'nomes']);
  renderDebug(svg, null, scene);
  assert.equal(ids().size, 0);
});
