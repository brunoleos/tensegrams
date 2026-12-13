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
  p: { shape: point, x: 1, y: 2, anchor: hub }
  o: { shape: point, anchor: hub }
  h: { shape: line, y: 50, anchor: hub }
  v: { shape: line, x: -5, anchor: hub }
  s: { shape: segment, from: [0, 0], to: [10, 0], anchor: hub }
  c: { shape: circle, r: 30, anchor: hub }
  a: { shape: ring, r: [10, 20], anchor: hub }
  r: { shape: rect, w: 100, h: 50, anchor: hub }
  f: { shape: frame, x: 10, w: 100, h: 50, band: 8, anchor: hub }
hub: {}
`);
    assert.equal(g.warnings.length, 0, msgs(g));
    const z = (n) => g.regions.get(n).zone;
    assert.deepEqual(z('p'), { type: 'point', x: 1, y: 2 });
    assert.deepEqual(z('h'), { type: 'line', ax: 0, ay: 50, bx: 1, by: 50 });
    assert.deepEqual(z('v'), { type: 'line', ax: -5, ay: 0, bx: -5, by: 1 });
    assert.deepEqual(z('s'), { type: 'segment', ax: 0, ay: 0, bx: 10, by: 0 });
    assert.deepEqual(z('o'), { type: 'point', x: 0, y: 0 }, 'deslocamento ausente vale 0');
    assert.deepEqual(z('c'), { type: 'circle', x: 0, y: 0, r: 30 });
    assert.deepEqual(z('a'), { type: 'ring', x: 0, y: 0, r0: 10, r1: 20 });
    // Retângulo e moldura: x, y são o deslocamento do CENTRO; a zona guarda o canto.
    assert.deepEqual(z('r'), { type: 'rect', x: -50, y: -25, w: 100, h: 50 });
    assert.deepEqual(z('f'), { type: 'frame', x: -40, y: -25, w: 100, h: 50, band: 8 });
    const p = g.regions.get('p');
    assert.equal(p.effect, 'attract'); assert.equal(p.k, 4); assert.equal(p.reach, 120);
    assert.deepEqual(p.anchor, { node: 'hub' }); assert.equal(p.targets, null); assert.equal(p.order, null); assert.equal(p.draw, false);
  });

  test('effect, k (número ou rigid), reach, anchor, targets, order, draw', () => {
    const g = ir(`
regions:
  r1: { shape: point, effect: repel, k: 2.5, reach: 0, anchor: hub, targets: all, draw: true }
  r2: { shape: line, y: 0, k: rigid, order: x, anchor: { layer: data }, targets: [data, infra] }
  r3: { shape: line, y: 150, anchor: { region: r2 } }
  r4: { shape: point, anchor: members }
  r5: { shape: point, anchor: { node: scene } }
hub: {}
scene: {}
`);
    assert.equal(g.warnings.length, 0, msgs(g));
    assert.deepEqual(g.regions.get('r3').anchor, { region: 'r2' });
    assert.deepEqual(g.regions.get('r4').anchor, { members: true });
    assert.deepEqual(g.regions.get('r5').anchor, { node: 'scene' }, '{ node } desambigua um nó chamado scene');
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
  faltando: { shape: circle, anchor: hub }
  efeito: { shape: point, effect: suck, anchor: hub }
  chave: { shape: point, kk: 3, anchor: hub }
hub: {}
`);
    assert.equal(g.regions.has('sem'), false);
    assert.equal(g.regions.has('faltando'), false);
    assert.equal(g.regions.has('efeito'), false);
    assert.equal(g.regions.has('chave'), true, 'chave desconhecida só avisa');
    const m = msgs(g);
    assert.match(m, /região "sem": shape "blob" inválido/);
    assert.match(m, /região "faltando": circle precisa de r/);
    assert.match(m, /região "efeito": effect "suck" inválido/);
    assert.match(m, /região "chave": chave desconhecida "kk"/);
  });
});

describe('region e order no nó', () => {
  test('nome, lista, e região anônima inline (entra em ir.regions como id#i)', () => {
    const g = ir(`
regions:
  topo: { shape: line, y: 0, anchor: members }
a: { region: topo }
b: { region: [topo, { shape: point, x: 5, y: 5, anchor: a }] }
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

});

describe('não há posição absoluta (P7)', () => {
  test('região sem anchor: avisa e flutua com os membros', () => {
    const g = ir(`regions:\n  r: { shape: line, y: 0, k: rigid }\na: { region: r }\n`);
    assert.match(msgs(g), /região "r": sem anchor: não há posição absoluta/);
    assert.deepEqual(g.regions.get('r').anchor, { members: true });
  });
  test('ponto rígido não fixa o nó no mundo: a IR não tem mais pinned', () => {
    const g = ir(`a: { region: { shape: point, x: 100, y: 50, k: rigid } }\n`);
    assert.equal('pinned' in g.nodes[0], false);
    assert.match(msgs(g), /sem anchor/);
  });
  test('atrair apoiado nos próprios membros, com deslocamento: avisa', () => {
    const g = ir(`regions:\n  r: { shape: line, y: 40, anchor: members, k: rigid }\n  ok: { shape: line, y: 0, anchor: members }\n`);
    assert.match(msgs(g), /região "r": anchor: members com deslocamento/);
    assert.doesNotMatch(msgs(g), /região "ok"/);
  });
  test('anchor: scene saiu (corte seco, P7): avisa com a migração e a região é ignorada', () => {
    const g = ir(`regions:\n  r: { shape: point, x: 300, anchor: scene, k: rigid }\n  n: { shape: point, x: 300, anchor: { node: scene }, k: rigid }\nscene: {}\n`);
    assert.equal(g.regions.has('r'), false);
    assert.match(msgs(g), /região "r": anchor: scene saiu: toda posição é relativa a outro elemento \(P7\)/);
    assert.ok(g.regions.has('n'), 'um nó chamado scene continua valendo como { node: scene }');
  });
  test('anchor inválido avisa', () => {
    const g = ir(`regions:\n  r: { shape: point, anchor: [1, 2] }\n`);
    assert.match(msgs(g), /anchor deve ser um id de nó, members, \{ layer: camada \} ou \{ region: nome \}/);
  });
  test('âncora em região que não existe: avisa e flutua com os membros', () => {
    const g = ir(`regions:\n  r: { shape: point, anchor: { region: nada } }\n`);
    assert.match(msgs(g), /anchor \{ region: nada \} não existe/);
    assert.deepEqual(g.regions.get('r').anchor, { members: true });
  });
  test('ciclo de âncoras entre regiões: avisa e corta o ciclo', () => {
    const g = ir(`regions:\n  a: { shape: point, anchor: { region: b } }\n  b: { shape: point, anchor: { region: c } }\n  c: { shape: point, anchor: { region: a } }\n`);
    assert.match(msgs(g), /ciclo de âncoras/);
    // Depois do corte, nenhuma cadeia de âncoras volta a si mesma.
    for (const r of g.regions.values()) {
      const seen = new Set(); let cur = r;
      while (cur.anchor.region) { assert.ok(!seen.has(cur.name), `ciclo em ${r.name}`); seen.add(cur.name); cur = g.regions.get(cur.anchor.region); }
    }
  });
});

describe('corte seco: pin, constraint, attractTo, repelFrom', () => {
  for (const [attr, val, hint] of [
    ['pin', '[0, 0]', /não há posição absoluta/],
    ['constraint', '{ type: axis-y, value: 3 }', /região rígida/],
    ['attractTo', '{ data: 1 }', /anchor: \{ layer: camada \}/],
    ['repelFrom', '{ data: 1 }', /effect: repel/],
  ]) {
    test(`${attr} é ignorado com aviso de migração`, () => {
      const g = ir(`a: { ${attr}: ${val} }\n`);
      assert.match(msgs(g), new RegExp(`"a": ${attr} saiu`));
      assert.match(msgs(g), hint);
    });
  }
});

describe('âncora inexistente e container como membro', () => {
  test('âncora que não é nó: aviso, e a região flutua com os membros', () => {
    const g = ir(`regions:\n  r: { shape: point, anchor: fantasma }\na: { region: r }\n`);
    assert.match(msgs(g), /região "r": anchor "fantasma" não é um nó/);
    assert.deepEqual(g.regions.get('r').anchor, { members: true });
  });
  test('container com região rígida e order: vale, sem aviso (é um corpo no diagrama de cima)', () => {
    const g = ir(`regions:\n  r: { shape: line, y: 0, k: rigid, order: x, anchor: members }\nbox: { region: r, order: 1 }\nkid: { parent: box }\n`);
    assert.equal(msgs(g), '');
    assert.equal(g.nodes.find((n) => n.id === 'box').order, 1);
  });
});

describe('polígono (R4)', () => {
  test('points vira a zona; deslocamentos a partir da âncora, medidas valem', () => {
    const g = ir(`
vars:
  lado: 10
regions:
  t: { shape: polygon, points: [[0, 0], [lado * 2, 0], [lado, lado]], anchor: hub }
hub: {}
`);
    assert.deepEqual(g.regions.get('t').zone, { type: 'polygon', points: [[0, 0], [20, 0], [10, 10]] });
    assert.equal(msgs(g), '');
  });
  test('menos de 3 vértices, ou vértice que não é par de números: aviso, região ignorada', () => {
    for (const pts of ['[[0, 0], [1, 1]]', '[[0, 0], [1], [2, 2]]', '[[0, 0], [a, 1], [2, 2]]', '3']) {
      const g = ir(`
regions:
  t: { shape: polygon, points: ${pts}, anchor: hub }
hub: {}
`);
      assert.equal(g.regions.has('t'), false, pts);
      assert.match(msgs(g), /polygon precisa de points|points/, pts);
    }
  });
  test('âncora em polígono se apoia na média dos vértices', () => {
    const g = ir(`
regions:
  t: { shape: polygon, points: [[0, 0], [30, 0], [30, 30], [0, 30]], anchor: hub }
  p: { shape: point, anchor: { region: t } }
hub: {}
`);
    assert.ok(g.regions.has('p'));
    assert.equal(msgs(g), '');
  });
});
