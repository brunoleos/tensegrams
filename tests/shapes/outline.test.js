// Contorno do nó (spec nos).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as shapes from '../../src/shapes/outline.js';
import { DEFAULT_CONFIG } from '../_util/config.js';

const { SHAPES } = shapes, form = (shape, sides) => shapes.formOf({ shape, sides }, DEFAULT_CONFIG);
const outline = (shape, w, h, sides) => shapes.outline(form(shape, sides), w, h);
const fitScale = (shape, sides) => shapes.fitScale(form(shape, sides));
const rayAt = (shape, sides, w, h, angle) => shapes.rayAt(form(shape, sides), w, h, angle);

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const bbox = (pts) => {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

describe('outline', () => {
  test('cada forma encosta nos quatro lados da caixa', () => {
    for (const shape of ['diamond', 'polygon', 'star']) {
      for (const sides of [undefined, 3, 5, 8]) {
        const o = outline(shape, 200, 100, sides);
        assert.equal(o.kind, 'polygon');
        const [x0, y0, x1, y1] = bbox(o.points);
        assert.ok(near(x0, 0) && near(y0, 0) && near(x1, 200) && near(y1, 100), `${shape}/${sides}: ${[x0, y0, x1, y1]}`);
      }
    }
    assert.deepEqual(outline('circle', 200, 100), { kind: 'ellipse', cx: 100, cy: 50, rx: 100, ry: 50 });
    assert.deepEqual(outline('rect', 200, 100), { kind: 'rect' });
    assert.deepEqual(outline('nada', 200, 100), { kind: 'rect' });
  });
  test('número de vértices: losango 4, polígono `sides` (6), estrela 2 × `sides` (5)', () => {
    assert.equal(outline('diamond', 1, 1).points.length, 4);
    assert.equal(outline('polygon', 1, 1).points.length, 6);
    assert.equal(outline('polygon', 1, 1, 3).points.length, 3);
    assert.equal(outline('star', 1, 1).points.length, 10);
    assert.equal(outline('star', 1, 1, 7).points.length, 14);
  });
  test('a lista de formas', () => {
    assert.deepEqual(SHAPES, ['rect', 'circle', 'diamond', 'polygon', 'star']);
  });
});

describe('fitScale — quanto a caixa cresce para o texto caber na forma', () => {
  test('retângulo 1, elipse √2, losango 2, hexágono 1,5', () => {
    assert.equal(fitScale('rect'), 1);
    assert.equal(fitScale('circle'), Math.SQRT2);
    assert.ok(near(fitScale('diamond'), 2, 1e-9));
    assert.ok(near(fitScale('polygon'), 1.5, 1e-9));
  });
  test('estrela: o retângulo do texto cabe entre os vales (côncava)', () => {
    const s = fitScale('star');
    assert.ok(s > 2 && s < 4, String(s));
    // com 8 pontas os cantos do texto caem dentro da estrela bem antes de os
    // vales saírem de dentro do texto: só olhar os cantos dava √2
    assert.ok(fitScale('star', 8) > 2, String(fitScale('star', 8)));
  });
});

describe('rayAt — um ângulo na forma', () => {
  const at = (shape, sides, deg) => { const r = rayAt(shape, sides, 200, 100, deg), k = 1 / Math.max(Math.abs(r.dx) / 100, Math.abs(r.dy) / 50); return [r.x + r.dx * k, r.y + r.dy * k]; };
  test('0 é o topo, em sentido horário, e o ângulo estica com a forma: a 45 graus, o canto', () => {
    for (const [deg, x, y] of [[0, 100, 0], [90, 200, 50], [180, 100, 100], [270, 0, 50], [45, 200, 0], [225, 0, 100]]) {
      const [px, py] = at('rect', undefined, deg);
      assert.ok(near(px, x) && near(py, y), `${deg}: ${px}, ${py}`);
    }
  });
  test('o centro é o da forma, e não o da caixa, no triângulo', () => {
    // triângulo de vértice para cima: o centro fica a 2/3 da altura
    assert.ok(near(rayAt('polygon', 3, 90, 90, 0).y, 60));
  });
});
