// As medidas de legibilidade da prova (spec posicionamento), em cenas de resultado
// conhecido.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { MEDIDAS, comparar, medidas } from '../../bench/prova/medidas.mjs';
import { gerados } from '../../bench/prova/gerados.mjs';
import { LINE } from '../../src/dsl/line.js';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';

const node = (id, x, y, more = {}) => ({ id, parent: null, container: false, scale: 1, rect: { x, y, width: 100, height: 40 }, ...more });
const edge = (id, ...points) => ({ id, source: `${id}1`, target: `${id}2`, scale: 1, points: points.map(([x, y]) => ({ x, y })) });
const look = (nodes, edges = []) => medidas({ nodes, edges });
const some = [node('n', 1000, 1000)];

describe('na linha', () => {
  test('comprimento em linhas de texto, na escala da aresta, e dobras', () => {
    const m = look(some, [edge('a', [0, 0], [10 * LINE, 0], [10 * LINE, 5 * LINE])]);
    assert.deepEqual([m.comprimento, m.dobras], [15, 1]);
    assert.equal(look(some, [{ ...edge('a', [0, 0], [5 * LINE, 0]), scale: 0.5 }]).comprimento, 10);
  });
  test('cruzamento no meio conta; tocar a ponta, não; nem um desvio invisível o esconde', () => {
    const h = edge('h', [0, 0], [200, 0.002]);
    assert.equal(look(some, [h, edge('v', [100, -50], [100.003, 50])]).cruzamentos, 1);
    assert.equal(look(some, [h, edge('v', [100, 0], [100, 50])]).cruzamentos, 0);
  });
  test('três linhas de texto uma sobre a outra dão três; separadas, zero', () => {
    const h = edge('h', [0, 0], [20 * LINE, 0]), over = (y) => edge('o', [5 * LINE, y], [8 * LINE, y]);
    assert.ok(Math.abs(look(some, [h, over(1)]).linhaSobreLinha - 3) < 1e-9);
    assert.equal(look(some, [h, over(LINE)]).linhaSobreLinha, 0);
  });
  test('texto ruim: sob um nó, riscado por outra linha, sobre outro texto, fora da sua', () => {
    const text = { x: 80, y: -7, width: 40, height: 14 }, own = { ...edge('h', [0, 0], [200, 0]), text };
    assert.equal(look(some, [own]).textosRuins, 0);
    assert.equal(look([node('n', 90, -20)], [own]).textosRuins, 1);
    assert.equal(look(some, [own, edge('v', [100, -50], [100, 50])]).textosRuins, 1);
    assert.equal(look(some, [own, { ...edge('w', [0, 100], [200, 100]), text }]).textosRuins, 2);
    assert.equal(look(some, [{ ...own, text: { ...text, y: 60 } }]).textosRuins, 1);
  });
  test('título de container riscado', () => {
    const c = node('c', 0, 0, { container: true, rect: { x: 0, y: 0, width: 300, height: 200 }, title: { x: 0, y: 0, width: 80, height: 24 } });
    assert.equal(look([c], [edge('a', [40, -50], [40, 100])]).titulosRiscados, 1);
    assert.equal(look([c], [edge('a', [200, -50], [200, 100])]).titulosRiscados, 0);
  });
});

describe('nos nós', () => {
  test('grade: três no mesmo eixo; o quarto, fora dela, não conta', () => {
    assert.equal(look([node('a', 0, 0), node('b', 0, 100), node('c', 1, 200), node('d', 333, 77)]).grade, 0.75);
  });
  test('compacto: a área dos nós sobre a do desenho, com as linhas', () => {
    assert.equal(look([node('a', 0, 0)]).compacto, 1);
    assert.equal(look([node('a', 0, 0)], [edge('e', [0, 0], [200, 40])]).compacto, 0.5);
  });
  test('simetria: todos com par, ou só o que está no eixo', () => {
    assert.equal(look([node('a', 0, 0), node('b', 300, 0), node('c', 150, 100)]).simetria, 1);
    assert.ok(look([node('a', 0, 0), node('b', 300, 57), node('c', 111, 230)]).simetria < 1);
  });
  test('stress: zero numa fila reta; maior quando os vizinhos ficam longe', () => {
    const links = [['a', 'b'], ['b', 'c']].map(([source, target]) => ({ ...edge(source + target, [0, 0], [1, 0]), source, target }));
    const row = (...xs) => look(['a', 'b', 'c'].map((id, i) => node(id, xs[i], 0)), links).stress;
    assert.ok(Math.abs(row(0, 200, 400)) < 1e-9);
    assert.ok(row(0, 400, 200) > 0.1);
  });
});

test('comparar: o total de cada versão, em quantas cenas melhorou e piorou, e a nota por grupo', () => {
  const m = (dobras) => ({ ...Object.fromEntries(Object.keys(MEDIDAS).map((k) => [k, 1])), dobras });
  const c = comparar({ x: m(10), y: m(10), z: m(4) }, { x: m(5), y: m(12), z: m(4) });
  assert.deepEqual(c.linhas.dobras, { antes: 24, depois: 21, melhorou: 1, piorou: 1 });
  assert.ok(c.nota.cabo > 0);
  assert.equal(c.nota.leitor, 0);
});

test('os 24 diagramas gerados são sempre os mesmos, e o app os lê sem erro', () => {
  const all = gerados();
  assert.equal(Object.keys(all).length, 24);
  assert.deepEqual(gerados(), all);
  for (const [id, dsl] of Object.entries(all)) { const ir = buildIR(parse(dsl)); assert.deepEqual([ir.errors, ir.warnings], [[], []], id); }
});
