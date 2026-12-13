// Desenho das regiões (src/renderer/regions.js).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { installDOM, makeSVG } from '../dom-mock.js';

installDOM();
const { renderRegions, clipLine } = await import('../../src/renderer/regions.js');

const view = { x: -100, y: -100, width: 400, height: 300 };

describe('clipLine', () => {
  test('reta horizontal infinita vira o segmento que cruza a área visível', () => {
    const s = clipLine({ ax: 0, ay: 50, bx: 1, by: 50 }, view);
    assert.ok(Math.abs(s[0] - -100) < 1e-6 && Math.abs(s[2] - 300) < 1e-6, JSON.stringify(s));
    assert.equal(s[1], 50); assert.equal(s[3], 50);
  });
  test('reta fora da área: nada', () => {
    assert.equal(clipLine({ ax: 0, ay: 900, bx: 1, by: 900 }, view), null);
  });
});

describe('renderRegions', () => {
  test('um <g class="region region-<efeito>"> por região, com o contorno e o nome', () => {
    const svg = makeSVG();
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    svg.appendChild(g);
    renderRegions(g, [
      { name: 'anel', label: 'anel', effect: 'attract', zone: { type: 'ring', x: 0, y: 0, r0: 10, r1: 20 } },
      { name: 'proibida', label: 'zona', effect: 'repel', zone: { type: 'rect', x: 0, y: 0, w: 50, h: 40 } },
    ], view);
    assert.equal(g.children.length, 2);
    const [ring, rect] = g.children;
    assert.match(ring.getAttribute('class'), /region-attract/);
    assert.equal(ring.querySelectorAll('circle').length, 2);
    assert.match(rect.getAttribute('class'), /region-repel/);
    assert.equal(rect.querySelector('rect').getAttribute('width'), '50');
    assert.equal(rect.querySelector('text').textContent, 'zona');
    renderRegions(g, [], view);
    assert.equal(g.children.length, 0, 'região que some sai do desenho');
  });
});

describe('renderRegions — polígono', () => {
  test('um <polygon> com os vértices, e o nome no canto de cima à esquerda', () => {
    const svg = makeSVG();
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    svg.appendChild(g);
    renderRegions(g, [
      { name: 't', label: 'tri', effect: 'attract', zone: { type: 'polygon', points: [[10, 20], [50, 20], [30, 60]] } },
    ], view);
    const poly = g.children[0].querySelector('polygon');
    assert.equal(poly.getAttribute('points'), '10,20 50,20 30,60');
    const text = g.children[0].querySelector('text');
    assert.equal(text.textContent, 'tri');
    assert.equal(text.getAttribute('x'), '10');
    assert.equal(text.getAttribute('y'), '14');
  });
});
