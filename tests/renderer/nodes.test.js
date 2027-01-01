import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { installDOM, makeSVG } from '../dom-mock.js';
import { DEFAULT_CONFIG } from '../_util/config.js';

const BASE = DEFAULT_CONFIG.text.baseline * DEFAULT_CONFIG.text.node; // do meio do texto à linha de base

installDOM();
const { renderNodes, wrapLines } = await import('../../src/renderer/nodes.js');

function makeG() {
  const svg = makeSVG();
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  svg.appendChild(g);
  return g;
}

describe('renderNodes — leaves', () => {
  test('creates one g per node with data-id', () => {
    const g = makeG();
    const ir = { nodes: [{ id: 'a', kind: 'leaf', hasChildren: false, label: 'A', layers: [] }], edges: [] };
    const positions = new Map([['a', { x: 0, y: 0, width: 100, height: 40 }]]);
    renderNodes(g, ir, positions, new Map());
    assert.equal(g.children.length, 1);
    assert.equal(g.children[0].getAttribute('data-id'), 'a');
  });

  test('idempotent: second render does not duplicate', () => {
    const g = makeG();
    const ir = { nodes: [{ id: 'a', kind: 'leaf', hasChildren: false, label: 'A', layers: [] }], edges: [] };
    const positions = new Map([['a', { x: 0, y: 0, width: 100, height: 40 }]]);
    renderNodes(g, ir, positions, new Map());
    renderNodes(g, ir, positions, new Map());
    assert.equal(g.children.length, 1);
  });

  test('reaps removed nodes', () => {
    const g = makeG();
    const positions = new Map([['a', { x: 0, y: 0, width: 100, height: 40 }]]);
    renderNodes(g, { nodes: [{ id: 'a', kind: 'leaf', hasChildren: false, label: 'A', layers: [] }], edges: [] }, positions, new Map());
    renderNodes(g, { nodes: [], edges: [] }, new Map(), new Map());
    assert.equal(g.children.length, 0);
  });
});

describe('renderNodes — containers', () => {
  test('adds header element', () => {
    const g = makeG();
    const ir = { nodes: [{ id: 'c', kind: 'container', hasChildren: true, label: 'Container', layers: [] }], edges: [] };
    const containers = new Map([['c', { x: 0, y: 0, width: 200, height: 100, padding: 12 }]]);
    renderNodes(g, ir, new Map(), containers);
    const node = g.children[0];
    assert.equal(node.getAttribute('data-id'), 'c');
    assert.ok(node.querySelector('.container-header'));
  });
});

describe('renderNodes — data-layers attribute', () => {
  test('written from node.layers', () => {
    const g = makeG();
    const ir = { nodes: [{ id: 'a', kind: 'leaf', hasChildren: false, label: 'A', layers: ['x', 'y'] }], edges: [] };
    renderNodes(g, ir, new Map([['a', { x: 0, y: 0, width: 100, height: 40 }]]), new Map());
    assert.equal(g.children[0].getAttribute('data-layers'), 'x y');
  });
});

describe('renderNodes — borda e rótulo de várias linhas (P8)', () => {
  const leaf = (extra) => ({ id: 'a', kind: 'leaf', hasChildren: false, label: 'A', layers: [], ...extra });
  const pos = new Map([['a', { x: 0, y: 0, width: 100, height: 80 }]]);

  test('border declarado vira espessura inline; sem border volta ao tema', () => {
    const g = makeG();
    renderNodes(g, { nodes: [leaf({ border: 3 })], edges: [] }, pos, new Map());
    const rect = g.children[0].querySelector('.node-rect');
    assert.equal(rect.style.strokeWidth, '3');
    renderNodes(g, { nodes: [leaf({})], edges: [] }, pos, new Map());
    assert.ok(!rect.style.strokeWidth);
  });

  test('rótulo com quebras: um tspan por linha, centrado na altura', () => {
    const g = makeG();
    renderNodes(g, { nodes: [leaf({ label: 'um\ndois\ntrês' })], edges: [] }, pos, new Map());
    const label = g.children[0].querySelector('.node-label');
    const spans = Array.from(label.children);
    assert.deepEqual(spans.map((t) => t.textContent), ['um', 'dois', 'três']);
    const ys = spans.map((t) => Number(t.getAttribute('y')));
    assert.equal(ys[1] - ys[0], 16);
    assert.equal(ys[1], 80 / 2 + BASE);              // a linha do meio no centro do nó
    assert.ok(spans.every((t) => Number(t.getAttribute('x')) === 50));
    // voltar a uma linha desfaz os tspans
    renderNodes(g, { nodes: [leaf({ label: 'só' })], edges: [] }, pos, new Map());
    assert.equal(label.children.length, 0);
    assert.equal(label.textContent, 'só');
    assert.equal(Number(label.getAttribute('y')), 40 + BASE);
  });
});

describe('detail — texto extra do nó, só de perto (spec nos)', () => {
  const node = (extra = {}) => ({ id: 'a', kind: 'leaf', hasChildren: false, label: 'A', layers: [], ...extra });
  const pos = () => new Map([['a', { x: 0, y: 0, width: 140, height: 48 }]]);
  const draw = (n, view) => { const g = makeG(); renderNodes(g, { nodes: [n], edges: [] }, pos(), new Map(), view); return g.children[0]; };

  test('sem detail: nenhum elemento de detalhe, nunca lod-near', () => {
    const el = draw(node(), { zoom: 10 });
    assert.equal(el.querySelector('.node-detail'), null);
    assert.equal(el.classList.contains('lod-near'), false);
  });

  test('com detail: o texto existe, e lod-near só a partir de 2,5 na tela (zoom × escala)', () => {
    const n = node({ detail: 'porta 5432' });
    const far = draw(n, { zoom: 2.4 });
    assert.equal(far.querySelector('.node-detail').children[0].textContent, 'porta 5432');
    assert.equal(far.classList.contains('lod-near'), false);
    assert.equal(draw(n, { zoom: 2.5 }).classList.contains('lod-near'), true);
    // dentro de um subdiagrama a 50%: precisa do dobro do zoom
    assert.equal(draw(n, { zoom: 2.5, scales: new Map([['a', 0.5]]) }).classList.contains('lod-near'), false);
    assert.equal(draw(n, { zoom: 5, scales: new Map([['a', 0.5]]) }).classList.contains('lod-near'), true);
  });

  test('o detalhe não muda o tamanho do nó (o zoom não muda o layout)', () => {
    const el = draw(node({ detail: 'um texto bem comprido '.repeat(20) }), { zoom: 10 });
    const r = el.querySelector('.node-rect');
    assert.equal(r.getAttribute('width'), '140');
    assert.equal(r.getAttribute('height'), '48');
  });

  test('o que não cabe sob o rótulo é cortado com reticências', () => {
    const el = draw(node({ detail: 'palavra '.repeat(200) }), { zoom: 10 });
    const lines = el.querySelector('.node-detail').children;
    assert.ok(lines.length >= 1 && lines.length <= 3, `linhas: ${lines.length}`);
    assert.ok(lines[lines.length - 1].textContent.endsWith('…'));
  });

  test('tirar o detail da DSL tira o elemento', () => {
    const g = makeG();
    renderNodes(g, { nodes: [node({ detail: 'x' })], edges: [] }, pos(), new Map(), { zoom: 3 });
    renderNodes(g, { nodes: [node()], edges: [] }, pos(), new Map(), { zoom: 3 });
    assert.equal(g.children[0].querySelector('.node-detail'), null);
    assert.equal(g.children[0].classList.contains('lod-near'), false);
  });
});

describe('wrapLines', () => {
  test('quebra por palavra na largura; \\n força a quebra', () => {
    const one = wrapLines('aa bb', 1e6, 9);
    assert.deepEqual(one, ['aa bb']);
    assert.deepEqual(wrapLines('aa\nbb', 1e6, 9), ['aa', 'bb']);
    const narrow = wrapLines('aaaa bbbb cccc', 1, 9);
    assert.deepEqual(narrow, ['aaaa', 'bbbb', 'cccc']);
  });
  test('passando do máximo de linhas: corta e põe reticências; zero linhas = nada', () => {
    assert.deepEqual(wrapLines('aaaa bbbb cccc', 1, 2), ['aaaa', 'bbbb…']);
    assert.deepEqual(wrapLines('aaaa bbbb', 1, 0), []);
  });
});


describe('renderNodes — forma declarada (spec nos)', () => {
  const leaf = (shape, extra = {}) => ({ id: 'a', hasChildren: false, label: 'A', layers: [], shape, ...extra });
  const pos = new Map([['a', { x: 0, y: 0, width: 200, height: 100 }]]);
  const shapeEl = (g) => g.children[0].querySelector('.node-rect');
  test('círculo é <ellipse> inscrita; losango, polígono e estrela são <polygon>; todos com node-rect', () => {
    const g = makeG();
    renderNodes(g, { nodes: [leaf('circle')], edges: [] }, pos, new Map());
    let el = shapeEl(g);
    assert.equal(el.tagName, 'ELLIPSE');
    assert.deepEqual(['cx', 'cy', 'rx', 'ry'].map((k) => el.getAttribute(k)), ['100', '50', '100', '50']);
    assert.equal(g.children[0].dataset.shape, 'circle');
    renderNodes(g, { nodes: [leaf('diamond')], edges: [] }, pos, new Map());
    el = shapeEl(g);
    assert.equal(el.tagName, 'POLYGON');
    assert.equal(el.getAttribute('points'), '100,0 200,50 100,100 0,50');
    renderNodes(g, { nodes: [leaf('star', { sides: 6 })], edges: [] }, pos, new Map());
    assert.equal(shapeEl(g).getAttribute('points').split(' ').length, 12);
    assert.equal(g.children[0].querySelectorAll('.node-rect').length, 1, 'trocar a forma troca o elemento, não acrescenta');
  });
  test('sem forma, ou rect: <rect> como antes; voltar ao rect troca de volta', () => {
    const g = makeG();
    renderNodes(g, { nodes: [leaf('polygon')], edges: [] }, pos, new Map());
    renderNodes(g, { nodes: [leaf(null)], edges: [] }, pos, new Map());
    const el = shapeEl(g);
    assert.equal(el.tagName, 'RECT');
    assert.equal(el.getAttribute('width'), '200');
    assert.equal(el.getAttribute('rx'), '6');
  });
  test('o contorno vem antes do rótulo (o texto fica por cima)', () => {
    const g = makeG();
    renderNodes(g, { nodes: [leaf('circle')], edges: [] }, pos, new Map());
    const kids = g.children[0].children;
    assert.ok(kids.indexOf(shapeEl(g)) < kids.indexOf(g.children[0].querySelector('.node-label')));
  });
});
