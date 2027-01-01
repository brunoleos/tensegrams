// Medidas sem pixels (src/dsl/measures.js; spec medidas, P8): todo
// comprimento cita uma referência de tamanho (line, o tamanho de um nó, uma
// variável que cite um deles) e o número só entra como coeficiente. A
// espessura (border, thickness) é contada em bordas: número puro.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { resolveMeasures } from '../../src/dsl/measures.js';
import { LINE, autoNodeSize, containerTitleSize } from '../../src/dsl/text-metrics.js';
import { NODE_MIN } from '../_util/config.js';

function run({ vars = {}, nodes = {}, regions = {}, edges = {}, connections = [] }) {
  const parsed = {
    vars: new Map(Object.entries(vars).map(([k, value]) => [k, { value, line: 1 }])),
    nodes: new Map(Object.entries(nodes).map(([k, attrs]) => [k, { attrs, line: 2 }])),
    regions: new Map(Object.entries(regions).map(([k, attrs]) => [k, { attrs, line: 3 }])),
    connections: connections.map(([a, b]) => ({ a, b, line: 4 })),
    edges: new Map(Object.entries(edges).map(([k, attrs]) => [k, { attrs, line: 5 }])),
  };
  const ir = { warnings: [] };
  const out = resolveMeasures(parsed, ir);
  return { ...out, parsed, warnings: ir.warnings.map((w) => w.msg) };
}
const NO_REF = /comprimento sem referência de tamanho/;

describe('vars', () => {
  test('coeficiente e comprimento, em qualquer ordem', () => {
    const { vars, warnings } = run({ vars: { larga: 'col * line + folga', col: 9, folga: 'line / 4' } });
    assert.deepEqual(warnings, []);
    assert.equal(vars.get('col'), 9);
    assert.equal(vars.get('folga'), LINE / 4);
    assert.equal(vars.get('larga'), 9 * LINE + LINE / 4);
  });
  test('ciclo, nome reservado, nome inválido, tamanho de nó e conta que mistura dimensões: aviso', () => {
    const { vars, warnings } = run({
      vars: { a: 'b + line', b: 'a + line', line: 3, 'x-y': 2, t: 'n.width', m: 'line + 4' },
    });
    assert.ok(!vars.has('m'));
    assert.ok(warnings.some((w) => /ciclo entre variáveis/.test(w)));
    assert.ok(warnings.some((w) => /"line" é reservado/.test(w)));
    assert.ok(warnings.some((w) => /nome "x-y" inválido/.test(w)));
    assert.ok(warnings.some((w) => /vars não cita tamanho de nó/.test(w)));
    assert.ok(warnings.some((w) => /vars\.m: "\+" mistura comprimento com número solto/.test(w)));
  });
});

describe('tamanho do nó', () => {
  test('sem size: automático pelo texto; nó só citado em connections também', () => {
    const long = 'um rótulo bem mais comprido que o mínimo';
    const { sizes } = run({ nodes: { a: {}, b: { label: long } }, connections: [['a', 'c']] });
    assert.deepEqual(sizes.get('a'), NODE_MIN);
    assert.deepEqual(sizes.get('b'), autoNodeSize(long));
    assert.ok(sizes.get('b').width > NODE_MIN.width);
    assert.deepEqual(sizes.get('c'), NODE_MIN);
  });
  test('o mínimo é escrito em linhas (P8)', () => {
    assert.deepEqual(NODE_MIN, { width: 9 * LINE, height: 3 * LINE });
  });
  test('size em line, com variável coeficiente e auto por dimensão', () => {
    const { sizes, warnings } = run({
      vars: { col: 12 },
      nodes: { a: { size: ['12 * line', '3 * line'] }, b: { size: ['col * line', 'auto'] }, c: { size: 'auto' } },
    });
    assert.deepEqual(warnings, []);
    assert.deepEqual(sizes.get('a'), { width: 12 * LINE, height: 3 * LINE });
    assert.deepEqual(sizes.get('b'), { width: 12 * LINE, height: NODE_MIN.height });
    assert.deepEqual(sizes.get('c'), NODE_MIN);
  });
  test('número solto no tamanho é pixel: aviso, e a dimensão fica auto', () => {
    const { sizes, warnings } = run({
      vars: { col: 12 },
      nodes: { a: { size: [200, '3 * line'] }, b: { size: ['col', 'auto'] }, c: { size: ['2 * line + 4', 'auto'] } }, // p8: de propósito
    });
    assert.deepEqual(sizes.get('a'), { width: NODE_MIN.width, height: 3 * LINE });
    assert.equal(sizes.get('b').width, NODE_MIN.width);
    assert.equal(sizes.get('c').width, NODE_MIN.width);
    assert.equal(warnings.filter((w) => NO_REF.test(w)).length, 2);
    assert.ok(warnings.some((w) => /size em "c" \(largura\): "\+" mistura comprimento com número solto/.test(w)));
  });
  test('referência a outro nó, em qualquer ordem', () => {
    const { sizes, warnings } = run({
      nodes: { c: { size: ['b.width / 2', 'a.height'] }, b: { size: ['a.width + line', '4 * line'] }, a: { size: ['18 * line', '5 * line'] } },
    });
    assert.deepEqual(warnings, []);
    assert.deepEqual(sizes.get('b'), { width: 19 * LINE, height: 4 * LINE });
    assert.deepEqual(sizes.get('c'), { width: 9.5 * LINE, height: 5 * LINE });
  });
  test('área não é comprimento: aviso', () => {
    const { sizes, warnings } = run({ nodes: { a: { size: ['line * line', 'auto'] } } });
    assert.equal(sizes.get('a').width, NODE_MIN.width);
    assert.ok(warnings.some((w) => /não dá um comprimento \(dimensão 2\)/.test(w)));
  });
  test('ciclo de tamanhos: aviso, e a dimensão fica auto', () => {
    const { sizes, warnings } = run({ nodes: { a: { size: ['b.width', '3 * line'] }, b: { size: ['a.width', '3 * line'] } } });
    assert.ok(warnings.some((w) => /ciclo de tamanhos/.test(w)));
    assert.equal(sizes.get('a').width, NODE_MIN.width);
    assert.equal(sizes.get('b').width, NODE_MIN.width);
    assert.equal(sizes.get('a').height, 3 * LINE);
  });
  test('o tamanho de um nó não cita o do próprio container', () => {
    const { sizes, warnings } = run({ nodes: {
      avo: {}, grupo: { parent: 'avo' },
      f: { parent: 'grupo', size: ['grupo.width / 2', 'avo.height'] },
    } });
    assert.ok(warnings.some((w) => /"grupo" contém "f"/.test(w)));
    assert.deepEqual(sizes.get('f'), NODE_MIN);
  });
  test('container automático não se cita: o tamanho dele sai do conteúdo', () => {
    const { sizes, warnings } = run({ nodes: {
      g: {}, a: { parent: 'g' }, fora: { size: ['g.width', '3 * line'] },
      misto: { size: ['18 * line', 'auto'] }, m: { parent: 'misto' }, perto: { size: ['misto.width', 'misto.height'] },
    } });
    assert.equal(warnings.length, 2, JSON.stringify(warnings));
    assert.ok(warnings.every((w) => /container de tamanho automático/.test(w)));
    assert.deepEqual(sizes.get('fora'), { width: NODE_MIN.width, height: 3 * LINE });
    assert.deepEqual(sizes.get('perto'), { width: 18 * LINE, height: NODE_MIN.height });
    assert.deepEqual(sizes.get('g').fromContent, { width: true, height: true });
    assert.deepEqual(sizes.get('misto').fromContent, { width: false, height: true });
    assert.equal(sizes.get('g').width, containerTitleSize('g').width);
  });
  test('container com size declarado: citá-lo de fora vale', () => {
    const { sizes, warnings } = run({ nodes: {
      decl: { size: ['18 * line', '12 * line'] }, z: { parent: 'decl' }, fora: { size: ['decl.width', 'decl.height'] },
    } });
    assert.deepEqual(warnings, []);
    assert.deepEqual(sizes.get('fora'), { width: 18 * LINE, height: 12 * LINE });
  });
  test('zero, nó inexistente e formato errado: aviso', () => {
    const { sizes, warnings } = run({ nodes: { a: { size: [0, 'nada.height'] }, b: { size: 'line' } } });
    assert.deepEqual(sizes.get('a'), NODE_MIN);
    assert.ok(warnings.some((w) => /precisa ser maior que zero/.test(w)));
    assert.ok(warnings.some((w) => /"nada" não é um nó/.test(w)));
    assert.ok(warnings.some((w) => /deve ser \[largura, altura\] ou auto/.test(w)));
  });
});

describe('medidas de região e de nó viram número', () => {
  test('escalares, pares e região anônima no nó', () => {
    const { parsed, warnings } = run({
      vars: { raio: '12 * line' },
      nodes: {
        hub: { size: ['6 * line', '3 * line'], padding: '2 * line' },
        s: { region: [{ shape: 'point', x: 'hub.width + raio', y: 0, anchor: 'hub' }, 'anel'] },
      },
      regions: { anel: { shape: 'ring', r: ['raio', 'raio + 3 * line'], reach: '10 * line', anchor: 'hub' } },
    });
    assert.deepEqual(warnings, []);
    assert.deepEqual(parsed.regions.get('anel').attrs.r, [12 * LINE, 15 * LINE]);
    assert.equal(parsed.regions.get('anel').attrs.reach, 10 * LINE);
    assert.equal(parsed.nodes.get('hub').attrs.padding, 2 * LINE);
    assert.equal(parsed.nodes.get('s').attrs.region[0].x, 18 * LINE);
    assert.equal(parsed.nodes.get('s').attrs.region[0].y, 0, 'o literal 0 vale sozinho');
    assert.equal(parsed.nodes.get('s').attrs.region[1], 'anel');
  });
  test('número solto em medida de região, de vértice ou de padding: aviso, e o atributo sai', () => {
    const { parsed, warnings } = run({
      nodes: { hub: { padding: 28 } },
      regions: {
        p: { shape: 'point', x: -300, y: '2 * line', anchor: 'hub' }, // p8: de propósito
        t: { shape: 'polygon', points: [[0, 0], ['4 * line', 0], ['2 * line', 30]], anchor: 'hub' },
      },
    });
    const p = parsed.regions.get('p').attrs;
    assert.ok(!('x' in p));
    assert.equal(p.y, 2 * LINE);
    assert.ok(!('points' in parsed.regions.get('t').attrs));
    assert.ok(!('padding' in parsed.nodes.get('hub').attrs));
    assert.equal(warnings.filter((w) => NO_REF.test(w)).length, 3);
    assert.ok(warnings.some((w) => /região "p"\.x: comprimento sem referência/.test(w)));
  });
  test('espessura é contada em bordas: número puro vale, comprimento não', () => {
    const { parsed, warnings } = run({
      nodes: { a: { border: 2 }, b: { border: 'line / 8' } },
      edges: { e: { thickness: 3 } },
    });
    assert.equal(parsed.nodes.get('a').attrs.border, 2);
    assert.equal(parsed.edges.get('e').attrs.thickness, 3);
    assert.ok(!('border' in parsed.nodes.get('b').attrs));
    assert.ok(warnings.some((w) => /espessura é contada em bordas/.test(w)));
  });
  test('expressão inválida: aviso e o atributo sai (vale o padrão)', () => {
    const { parsed, warnings } = run({ regions: { z: { shape: 'circle', r: 'nada * 2', reach: 'auto' } } });
    assert.ok(!('r' in parsed.regions.get('z').attrs));
    assert.ok(!('reach' in parsed.regions.get('z').attrs));
    assert.ok(warnings.some((w) => /região "z"\.r: "nada" não existe/.test(w)));
    assert.ok(warnings.some((w) => /auto não vale aqui/.test(w)));
  });
  test('par com um item inválido: o atributo inteiro sai', () => {
    const { parsed, warnings } = run({ regions: { z: { shape: 'ring', r: ['nada', '10 * line'] } } });
    assert.ok(!('r' in parsed.regions.get('z').attrs));
    assert.equal(warnings.length, 1);
  });
  test('container citado numa região: vale o declarado; o automático avisa', () => {
    const go = (g) => run({ nodes: { g, f: { parent: 'g' } }, regions: { z: { shape: 'circle', r: 'g.width' } } });
    const ok = go({ size: ['20 * line', '12 * line'] });
    assert.deepEqual(ok.warnings, []);
    assert.equal(ok.parsed.regions.get('z').attrs.r, 20 * LINE);
    const auto = go({});
    assert.match(auto.warnings.join(), /container de tamanho automático/);
    assert.ok(!('r' in auto.parsed.regions.get('z').attrs));
  });
});
