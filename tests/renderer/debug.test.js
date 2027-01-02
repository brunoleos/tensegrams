// A depuração na tela (spec depuracao; src/renderer/debug.js).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { installDOM, makeSVG } from '../dom-mock.js';
import { desenhar } from '../../bench/desenhar.mjs';
import { CONJUNTOS } from '../../bench/dsl/conjuntos.mjs';
import { NODE_ATTRS, EDGE_ATTRS } from '../../src/dsl/attr-set.js';
import { END_PARAMS } from '../../src/dsl/endpoint-params.js';
import { REGION_KEYS } from '../../src/dsl/regions-ir.js';
import { SCHEMA } from '../../src/dsl/config-schema.js';
import { parseConfig } from '../../src/dsl/config.js';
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

const SPACES = SCHEMA.filter((s) => s.space && !s.optional).map((s) => `config.${s.path.join('.')}`);
test('toda chave da DSL, e todo espaçamento da config, se vê no desenho ou numa camada', () => {
  const shown = new Set([...SEEN, ...Object.values(DEBUG_LAYERS).flatMap((l) => l.mostra)]);
  assert.ok(SPACES.length > 30);
  const keys = [...[...NODE_ATTRS].map((k) => `nó.${k}`), ...[...EDGE_ATTRS].map((k) => `aresta.${k}`), ...END_PARAMS.map((k) => `ponta.${k}`), ...[...REGION_KEYS].map((k) => `região.${k}`), ...SPACES];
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
    assert.deepEqual([...new Set(having(list, 'data-kind').map((m) => m['data-kind']))].sort(), ['across', 'container', 'end', 'node', 'text', 'upright'].filter((k) => having(list, 'data-kind', k).length));
    // um trecho, na direção da linha, da largura de duas pontas sem desenho
    const [part] = list.filter((m) => ['across', 'upright'].includes(m['data-kind']));
    assert.ok(part && Math.abs(Math.min(part.width, part.height) - 7.5) < 1e-6, JSON.stringify(part));
    assert.equal(having(list, 'data-weight', 'a')[0].text, 'peso 0,8');
  });
});

// Um comprimento da config que não é distância (tamanho, alcance de força, custo, velocidade)
// não precisa de marca. Um novo tem de dizer o que é: `space: true` no esquema, ou aqui.
test('todo comprimento da config ou é espaçamento, ou está nesta lista', () => {
  const NOT = {
    tamanho: ['router.radius', 'node.width', 'node.height', 'node.round', 'text.node', 'text.edge', 'text.title', 'text.detail', 'region.point', 'debug.mark', 'debug.font'],
    custo: ['cost.turn', 'cost.keep', 'cost.sideways', 'cost.closer', 'cost.over', 'cost.covered', 'cost.shared', 'live.textSwitch'],
    movimento: ['live.slack', 'live.centerReach', 'live.textReach', 'live.velocityCap', 'live.restSpeed', 'rules.creep', 'seed.length', 'seed.radius', 'seed.ring'],
    'o que não se vê': ['view.seen', 'lanes.over', 'text.step'],
    tela: ['view.fitMargin', 'view.around', 'view.tapMove'],
  };
  const lengths = SCHEMA.filter((s) => s.type === 'length' && !s.space).map((s) => s.path.join('.'));
  assert.deepEqual(lengths.sort(), Object.values(NOT).flat().sort());
});

describe('cada espaçamento da config muda a marca que o mostra', () => {
  const DSL = 'connections:\n  - [a, b, 1]\n  - [a, b, 2]\n  - [a, d]\n  - [a, a]\n  - [c, c]\nregions:\n  r: { shape: line, y: 9 * line, anchor: a, k: rigid, order: x }\na: { label: um, detail: mais }\nb: { region: r, order: 1 }\nc: { shape: diamond, region: r, order: 2 }\nd: { parent: caixa }\ncaixa: {}\n? [a, b, 1]\n: { label: um texto que não cabe na linha }\n? [a, d]\n: { label: sim }\n';
  // Dois nós fixados com um terceiro no caminho: a linha desvia dele, com pouca folga.
  const pins = new Map([['a', { x: 0, y: 0 }], ['b', { x: 0, y: 260 }], ['m', { x: 0, y: 130 }], ['n', { x: 190, y: 130 }]]);
  const scenes = [sceneOf(DSL), sceneOf('connections:\n  - [a, b]\nm: {}\nn: {}\n', { live: { userPins: pins } }), sceneOf('connections:\n  - [a, b]\nb: {}\nm: {}\n', { live: { userPins: new Map([['a', { x: 0, y: 0 }], ['b', { x: 0, y: 260 }], ['m', { x: 92, y: 130 }]]) } })];
  for (const key of SPACES) test(key.slice(7), () => {
    const path = key.split('.').slice(1), { type, unit, min, max } = SCHEMA.find((s) => s.path.join('.') === path.join('.'));
    if (key === 'config.region.label') return;   // o próprio desenho (tests/renderer/regions.test.js)
    const value = type === 'list' ? [min, max, max, max] : unit ? `${max} * ${unit}` : max;
    const changed = parseConfig(path.reduceRight((o, k) => ({ [k]: o }), value) && JSON.stringify(path.reduceRight((o, k) => ({ [k]: o }), value))).options;
    const [layer] = Object.keys(DEBUG_LAYERS).filter((l) => DEBUG_LAYERS[l].mostra.includes(key));
    // As regiões trazem o alcance da descrição já lida.
    const again = (s) => (key === 'config.region.reach' ? sceneOf(DSL, { config: `region: { reach: ${max} * line }` }) : { ...s, opts: changed });
    assert.ok(scenes.some((s) => JSON.stringify(debugMarks(layer, s)) !== JSON.stringify(debugMarks(layer, again(s)))), `«${DEBUG_LAYERS[layer].label}» não muda`);
  });
});

describe('espaços', () => {
  test('a cota entre dois nós ligados mede o vão, em linhas', () => {
    const scene = sceneOf('connections:\n  - [a, b]\n'), [gap] = having(debugMarks('espacos', scene), 'data-gap'), [a, b] = ['a', 'b'].map((id) => scene.layout.positions.get(id));
    const along = Math.abs(a.x - b.x) > Math.abs(a.y - b.y) ? Math.abs(a.x - b.x) - a.width : Math.abs(a.y - b.y) - a.height;
    assert.ok(Math.abs(Math.hypot(gap.x2 - gap.x1, gap.y2 - gap.y1) - along) < 1e-6);
    assert.match(debugMarks('espacos', scene).find((m) => / lin/.test(m.text)).text, /^[\d,]+ lin · folga$/);
  });
  test('duas linhas no mesmo corredor têm uma cota, do tamanho do espaço entre elas', () => {
    const list = marks('espacos', 'connections:\n  - [a, b, 1]\n  - [a, b, 2]\n'), [lane, ...more] = having(list, 'data-lane');
    assert.equal(more.length, 0);
    assert.ok(Math.abs(Math.hypot(lane.x2 - lane.x1, lane.y2 - lane.y1) - 18) < 0.1, JSON.stringify(lane));
  });
  test('a linha que passa perto da ponta de outra aresta mostra a distância que guarda dela', () => {
    const pins = { live: { userPins: new Map([['pedidos', { x: 300, y: 0 }], ['banco', { x: 0, y: 0 }], ['fila', { x: -100, y: -160 }]]) } };
    const list = marks('espacos', 'connections:\n  - [pedidos, banco]\n  - [pedidos, fila]\n', { ...pins, config: 'edge: { thickness: 4 }' });
    assert.ok(having(list, 'data-detour-end').length > 0);
  });
  test('o corredor que as linhas abriram tem cota própria, e o nó que cresceu mostra o tamanho de antes', () => {
    const dsl = `connections:\n${[1, 2, 3, 4].map((i) => `  - [a, b, ${i}]`).join('\n')}\n`, more = { config: 'collision: { nodePad: 0.375 * line }\nedge: { thickness: 4 }\nendpoints: { snap: { angles: [90, 270] } }\n' };
    assert.ok(having(marks('caixas', dsl, more), 'data-grown').length > 0);
    const zig = 'connections:\n  - [a, x]\n  - [b, y]\n  - [c, z]\n  - [a, y]\n  - [b, z]\n  - [c, x]\n';
    assert.ok(having(marks('espacos', zig, { config: more.config }), 'data-corridor').length > 0);
  });
  test('com alguém no meio, não há cota entre os dois', () => {
    const pins = (y) => ({ live: { userPins: new Map([['a', { x: 0, y: 0 }], ['b', { x: 0, y: 260 }], ['m', { x: 0, y }]]) } }), dsl = 'connections:\n  - [a, b]\nm: {}\n';
    const between = (y) => having(marks('espacos', dsl, pins(y)), 'data-gap', 'a b').length;
    assert.deepEqual([between(130), between(600)], [0, 1]);
  });
  test('o desvio diz com que folga passou, e o laço, que medida o decidiu', () => {
    const list = marks('espacos', 'connections:\n  - [a, a]\n');
    assert.equal(having(list, 'data-loop').length, 1);
    assert.match(list.find((m) => m.title).title, /do lado .* da folga, .* do vão/);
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
  assert.equal(having(list, 'data-neck').length, 2);
});

describe('o corpo da ponta', () => {
  const dsl = 'connections:\n  - [a, b]\n', tight = { config: 'collision: { nodePad: 0.375 * line }\nedge: { thickness: 4 }\n' };
  const size = (m) => { const p = m.points.split(' ').map((q) => q.split(',').map(Number)), d = (i, j) => Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]); return [d(0, 1), d(1, 2)].map((v) => Math.round(v * 100) / 100); };
  test('«Caixas» o mostra no lugar dele: 15 por 18 com a seta padrão, 3 por 7,5 sem desenho', () => {
    const list = having(marks('caixas', dsl), 'data-kind', 'end');
    assert.deepEqual(list.map((m) => [m['data-node'], size(m)]), [['a', [3, 7.5]], ['b', [15, 18]]]);
  });
  test('«Pontas» marca o `neck`, atrás do desenho', () => {
    const [a, b] = having(marks('pontas', dsl), 'data-neck'), long = (m) => Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
    assert.ok([a, b].every((m) => Math.abs(long(m) - 3) < 1e-6));
  });
  test('quando alguém se afastou por ela, «Pontas» e a cota dizem', () => {
    assert.equal(having(marks('pontas', dsl), 'data-room').length, 0);
    assert.ok(having(marks('pontas', dsl, tight), 'data-room').length > 0);
    const list = marks('espacos', dsl, tight), [gap] = having(list, 'data-opened');
    assert.ok(Math.abs(Math.hypot(gap.x2 - gap.x1, gap.y2 - gap.y1) - 48) < 1);
    assert.match(list.find((m) => m.title).text, /^3 lin · ponta$/);
    assert.equal(having(list, 'data-gap').length, 0, 'uma cota só');
  });
  test('o vão até a parede do container também tem cota', () => {
    const list = marks('espacos', 'connections:\n  - [b, a]\na: { parent: c }\nc: { padding: 0.5 * line }\n', tight);
    assert.ok(having(list, 'data-opened', 'a c').some((m) => Math.abs(Math.hypot(m.x2 - m.x1, m.y2 - m.y1) - 40) < 1), JSON.stringify(having(list, 'data-opened')));
  });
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
  assert.equal(having(marks('textos', dsl), 'data-room').length, 0);
  const wide = `regions:\n  fila: { shape: line, y: 0, anchor: members, k: rigid, order: x }\na: { region: fila, order: 1 }\nb: { region: fila, order: 2 }\n${dsl.replace('a: { viewLayers: [base] }\n', '').replace('sim', 'um texto mais largo que a folga')}`, scene = sceneOf(wide);
  assert.deepEqual(having(debugMarks('textos', scene), 'data-room').map((m) => m.text), ['abriu espaço']);
  // a caixa do texto é o colisor dele, onde ele está
  for (const s of [scene, sceneOf(dsl)]) {
    const [e] = s.layout.routedEdges.keys(), t = s.layout.routedEdges.get(e).text, list = having(debugMarks('caixas', s), 'data-kind', 'text');
    assert.equal(list.length, 1);
    assert.ok(Math.abs(list[0].x + list[0].width / 2 - t.x - t.width / 2) < 1e-6 && Math.abs(list[0].y + list[0].height / 2 - t.y - t.height / 2) < 1e-6, JSON.stringify([list[0], t]));
  }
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
