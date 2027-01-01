// Pontos de contato das formas (spec pontas-de-aresta).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { perimeter as contour } from '../../src/shapes/perimeter.js';
import { snapFor, snapPoints as points } from '../../src/shapes/snap-points.js';
import { SHAPES, formOf } from '../../src/shapes/outline.js';
import { DEFAULT_CONFIG } from '../_util/config.js';

const form = (shape, sides) => formOf({ shape, sides: sides ?? undefined }, DEFAULT_CONFIG);
const perimeter = (shape, sides, rect, round) => contour(form(shape, sides), rect, round);
const snapPoints = (per, shape, sides, rect, snap) => points(per, form(shape, sides), rect, snap);

const R = { x: 0, y: 0, width: 200, height: 100 };
const n = (v) => Math.round(v * 100) / 100 + 0;
const at = (shape, snap, sides, round = 0) => snapPoints(perimeter(shape, sides, R, round), shape, sides, R, snap).map((p) => [n(p.x), n(p.y)]);
const sorted = (l) => [...l].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const CROSS = [[0, 50], [100, 0], [100, 100], [200, 50]];

describe('contato padrão de cada forma', () => {
  test('retângulo no meio das faces, losango nos vértices, círculo em cruz: os mesmos quatro lugares', () => {
    for (const shape of ['rect', 'diamond', 'circle']) assert.deepEqual(sorted(at(shape, 'shape')), CROSS, shape);
  });
  test('polígono: lados e vértices; no hexágono, os quatro da cruz estão entre os doze', () => {
    const p = at('polygon', 'shape', 6);
    assert.equal(p.length, 12);
    for (const c of CROSS) assert.ok(p.some(([x, y]) => x === c[0] && y === c[1]), `falta ${c}`);
  });
  test('estrela: só as pontas; os vales são innerVertex', () => {
    assert.equal(at('star', 'shape', 5).length, 5);
    assert.ok(at('star', 'shape', 5).some(([x, y]) => x === 100 && y === 0));
    assert.equal(at('star', ['innerVertex'], 5).length, 5);
    assert.ok(at('star', ['innerVertex'], 5).every(([x, y]) => x > 0 && x < 200 && y > 0 && y < 100));
    assert.equal(at('star', ['midpoint', 'outerVertex', 'innerVertex'], 5).length, 20);
  });
  test('toda forma tem um padrão', () => {
    for (const s of SHAPES) assert.ok(at(s, 'shape', s === 'star' ? 5 : 6).length >= 4, s);
  });
});

describe('snap', () => {
  test('o tipo que a forma não tem é ignorado; sem nenhum, vale o padrão dela', () => {
    assert.deepEqual(snapFor('rect', ['innerVertex', 'outerVertex']), { snap: ['outerVertex'], missing: false });
    assert.deepEqual(snapFor('rect', ['innerVertex']), { snap: ['midpoint'], missing: true });
    assert.equal(snapFor('circle', ['outerVertex']).missing, true);
    assert.deepEqual(sorted(at('circle', ['outerVertex'])), CROSS);
  });
  test('any não tem pontos fixos', () => assert.equal(snapPoints(perimeter('circle', null, R), 'circle', null, R, 'any'), null));
  test('ângulos: 0 no topo, sentido horário, esticados com a forma', () => {
    assert.deepEqual(at('rect', { angles: [0, 90] }), [[100, 0], [200, 50]]);
    assert.deepEqual(at('rect', { angles: [45, 135, 225, 315] }), [[200, 0], [200, 100], [0, 100], [0, 0]]);
    const [top, right, left] = at('circle', { angles: [0, 120, 240] });
    assert.deepEqual(top, [100, 0]);
    assert.ok(right[0] > 100 && right[1] === 75 && left[0] < 100 && left[1] === 75);
  });
});

describe('contorno', () => {
  test('canto arredondado: o contato fica no arco desenhado, e não no canto vivo', () => {
    // arco de raio 10: o meio dele está a 10 · (1 − √½) de cada borda
    const d = n(10 * (1 - Math.SQRT1_2));
    assert.deepEqual(at('rect', ['outerVertex'], null, 10)[0], [d, d]);
  });
  test('a perpendicular de um vértice é o eixo dele; a da elipse, a da curva', () => {
    const normals = (shape, snap) => snapPoints(perimeter(shape, null, R), shape, null, R, snap).map((p) => [n(p.nx), n(p.ny)]);
    assert.deepEqual(sorted(normals('diamond', 'shape')), [[-1, 0], [0, -1], [0, 1], [1, 0]]);
    assert.deepEqual(sorted(normals('circle', 'shape')), [[-1, 0], [0, -1], [0, 1], [1, 0]]);
  });
  test('nearest acha o lugar do contorno mais perto; o contorno dá a volta', () => {
    const p = perimeter('rect', null, R);
    assert.equal(p.length, 600);
    assert.equal(p.nearest({ x: 230, y: 20 }), 220);
    assert.deepEqual([p.at(-50).x, p.at(-50).y], [p.at(550).x, p.at(550).y]);
  });
});
