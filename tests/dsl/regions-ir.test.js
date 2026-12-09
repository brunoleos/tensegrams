// Regiões na DSL (src/dsl/regions-ir.js; ESPECIFICACAO 6).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';

const ir = (src) => buildIR(parse(src));
const msgs = (g) => g.warnings.map((w) => w.msg).join('\n');

describe('bloco regions', () => {
  test('cada forma vira uma zona normalizada; padrões de effect, k e reach', () => {
    const g = ir(`
regions:
  p: { shape: point, x: 1, y: 2 }
  h: { shape: line, y: 50 }
  v: { shape: line, x: -5 }
  s: { shape: segment, from: [0, 0], to: [10, 0] }
  c: { shape: circle, x: 0, y: 0, r: 30 }
  a: { shape: ring, x: 0, y: 0, r: [10, 20] }
  r: { shape: rect, x: 0, y: 0, w: 100, h: 50 }
  f: { shape: frame, x: 0, y: 0, w: 100, h: 50, band: 8 }
`);
    assert.equal(g.warnings.length, 0, msgs(g));
    const z = (n) => g.regions.get(n).zone;
    assert.deepEqual(z('p'), { type: 'point', x: 1, y: 2 });
    assert.deepEqual(z('h'), { type: 'line', ax: 0, ay: 50, bx: 1, by: 50 });
    assert.deepEqual(z('v'), { type: 'line', ax: -5, ay: 0, bx: -5, by: 1 });
    assert.deepEqual(z('s'), { type: 'segment', ax: 0, ay: 0, bx: 10, by: 0 });
    assert.deepEqual(z('a'), { type: 'ring', x: 0, y: 0, r0: 10, r1: 20 });
    assert.deepEqual(z('f'), { type: 'frame', x: 0, y: 0, w: 100, h: 50, band: 8 });
    const p = g.regions.get('p');
    assert.equal(p.effect, 'attract'); assert.equal(p.k, 4); assert.equal(p.reach, 120);
    assert.equal(p.anchor, null); assert.equal(p.targets, null); assert.equal(p.order, null); assert.equal(p.draw, false);
  });

  test('effect, k (número ou rigid), reach, anchor, targets, order, draw', () => {
    const g = ir(`
regions:
  r1: { shape: point, x: 0, y: 0, effect: repel, k: 2.5, reach: 0, anchor: hub, targets: all, draw: true }
  r2: { shape: line, y: 0, k: rigid, order: x, anchor: { layer: data }, targets: [data, infra] }
hub: {}
`);
    const r1 = g.regions.get('r1'), r2 = g.regions.get('r2');
    assert.equal(r1.effect, 'repel'); assert.equal(r1.k, 2.5); assert.equal(r1.reach, 0);
    assert.deepEqual(r1.anchor, { node: 'hub' }); assert.equal(r1.targets, 'all'); assert.equal(r1.draw, true);
    assert.equal(r2.k, 'rigid'); assert.equal(r2.order, 'x');
    assert.deepEqual(r2.anchor, { layer: 'data' }); assert.deepEqual(r2.targets, { layers: ['data', 'infra'] });
  });

  test('erros viram aviso e a região é ignorada', () => {
    const g = ir(`
regions:
  sem: { shape: blob }
  faltando: { shape: circle, x: 0 }
  efeito: { shape: point, x: 0, y: 0, effect: suck }
  chave: { shape: point, x: 0, y: 0, kk: 3 }
`);
    assert.equal(g.regions.has('sem'), false);
    assert.equal(g.regions.has('faltando'), false);
    assert.equal(g.regions.has('efeito'), false);
    assert.equal(g.regions.has('chave'), true, 'chave desconhecida só avisa');
    const m = msgs(g);
    assert.match(m, /região "sem": shape "blob" inválido/);
    assert.match(m, /região "faltando": circle precisa de x, y e r/);
    assert.match(m, /região "efeito": effect "suck" inválido/);
    assert.match(m, /região "chave": chave desconhecida "kk"/);
  });
});

describe('region e order no nó', () => {
  test('nome, lista, e região anônima inline (entra em ir.regions como id#i)', () => {
    const g = ir(`
regions:
  topo: { shape: line, y: 0 }
a: { region: topo }
b: { region: [topo, { shape: point, x: 5, y: 5 }] }
`);
    const n = (id) => g.nodes.find((x) => x.id === id);
    assert.deepEqual(n('a').regions, ['topo']);
    assert.deepEqual(n('b').regions, ['topo', 'b#1']);
    assert.deepEqual(g.regions.get('b#1').zone, { type: 'point', x: 5, y: 5 });
  });

  test('order numérico; região desconhecida e order inválido avisam', () => {
    const g = ir(`a: { region: nada, order: 2 }\nb: { order: alto }\n`);
    assert.equal(g.nodes.find((x) => x.id === 'a').order, 2);
    assert.deepEqual(g.nodes.find((x) => x.id === 'a').regions, []);
    assert.match(msgs(g), /region desconhecida em "a": nada/);
    assert.match(msgs(g), /order em "b" deve ser um número/);
  });

  test('ponto rígido sem âncora vira pinned; com âncora, não', () => {
    const g = ir(`
regions:
  livre: { shape: point, x: 0, y: 0, k: rigid, anchor: hub }
hub: {}
a: { region: { shape: point, x: 100, y: 50, k: rigid } }
b: { region: livre }
c: { region: { shape: point, x: 0, y: 0 } }
`);
    const n = (id) => g.nodes.find((x) => x.id === id);
    assert.deepEqual(n('a').pinned, { x: 30, y: 26 });
    assert.equal(n('b').pinned, false);
    assert.equal(n('c').pinned, false, 'ponto com força (não rígido) não fixa');
  });
});

describe('corte seco: pin, constraint, attractTo, repelFrom', () => {
  for (const [attr, val, hint] of [
    ['pin', '[0, 0]', /region: \{ shape: point/],
    ['constraint', '{ type: axis-y, value: 3 }', /região rígida/],
    ['attractTo', '{ data: 1 }', /anchor: \{ layer: camada \}/],
    ['repelFrom', '{ data: 1 }', /effect: repel/],
  ]) {
    test(`${attr} é ignorado com aviso de migração`, () => {
      const g = ir(`a: { ${attr}: ${val} }\n`);
      const a = g.nodes.find((x) => x.id === 'a');
      assert.equal(a.pinned, false);
      assert.match(msgs(g), new RegExp(`"a": ${attr} saiu`));
      assert.match(msgs(g), hint);
    });
  }
});

describe('avisos de uso que ainda não vale', () => {
  test('âncora que não é nó: aviso, e a região fica sem âncora', () => {
    const g = ir(`regions:\n  r: { shape: point, x: 0, y: 0, anchor: fantasma }\na: { region: r }\n`);
    assert.match(msgs(g), /região "r": anchor "fantasma" não é um nó/);
    assert.equal(g.regions.get('r').anchor, null);
  });
  test('container com região rígida ou order: aviso', () => {
    const g = ir(`regions:\n  r: { shape: line, y: 0, k: rigid, order: x }\nbox: { region: r, order: 1 }\nkid: { parent: box }\n`);
    assert.match(msgs(g), /"box" é container: região rígida "r" ainda não vale/);
    assert.match(msgs(g), /"box" é container: order ainda não vale/);
  });
});
