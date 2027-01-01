// P8 de ponta a ponta: YAML → IR sem pixels (vars, expressões, referências,
// tamanho automático, border, thickness).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { LINE, autoNodeSize } from '../../src/dsl/text-metrics.js';
import { NODE_MIN } from '../_util/config.js';

const ir = (src) => buildIR(parse(src));
const node = (g, id) => g.nodes.find((n) => n.id === id);
const msgs = (g) => g.warnings.map((w) => w.msg);

describe('medidas na DSL (P8)', () => {
  test('vars não vira nó; valores ficam em ir.vars', () => {
    const g = ir(`
vars:
  col: 9 * line
  folga: 4
a: {}
`);
    assert.deepEqual(g.errors, []);
    assert.deepEqual(g.nodes.map((n) => n.id), ['a']);
    assert.equal(g.vars.get('col'), 9 * LINE);
    assert.equal(g.vars.get('folga'), 4);
  });

  test('vars que não é mapa: erro', () => {
    const g = ir('vars: 3\na: {}\n');
    assert.ok(g.errors.some((e) => /"vars" deve ser um mapa/.test(e.msg)));
  });

  test('tamanho: automático pelo rótulo, expressão, referência a outro nó', () => {
    const long = 'Serviço de conciliação de pagamentos';
    const g = ir(`
vars:
  col: 12
connections:
  - [a, solto]
a: { label: A }
b: { label: ${long} }
c: { size: [col * line, 3 * line] }
d: { size: [c.width / 2, auto] }
e: { size: [b.width, a.height + line] }
`);
    assert.deepEqual(msgs(g), []);
    assert.deepEqual([node(g, 'a').width, node(g, 'a').height], [NODE_MIN.width, NODE_MIN.height]);
    assert.equal(node(g, 'b').width, autoNodeSize(long).width);
    assert.deepEqual([node(g, 'c').width, node(g, 'c').height], [12 * LINE, 3 * LINE]);
    assert.deepEqual([node(g, 'd').width, node(g, 'd').height], [6 * LINE, NODE_MIN.height]);
    assert.deepEqual([node(g, 'e').width, node(g, 'e').height], [autoNodeSize(long).width, NODE_MIN.height + LINE]);
    assert.equal(node(g, 'solto').width, NODE_MIN.width);
  });

  test('rótulo de várias linhas: o nó cresce na altura', () => {
    const g = ir('a: { label: "um\\ndois\\ntrês" }\n');
    assert.equal(node(g, 'a').height, 3 * LINE + 2 * LINE);
  });

  test('região com expressões: zona e alcance em números', () => {
    const g = ir(`
vars:
  raio: 12 * line
regions:
  anel: { shape: ring, r: [raio, raio + 3 * line], reach: 5 * line, anchor: hub }
  caixa: { shape: rect, w: hub.width + line, h: 2 * hub.height, anchor: hub, effect: repel, targets: all }
hub: { size: [6 * line, 3 * line] }
s: { region: [anel, { shape: point, x: hub.width, anchor: hub, k: rigid }] }
`);
    assert.deepEqual(msgs(g), []);
    const anel = g.regions.get('anel');
    assert.deepEqual([anel.zone.r0, anel.zone.r1, anel.reach], [12 * LINE, 15 * LINE, 5 * LINE]);
    const caixa = g.regions.get('caixa');
    assert.deepEqual([caixa.zone.w, caixa.zone.h], [7 * LINE, 6 * LINE]);
    assert.equal(g.regions.get('s#1').zone.x, 6 * LINE);
  });

  test('padding, border e thickness aceitam expressão; inválidos viram aviso', () => {
    const g = ir(`
vars:
  fina: 1
connections:
  - [a, b]
grupo: { padding: 2 * line, border: 2 * fina }
a: { parent: grupo, border: 3 }
b: { border: -1, padding: nada }
? [a, b]
: { thickness: fina * 4 }
`);
    assert.equal(node(g, 'grupo').padding, 2 * LINE);
    assert.equal(node(g, 'grupo').border, 2);
    assert.equal(node(g, 'a').border, 3);
    assert.equal(node(g, 'b').border, undefined);
    assert.equal(g.edges[0].thickness, 4);
    assert.ok(msgs(g).some((m) => /border em "b" deve ser um número ≥ 0/.test(m)));
    assert.ok(msgs(g).some((m) => /"b"\.padding: "nada" não existe/.test(m)));
  });

  test('thickness inválido: aviso e a aresta fica sem espessura própria', () => {
    const g = ir('connections:\n  - [a, b]\n? [a, b]\n: { thickness: 0 }\n');
    assert.equal(g.edges[0].thickness, undefined);
    assert.ok(msgs(g).some((m) => /thickness em .* deve ser um número > 0/.test(m)));
  });

  test('erros de medida não derrubam o diagrama: aviso e valor padrão', () => {
    const g = ir(`
a: { size: [b.width, 2.5 * line] }
b: { size: [a.width, 2.5 * line] }
c: { size: [2 +, 2.5 * line] }
`);
    assert.deepEqual(g.errors, []);
    assert.equal(node(g, 'a').width, NODE_MIN.width);
    assert.equal(node(g, 'c').width, NODE_MIN.width);
    assert.equal(node(g, 'c').height, 2.5 * LINE);
    assert.ok(msgs(g).some((m) => /ciclo de tamanhos/.test(m)));
    assert.ok(msgs(g).some((m) => /size em "c" \(largura\)/.test(m)));
  });
});

describe('detail — texto extra do nó (spec nos)', () => {
  test('texto ou número vira node.detail; não entra no tamanho do nó', () => {
    const g = ir(`
a: { label: A, detail: "porta 5432\\nréplica 2" }
b: { label: A }
c: { detail: 42 }
`);
    assert.equal(node(g, 'a').detail, 'porta 5432\nréplica 2');
    assert.equal(node(g, 'c').detail, '42');
    assert.equal(node(g, 'b').detail, undefined);
    assert.equal(node(g, 'a').width, node(g, 'b').width);
    assert.equal(node(g, 'a').height, node(g, 'b').height);
    assert.deepEqual(msgs(g), []);
  });
  test('lista ou mapa: aviso, sem detail', () => {
    const g = ir('a: { detail: [x, y] }\n');
    assert.equal(node(g, 'a').detail, undefined);
    assert.ok(msgs(g).some((m) => m.includes('detail em "a" deve ser um texto')), msgs(g).join('|'));
  });
});

describe('forma do nó (spec nos)', () => {
  test('shape e sides vão para a IR; valores ruins avisam e ficam de fora', () => {
    const g = ir(`
a: { shape: circle }
b: { shape: polygon, sides: 8 }
c: { shape: hexagono }
d: { shape: star, sides: 2 }
e: { sides: 5.5 }
`);
    assert.equal(node(g, 'a').shape, 'circle');
    assert.equal(node(g, 'b').sides, 8);
    assert.equal(node(g, 'c').shape ?? null, null);
    assert.equal(node(g, 'd').sides, undefined);
    const m = msgs(g).join('\n');
    assert.match(m, /shape em "c" deve ser rect \| circle \| diamond \| polygon \| star/);
    assert.match(m, /sides em "d" deve ser um inteiro de 3 a 24/);
    assert.match(m, /sides em "e" deve ser um inteiro de 3 a 24/);
  });
  test('container é sempre retângulo: shape avisa e sai', () => {
    const g = ir(`
box: { shape: circle }
x: { parent: box }
`);
    assert.equal(node(g, 'box').shape, null);
    assert.match(msgs(g).join('\n'), /shape em "box": container é sempre retângulo/);
  });
  test('tamanho automático cabe o texto dentro da forma: círculo quadrado, losango maior', () => {
    const label = 'Serviço de dados';
    const g = ir(`
r: { label: ${label} }
c: { label: ${label}, shape: circle }
d: { label: ${label}, shape: diamond }
`);
    const r = node(g, 'r'), c = node(g, 'c'), d = node(g, 'd');
    assert.equal(c.width, c.height, 'círculo é quadrado');
    assert.deepEqual({ width: c.width, height: c.height }, autoNodeSize(label, 'circle'));
    assert.ok(d.width > r.width && d.height > r.height, `${d.width}×${d.height} contra ${r.width}×${r.height}`);
  });
  test('tamanho declarado vale como está, com qualquer forma', () => {
    const g = ir('a: { shape: star, size: [10 * line, 4 * line] }\n');
    assert.deepEqual([node(g, 'a').width, node(g, 'a').height], [10 * LINE, 4 * LINE]);
  });
});
