// Regiões na DSL (src/dsl/regions-ir.js; ESPECIFICACAO 6).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { LINE } from '../../src/dsl/text-metrics.js';

const ir = (src) => buildIR(parse(src));
const msgs = (g) => g.warnings.map((w) => w.msg).join('\n');

describe('bloco regions', () => {
  test('cada forma vira uma zona normalizada; padrões de effect, k e reach', () => {
    const g = ir(`
regions:
  p: { shape: point, x: line, y: 2 * line, anchor: hub }
  o: { shape: point, anchor: hub }
  h: { shape: line, y: 3 * line, anchor: hub }
  v: { shape: line, x: -line, anchor: hub }
  s: { shape: segment, from: [0, 0], to: [line, 0], anchor: hub }
  c: { shape: circle, r: 2 * line, anchor: hub }
  a: { shape: ring, r: [line, 2 * line], anchor: hub }
  r: { shape: rect, w: 6 * line, h: 3 * line, anchor: hub }
  f: { shape: frame, x: line, w: 6 * line, h: 3 * line, band: line / 2, anchor: hub }
hub: {}
`);
    assert.equal(g.warnings.length, 0, msgs(g));
    const z = (n) => g.regions.get(n).zone;
    const L = LINE;
    assert.deepEqual(z('p'), { type: 'point', x: L, y: 2 * L });
    assert.deepEqual(z('h'), { type: 'line', ax: 0, ay: 3 * L, bx: 1, by: 3 * L }); // (bx, by): direção
    assert.deepEqual(z('v'), { type: 'line', ax: -L, ay: 0, bx: -L, by: 1 });
    assert.deepEqual(z('s'), { type: 'segment', ax: 0, ay: 0, bx: L, by: 0 });
    assert.deepEqual(z('o'), { type: 'point', x: 0, y: 0 }, 'deslocamento ausente vale 0');
    assert.deepEqual(z('c'), { type: 'circle', x: 0, y: 0, r: 2 * L });
    assert.deepEqual(z('a'), { type: 'ring', x: 0, y: 0, r0: L, r1: 2 * L });
    // Retângulo e moldura: x, y são o deslocamento do CENTRO; a zona guarda o canto.
    assert.deepEqual(z('r'), { type: 'rect', x: -3 * L, y: -1.5 * L, w: 6 * L, h: 3 * L });
    assert.deepEqual(z('f'), { type: 'frame', x: -2 * L, y: -1.5 * L, w: 6 * L, h: 3 * L, band: L / 2 });
    const p = g.regions.get('p');
    assert.equal(p.effect, 'attract'); assert.equal(p.k, 4); assert.equal(p.reach, 7.5 * L);
    assert.deepEqual(p.anchor, { node: 'hub' }); assert.equal(p.targets, null); assert.equal(p.order, null); assert.equal(p.draw, false);
  });

  test('effect, k (número ou rigid), reach, anchor, targets, order, draw', () => {
    const g = ir(`
regions:
  r1: { shape: point, effect: repel, k: 2.5, reach: 0, anchor: hub, targets: all, draw: true }
  r2: { shape: line, y: 0, k: rigid, order: x, anchor: { layer: data }, targets: [data, infra] }
  r3: { shape: line, y: 9 * line, anchor: { region: r2 } }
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
b: { region: [topo, { shape: point, x: line / 2, y: line / 2, anchor: a }] }
`);
    const n = (id) => g.nodes.find((x) => x.id === id);
    assert.deepEqual(n('a').regions, ['topo']);
    assert.deepEqual(n('b').regions, ['topo', 'b#1']);
    assert.deepEqual(g.regions.get('b#1').zone, { type: 'point', x: LINE / 2, y: LINE / 2 });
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
    const g = ir(`a: { region: { shape: point, x: 6 * line, y: 3 * line, k: rigid } }\n`);
    assert.equal('pinned' in g.nodes[0], false);
    assert.match(msgs(g), /sem anchor/);
  });
  test('atrair apoiado nos próprios membros, com deslocamento: avisa', () => {
    const g = ir(`regions:\n  r: { shape: line, y: 2.5 * line, anchor: members, k: rigid }\n  ok: { shape: line, y: 0, anchor: members }\n`);
    assert.match(msgs(g), /região "r": anchor: members com deslocamento/);
    assert.doesNotMatch(msgs(g), /região "ok"/);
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
  lado: 2 * line
regions:
  t: { shape: polygon, points: [[0, 0], [lado * 2, 0], [lado, lado]], anchor: hub }
hub: {}
`);
    const L = 2 * LINE;
    assert.deepEqual(g.regions.get('t').zone, { type: 'polygon', points: [[0, 0], [2 * L, 0], [L, L]] });
    assert.equal(msgs(g), '');
  });
  test('menos de 3 vértices, ou vértice que não é par de números: aviso, região ignorada', () => {
    for (const pts of ['[[0, 0], [line, line]]', '[[0, 0], [line], [2 * line, 2 * line]]', '[[0, 0], [a, line], [2 * line, 2 * line]]', '3 * line']) {
      const g = ir(`
regions:
  t: { shape: polygon, points: ${pts}, anchor: hub }   # p8: de propósito (vértices inválidos)
hub: {}
`);
      assert.equal(g.regions.has('t'), false, pts);
      assert.match(msgs(g), /polygon precisa de points|points/, pts);
    }
  });
  test('âncora em polígono se apoia na média dos vértices', () => {
    const g = ir(`
regions:
  t: { shape: polygon, points: [[0, 0], [2 * line, 0], [2 * line, 2 * line], [0, 2 * line]], anchor: hub }
  p: { shape: point, anchor: { region: t } }
hub: {}
`);
    assert.ok(g.regions.has('p'));
    assert.equal(msgs(g), '');
  });
});

// Pertinência (decisão do autor, 2026-12-15): a região é de um container,
// declarado com `parent:`; membros, âncora e targets são desse container.
describe('região pertence a um container', () => {
  test('parent: declarado; membro do mesmo container entra, sem aviso', () => {
    const g = ir(`
regions:
  fila: { shape: line, y: 0, anchor: members, k: rigid, order: x, parent: box }
box: {}
a: { parent: box, region: fila, order: 1 }
b: { parent: box, region: fila, order: 2 }
`);
    assert.equal(msgs(g), '');
    assert.equal(g.regions.get('fila').parent, 'box');
    assert.deepEqual(g.nodes.find((n) => n.id === 'a').regions, ['fila']);
  });

  test('sem parent a região é da raiz: membro de dentro de um container fica fora, com aviso', () => {
    const g = ir(`
regions:
  passos: { shape: line, y: 0, anchor: members, k: rigid, order: x }
raia1: {}
raia2: {}
a: { parent: raia1, region: passos, order: 1 }
b: { parent: raia2, region: passos, order: 2 }
solto: { region: passos, order: 3 }
`);
    assert.match(msgs(g), /"a" está no container "raia1" e a região "passos" é da raiz: o nó fica fora dela/);
    assert.match(msgs(g), /"b" está no container "raia2" e a região "passos" é da raiz/);
    assert.deepEqual(g.nodes.find((n) => n.id === 'a').regions, []);
    assert.deepEqual(g.nodes.find((n) => n.id === 'solto').regions, ['passos']);
  });

  test('membro de outro container que o declarado: aviso, fica fora', () => {
    const g = ir(`
regions:
  r: { shape: point, anchor: members, parent: box }
box: {}
x: { parent: box }
fora: { region: r }
`);
    assert.match(msgs(g), /"fora" está na raiz e a região "r" é do container "box"/);
    assert.deepEqual(g.nodes.find((n) => n.id === 'fora').regions, []);
  });

  test('parent que não é nó, ou nó sem filhos: aviso, e a região é ignorada', () => {
    const g = ir(`
regions:
  r1: { shape: point, anchor: members, parent: nada }
  r2: { shape: point, anchor: members, parent: folha }
folha: { region: [r1, r2] }
`);
    assert.match(msgs(g), /região "r1": parent "nada" não é um nó; a região é ignorada/);
    assert.match(msgs(g), /região "r2": parent "folha" não é um container \(não tem filhos\); a região é ignorada/);
    assert.equal(g.regions.has('r1') || g.regions.has('r2'), false);
    assert.deepEqual(g.nodes.find((n) => n.id === 'folha').regions, []);
    assert.doesNotMatch(msgs(g), /region desconhecida/);
  });

  test('âncora (nó ou região) fora do container da região: aviso, e flutua com os membros', () => {
    const g = ir(`
regions:
  base: { shape: line, y: 0, anchor: members, k: rigid }
  r1: { shape: point, x: 2 * line, anchor: fora, k: rigid, parent: box }
  r2: { shape: line, y: 2 * line, anchor: { region: base }, k: rigid, parent: box }
box: {}
a: { parent: box, region: [r1, r2] }
fora: { region: base }
`);
    assert.match(msgs(g), /região "r1": anchor "fora" não está no container "box", onde a região vive; a região flutua com os membros/);
    assert.match(msgs(g), /região "r2": a região-âncora "base" não está no container "box", onde a região vive/);
    assert.deepEqual(g.regions.get('r1').anchor, { members: true });
    assert.deepEqual(g.regions.get('r2').anchor, { members: true });
  });

  test('âncora no próprio container ou num irmão: vale, sem aviso', () => {
    const g = ir(`
regions:
  r1: { shape: point, x: 2 * line, anchor: box, k: rigid, parent: box }
  r2: { shape: point, x: 2 * line, anchor: b, k: rigid, parent: box }
box: {}
a: { parent: box, region: [r1, r2] }
b: { parent: box }
`);
    assert.equal(msgs(g), '');
  });

  test('região escrita no nó é do container do nó; parent nela avisa e não vale', () => {
    const g = ir(`
box: {}
b: { parent: box }
a: { parent: box, region: { shape: point, x: 2 * line, anchor: b, k: rigid } }
c: { parent: box, region: { shape: point, anchor: b, parent: outro } }
`);
    assert.equal(g.regions.get('a#0').parent, 'box');
    assert.deepEqual(g.nodes.find((n) => n.id === 'a').regions, ['a#0']);
    assert.match(msgs(g), /região "c#0": parent não vale na região escrita no nó \(ela é do container do nó\)/);
    assert.deepEqual(g.nodes.find((n) => n.id === 'c').regions, ['c#0']);
  });
});
