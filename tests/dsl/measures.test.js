// Medidas sem pixels: vars, expressões, referências e tamanho automático
// (src/dsl/measures.js; ESPECIFICACAO 3.4, P8).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { resolveMeasures } from '../../src/dsl/measures.js';
import { LINE, NODE_MIN, autoNodeSize, autoContainerSize } from '../../src/dsl/text-metrics.js';

function run({ vars = {}, nodes = {}, regions = {}, connections = [] }) {
  const parsed = {
    vars: new Map(Object.entries(vars).map(([k, value]) => [k, { value, line: 1 }])),
    nodes: new Map(Object.entries(nodes).map(([k, attrs]) => [k, { attrs, line: 2 }])),
    regions: new Map(Object.entries(regions).map(([k, attrs]) => [k, { attrs, line: 3 }])),
    connections: connections.map(([a, b]) => ({ a, b, line: 4 })),
    edges: new Map(),
  };
  const ir = { warnings: [] };
  const out = resolveMeasures(parsed, ir);
  return { ...out, parsed, warnings: ir.warnings.map((w) => w.msg) };
}

describe('vars', () => {
  test('número, expressão, line e variável que cita variável (em qualquer ordem)', () => {
    const { vars, warnings } = run({ vars: { larga: '2 * col + folga', col: '9 * line', folga: 4 } });
    assert.deepEqual(warnings, []);
    assert.equal(vars.get('col'), 9 * LINE);
    assert.equal(vars.get('larga'), 18 * LINE + 4);
  });
  test('ciclo, nome reservado, nome inválido e referência a nó viram aviso', () => {
    const { vars, warnings } = run({
      vars: { a: 'b + 1', b: 'a + 1', line: 3, 'x-y': 2, t: 'n.width' },
      nodes: { n: {} },
    });
    assert.equal(vars.size, 0);
    assert.ok(warnings.some((w) => /ciclo entre variáveis/.test(w)));
    assert.ok(warnings.some((w) => /"line" é reservado/.test(w)));
    assert.ok(warnings.some((w) => /nome "x-y" inválido/.test(w)));
    assert.ok(warnings.some((w) => /vars não cita tamanho de nó/.test(w)));
  });
});

describe('tamanho do nó', () => {
  test('sem size: automático pelo texto; nó só citado em connections também', () => {
    const long = 'Serviço de conciliação de pagamentos';
    const { sizes } = run({ nodes: { a: {}, b: { label: long } }, connections: [['a', 'c']] });
    assert.deepEqual(sizes.get('a'), NODE_MIN);
    assert.deepEqual(sizes.get('b'), autoNodeSize(long));
    assert.ok(sizes.get('b').width > NODE_MIN.width);
    assert.deepEqual(sizes.get('c'), NODE_MIN);
  });
  test('size com números, expressões e auto por dimensão', () => {
    const { sizes, warnings } = run({
      vars: { col: 100 },
      nodes: { a: { size: [200, '3 * line'] }, b: { size: ['2 * col', 'auto'] }, c: { size: 'auto' } },
    });
    assert.deepEqual(warnings, []);
    assert.deepEqual(sizes.get('a'), { width: 200, height: 3 * LINE });
    assert.deepEqual(sizes.get('b'), { width: 200, height: NODE_MIN.height });
    assert.deepEqual(sizes.get('c'), NODE_MIN);
  });
  test('referência ao tamanho de outro nó, em cadeia e fora de ordem', () => {
    const { sizes, warnings } = run({
      nodes: { c: { size: ['b.width / 2', 'a.height'] }, b: { size: ['a.width + 20', 60] }, a: { size: [300, 80] } },
    });
    assert.deepEqual(warnings, []);
    assert.deepEqual(sizes.get('b'), { width: 320, height: 60 });
    assert.deepEqual(sizes.get('c'), { width: 160, height: 80 });
  });
  test('ciclo de tamanhos: aviso e a dimensão fica auto', () => {
    const { sizes, warnings } = run({ nodes: { a: { size: ['b.width', 50] }, b: { size: ['a.width', 50] } } });
    assert.ok(warnings.some((w) => /ciclo de tamanhos/.test(w)), warnings.join('|'));
    assert.equal(sizes.get('a').width, NODE_MIN.width);
    assert.equal(sizes.get('b').width, NODE_MIN.width);
    assert.equal(sizes.get('a').height, 50);
  });
  test('citar o próprio container (em qualquer profundidade): aviso, fica auto', () => {
    const { sizes, warnings } = run({ nodes: {
      avo: {}, grupo: { parent: 'avo' },
      f: { parent: 'grupo', size: ['grupo.width / 2', 'avo.height'] },
    } });
    assert.equal(warnings.filter((w) => /o tamanho de um nó não cita o do próprio container/.test(w)).length, 2);
    assert.deepEqual(sizes.get('f'), NODE_MIN);
  });
  test('container: tamanho automático pelo número de filhos; citar outro container vale', () => {
    const { sizes, warnings } = run({ nodes: {
      g1: {}, a: { parent: 'g1' },
      g4: {}, b: { parent: 'g4' }, c: { parent: 'g4' }, d: { parent: 'g4' }, e: { parent: 'g4' },
      fora: { size: ['g4.width', 'g1.height'] },
      decl: { size: [300, 200] }, z: { parent: 'decl' },
    } });
    assert.deepEqual(warnings, []);
    assert.deepEqual(sizes.get('g1'), autoContainerSize(1, 'g1'));
    assert.deepEqual(sizes.get('g4'), autoContainerSize(4, 'g4'));
    assert.ok(sizes.get('g4').width > sizes.get('g1').width);
    assert.deepEqual(sizes.get('fora'), { width: sizes.get('g4').width, height: sizes.get('g1').height });
    assert.deepEqual(sizes.get('decl'), { width: 300, height: 200 });
  });
  test('valor não positivo, nó inexistente e formato errado: aviso', () => {
    const { sizes, warnings } = run({ nodes: { a: { size: [0, 'nada.height'] }, b: { size: 120 } } });
    assert.deepEqual(sizes.get('a'), NODE_MIN);
    assert.ok(warnings.some((w) => /precisa ser maior que zero/.test(w)));
    assert.ok(warnings.some((w) => /"nada" não é um nó/.test(w)));
    assert.ok(warnings.some((w) => /deve ser \[largura, altura\] ou auto/.test(w)));
  });
});

describe('medidas de região e de nó viram número', () => {
  test('escalares, pares e região anônima no nó', () => {
    const { parsed, warnings } = run({
      vars: { raio: 200 },
      nodes: {
        hub: { size: [100, 50], padding: '2 * line' },
        s: { region: [{ shape: 'point', x: 'hub.width + raio', y: 0, anchor: 'hub' }, 'anel'] },
      },
      regions: { anel: { shape: 'ring', r: ['raio', 'raio + 3 * line'], reach: '10 * line', anchor: 'hub' } },
    });
    assert.deepEqual(warnings, []);
    assert.deepEqual(parsed.regions.get('anel').attrs.r, [200, 200 + 3 * LINE]);
    assert.equal(parsed.regions.get('anel').attrs.reach, 10 * LINE);
    assert.equal(parsed.nodes.get('hub').attrs.padding, 2 * LINE);
    assert.equal(parsed.nodes.get('s').attrs.region[0].x, 300);
    assert.equal(parsed.nodes.get('s').attrs.region[1], 'anel');
  });
  test('expressão inválida: aviso e o atributo sai (vale o padrão)', () => {
    const { parsed, warnings } = run({ regions: { z: { shape: 'circle', r: 'nada * 2', reach: 'auto' } } });
    assert.ok(!('r' in parsed.regions.get('z').attrs));
    assert.ok(!('reach' in parsed.regions.get('z').attrs));
    assert.ok(warnings.some((w) => /região "z"\.r: "nada" não existe/.test(w)));
    assert.ok(warnings.some((w) => /auto não vale aqui/.test(w)));
  });
  test('par com uma expressão inválida: o atributo inteiro sai', () => {
    const { parsed, warnings } = run({ regions: { z: { shape: 'ring', r: ['nada', 10] } } });
    assert.ok(!('r' in parsed.regions.get('z').attrs));
    assert.equal(warnings.length, 1);
  });
  test('container citado numa região: vale o tamanho dele no diagrama de cima', () => {
    const { parsed, sizes, warnings } = run({
      nodes: { g: {}, f: { parent: 'g' } },
      regions: { z: { shape: 'circle', r: 'g.width' } },
    });
    assert.deepEqual(warnings, []);
    assert.equal(parsed.regions.get('z').attrs.r, sizes.get('g').width);
  });
});
