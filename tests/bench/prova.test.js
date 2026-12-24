// A prova (spec prova): o que as máquinas barram, o que medem, e se as
// descrições da coleção dizem o mesmo que os originais.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { analyze } from '../../bench/prova/geometria.mjs';
import { differences, cost } from '../../bench/prova/descricao.mjs';

const box = (id, x, y, more = {}) => ({ id, parent: null, container: false, rect: { x, y, width: 100, height: 40 }, poly: null, header: null, overlap: [], ...more });
const line = (source, target, ...points) => ({ id: `${source}-${target}`, source, target, points });
const label = (e, text, x, y, width = 30, height = 12) => ({ edge: e.id, text, rect: { x, y, width, height } });
const look = (nodes, edges = [], labels = []) => analyze({ nodes, edges, labels });
// A mesma cena, encolhida como dentro de um container.
const shrink = (k, nodes, edges = [], labels = []) => {
  const rect = (r) => ({ x: r.x * k, y: r.y * k, width: r.width * k, height: r.height * k });
  return look(
    nodes.map((n) => ({ ...n, scale: k, rect: rect(n.rect), poly: n.poly && n.poly.map(([x, y]) => [x * k, y * k]) })),
    edges.map((e) => ({ ...e, scale: k, points: e.points.map(([x, y]) => [x * k, y * k]) })),
    labels.map((l) => ({ ...l, rect: rect(l.rect) })),
  );
};
const diamond = [[50, 0], [100, 20], [50, 40], [0, 20]];

describe('prova: o que as máquinas barram', () => {
  test('nó sobre nó; encostar e sobrepor de propósito não contam', () => {
    assert.deepEqual(look([box('a', 0, 0), box('b', 90, 10)]).barrado, ['nó sobre nó: a e b']);
    assert.deepEqual(look([box('a', 0, 0), box('b', 100, 0)]).barrado, []);
    assert.deepEqual(look([box('a', 0, 0, { overlap: ['x'] }), box('b', 90, 10, { overlap: ['x'] })]).barrado, []);
  });

  test('um nó dentro do seu container não está sobre ele; sobre o alheio, está', () => {
    const c = box('c', -50, -50, { container: true, rect: { x: -50, y: -50, width: 300, height: 200 } });
    assert.deepEqual(look([c, box('a', 0, 0, { parent: 'c' })]).barrado, []);
    assert.deepEqual(look([c, box('a', 0, 0)]).barrado, ['nó sobre nó: c e a']);
  });

  test('texto sob um nó, sob o título de um container e sob outro texto', () => {
    const e = line('a', 'b', [100, 20], [300, 20]), f = line('b', 'a', [300, 30], [100, 30]);
    const nodes = [box('a', 0, 0), box('b', 300, 0), box('n', 180, 100)];
    assert.deepEqual(look(nodes, [e], [label(e, 'sim', 190, 110)]).barrado, ['texto encoberto: «sim» (a – b) sob n']);
    assert.deepEqual(look(nodes, [e], [label(e, 'sim', 190, 0)]).barrado, []);
    const c = box('c', 150, 200, { container: true, header: { x: 150, y: 200, width: 100, height: 20 } });
    assert.deepEqual(look([...nodes, c], [e], [label(e, 'sim', 190, 205)]).barrado, ['texto encoberto: «sim» (a – b) no título de c']);
    assert.deepEqual(look(nodes, [e, f], [label(e, 'sim', 190, 0), label(f, 'não', 200, 4)]).barrado, ['texto encoberto: «sim» (a – b) e «não» se cobrem']);
  });

  test('a folga acima das letras não é texto; a letra que desce da linha é', () => {
    const e = line('a', 'b', [100, 300], [300, 300]);
    const above = [box('n', 150, 0)], below = [box('n', 150, 100)];
    assert.deepEqual(look(above, [e], [label(e, 'No', 180, 38)]).barrado, []);
    assert.equal(look(above, [e], [label(e, 'No', 180, 34)]).barrado.length, 1);
    assert.deepEqual(look(below, [e], [label(e, 'No', 180, 90)]).barrado, []);
    assert.equal(look(below, [e], [label(e, 'gay', 180, 90)]).barrado.length, 1);
  });

  test('aresta sobre nó alheio, mesmo entre dois pontos distantes; nas próprias pontas, não', () => {
    const e = line('a', 'b', [100, 20], [300, 20]);
    assert.deepEqual(look([box('a', 0, 0), box('b', 300, 0), box('n', 150, 0)], [e]).barrado, ['aresta sobre nó: a – b sobre n']);
    assert.deepEqual(look([box('a', 0, 0), box('b', 300, 0), box('n', 150, 21)], [e]).barrado, []);
  });

  test('seta meio escondida atrás do próprio nó; de frente para ele, não', () => {
    const nodes = [box('a', 0, 100), box('b', 0, 0)], arrow = (...points) => ({ ...line('a', 'b', ...points), heads: ['end'], thickness: 1.5 });
    assert.deepEqual(look(nodes, [arrow([-20, 120], [-20, 40], [50, 40])]).barrado, ['seta escondida: a – b sob b']);
    assert.deepEqual(look(nodes, [arrow([50, 100], [50, 40])]).barrado, []);
    assert.deepEqual(look(nodes, [{ ...arrow([-20, 120], [-20, 40], [50, 40]), heads: [] }]).barrado, []);
    const start = { ...line('b', 'a', [50, 40], [-20, 40], [-20, 120]), heads: ['start'], thickness: 1.5 };
    assert.deepEqual(look(nodes, [start]).barrado, ['seta escondida: b – a sob b']);
  });

  test('vale a forma desenhada: o canto vazio de um losango não cobre nada', () => {
    const n = box('n', 0, 0, { poly: diamond });
    const corner = line('a', 'b', [-20, 8], [20, 8], [20, -20]), through = line('a', 'b', [-20, 20], [120, 20]);
    assert.deepEqual(look([n], [corner]).barrado, []);
    assert.equal(look([n], [through]).barrado.length, 1);
    assert.deepEqual(look([n], [line('a', 'b', [-90, 0], [-60, 0])], [label({ id: 'a-b' }, 'No', 0, 0, 15, 10)]).barrado, []);
  });

  test('dentro de um container encolhido vale o mesmo que na raiz', () => {
    const e = line('a', 'b', [100, 20], [300, 20]);
    const bad = shrink(0.0005, [box('n', 150, 0), box('m', 190, 10)], [e], [label(e, 'sim', 190, 5)]).barrado;
    assert.deepEqual(bad, ['nó sobre nó: n e m', 'texto encoberto: «sim» (a – b) sob n', 'aresta sobre nó: a – b sobre n', 'aresta sobre nó: a – b sobre m']);
  });
});

describe('prova: o que as máquinas medem', () => {
  const dense = (from, to) => Array.from({ length: 101 }, (_, i) => [from[0] + ((to[0] - from[0]) * i) / 100, from[1] + ((to[1] - from[1]) * i) / 100]);

  test('cruzamento: quantos, e o menor ângulo', () => {
    const h = line('a', 'b', ...dense([0, 0], [200, 0]));
    const m = look([], [h, line('c', 'd', ...dense([50, -50], [50, 50])), line('e', 'f', ...dense([100, -50], [200, 50]))]).medidas;
    assert.equal(m.cruzamentos, 2);
    assert.equal(m.menorAngulo, 45);
    assert.equal(m.trechoComum, 0);
  });

  test('duas arestas pela mesma linha: o trecho é medido, e separar-se não é cruzar', () => {
    const h = line('a', 'b', ...dense([0, 0], [200, 0]));
    const joins = line('c', 'd', ...dense([100, 1e-5], [150, -1e-5]), ...dense([150, 0], [150, 60]));
    const m = look([], [h, joins]).medidas;
    assert.ok(Math.abs(m.trechoComum - 50) <= 5, `trecho ${m.trechoComum}`);
    assert.equal(m.cruzamentos, 0);
    assert.equal(m.menorAngulo, null);
  });

  test('arestas do mesmo nó que saem juntas contam como tronco', () => {
    const m = look([], [line('a', 'b', ...dense([0, 0], [100, 0])), line('a', 'c', ...dense([0, 0], [100, 0]))]).medidas;
    assert.equal(m.trechoComum, 0);
    assert.equal(m.tronco, 100);
  });

  test('aresta escondida atrás do próprio nó, e texto riscado por outra aresta', () => {
    const own = line('a', 'b', ...dense([50, 20], [250, 20])), other = line('c', 'd', [150, -20], [150, 60]);
    const m = look([box('a', 0, 0)], [own, other], [label(own, 'sim', 140, 14)]).medidas;
    assert.ok(Math.abs(m.atrasDoProprioNo - 50) <= 3, `atrás ${m.atrasDoProprioNo}`);
    assert.equal(m.textosRiscados, 1);
    assert.equal(look([], [own], [label(own, 'sim', 140, 14)]).medidas.textosRiscados, 0);
  });

  test('as medidas seguem a escala do container', () => {
    const edges = [line('a', 'b', ...dense([0, 0], [200, 0])), line('c', 'd', ...dense([100, 0], [200, 0])), line('e', 'f', ...dense([50, -50], [50, 50]))];
    assert.deepEqual(shrink(0.01, [], edges).medidas, look([], edges).medidas);
  });
});

describe('prova: custo da descrição', () => {
  const costOf = (dsl) => cost(parse(dsl));

  test('nós, ligações, textos e containers não custam', () => {
    assert.deepEqual(costOf('c: { label: "C" }\na: { parent: c, label: "A", shape: diamond }\n? [a, b]\n: { label: "sim" }\n'),
      { regioes: 0, entradas: 0, posicoes: 0, outras: 0, numeros: 0, relacoes: 0 });
  });

  test('fluxograma com ordem: uma região, dez entradas e dez posições', () => {
    const nodes = Array.from({ length: 10 }, (_, i) => `n${i}: { region: fluxo, order: ${i + 1} }`).join('\n');
    assert.deepEqual(costOf(`regions:\n  fluxo: { shape: line, x: 0, anchor: members, order: y }\n${nodes}\n`),
      { regioes: 1, entradas: 10, posicoes: 10, outras: 0, numeros: 0, relacoes: 21 });
  });

  test('distância escolhida a olho conta como número', () => {
    assert.equal(costOf('regions:\n  lado: { shape: line, x: 12 * line, anchor: a }\nb: { region: lado }\n').numeros, 1);
  });
});

describe('prova: a coleção', () => {
  const dir = new URL('../../bench/prova/', import.meta.url);
  const ids = readdirSync(new URL('originais/', dir)).map((f) => f.replace('.json', ''));
  const original = (id) => JSON.parse(readFileSync(new URL(`originais/${id}.json`, dir), 'utf8'));

  test('doze diagramas, quatro por família, de 8 a 30 nós, com o link do original', () => {
    const families = {};
    for (const id of ids) {
      const o = original(id);
      families[o.familia] = (families[o.familia] || 0) + 1;
      assert.ok(o.nos.length + o.containers.length >= 8 && o.nos.length + o.containers.length <= 30, `${id}: ${o.nos.length} nós`);
      assert.match(o.fonte, /^https:\/\//, id);
    }
    assert.deepEqual(Object.values(families), [4, 4, 4]);
  });

  for (const id of ids) {
    test(`${id}: a descrição compila sem avisos e diz o mesmo que o original`, () => {
      const ir = buildIR(parse(readFileSync(new URL(`diagramas/${id}.yaml`, dir), 'utf8')));
      assert.deepEqual(ir.warnings, []);
      assert.deepEqual(differences(ir, original(id)), []);
    });
  }

  test('falta, sobra ou texto trocado aparecem', () => {
    const o = original('E3'), ir = buildIR(parse(readFileSync(new URL('diagramas/E3.yaml', dir), 'utf8')));
    const [first, ...rest] = ir.edges;
    assert.equal(differences({ ...ir, edges: rest }, o).length, 1);
    assert.equal(differences({ ...ir, edges: [...ir.edges, first] }, o).length, 1);
    assert.equal(differences({ ...ir, nodes: ir.nodes.map((n, i) => (i ? n : { ...n, label: 'outro' })) }, o).length, 1);
  });
});
