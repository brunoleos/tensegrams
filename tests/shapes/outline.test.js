// Contorno do nó (ESPECIFICACAO N2).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { outline, fitScale, touchOutline, SHAPES } from '../../src/shapes/outline.js';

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

describe('touchOutline — onde a aresta toca a forma', () => {
  const rect = { x: 100, y: 100, width: 200, height: 100 };
  test('retângulo: nada a fazer', () => {
    assert.equal(touchOutline('rect', undefined, rect, { x: 0, y: 150 }, { x: 100, y: 150 }), null);
  });
  test('elipse: chegando pela esquerda no meio, a face já toca; pela diagonal, entra até a elipse', () => {
    const p = touchOutline('circle', undefined, rect, { x: 0, y: 150 }, { x: 100, y: 150 });
    assert.ok(near(p.x, 100) && near(p.y, 150), JSON.stringify(p));
    // perna vertical que chega no topo da caixa a 40 do canto esquerdo
    const q = touchOutline('circle', undefined, rect, { x: 140, y: 0 }, { x: 140, y: 100 });
    assert.ok(near(q.x, 140), JSON.stringify(q));
    const u = (q.x - 200) / 100, v = (q.y - 150) / 50;
    assert.ok(near(u * u + v * v, 1, 1e-9), `fora da elipse: ${JSON.stringify(q)}`);
    assert.ok(q.y > 100, 'entrou na caixa');
  });
  test('losango: perna vertical a 50 do canto entra até a aresta do losango', () => {
    const q = touchOutline('diamond', undefined, rect, { x: 150, y: 0 }, { x: 150, y: 100 });
    // aresta (100,150)–(200,100): em x 150, y 125
    assert.ok(near(q.x, 150) && near(q.y, 125), JSON.stringify(q));
  });
  test('perna rente ao vértice ainda acha o contorno', () => {
    // perna vertical quase no lado esquerdo da caixa: cruza só a ponta fina
    // do losango
    const q = touchOutline('diamond', undefined, rect, { x: 100.5, y: 0 }, { x: 100.5, y: 100 });
    assert.ok(q, 'achou o contorno');
    const inside = Math.abs(q.x - 200) / 100 + Math.abs(q.y - 150) / 50;
    assert.ok(near(inside, 1, 1e-6), JSON.stringify(q));
  });
  test('perna que não cruza a forma vai na direção do centro', () => {
    // a perna aponta para fora da caixa: não cruza a forma
    const q = touchOutline('circle', undefined, rect, { x: 140, y: 120 }, { x: 140, y: 100 });
    assert.ok(q, 'achou o contorno');
    const u = (q.x - 200) / 100, v = (q.y - 150) / 50;
    assert.ok(near(u * u + v * v, 1, 1e-9), JSON.stringify(q));
    // na linha do ponto ao centro
    const cross = (q.x - 140) * (150 - 100) - (q.y - 100) * (200 - 140);
    assert.ok(Math.abs(cross) < 1e-6, JSON.stringify(q));
  });
  test('ponta que já está dentro da elipse fica onde está', () => {
    const q = touchOutline('circle', undefined, rect, { x: 200, y: 0 }, { x: 200, y: 120 });
    assert.deepEqual(q, { x: 200, y: 120 });
  });
  test('estrela: a ponta de cima é tocada no meio do topo', () => {
    const q = touchOutline('star', undefined, rect, { x: 200, y: 0 }, { x: 200, y: 100 });
    assert.ok(near(q.x, 200) && near(q.y, 100), JSON.stringify(q));
  });
});
