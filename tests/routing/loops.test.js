// Laço (ESPECIFICACAO A7; REQUISITOS F-0003): aresta de um nó para ele
// mesmo sai e volta ao contorno do nó por fora, e vários laços se espalham.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { routeLoops, isLoop } from '../../src/routing/loops.js';
import { geometryPoints, splineSegments } from '../../src/renderer/edges.js';

const R = { x: 0, y: 0, width: 140, height: 48 };
const mkIr = (edges) => ({ nodes: [], edges: edges.map(([source, target], i) => ({ id: `e${i}`, source, target })) });
const onPerimeter = (p, r) => {
  const inX = p.x >= r.x - 1e-9 && p.x <= r.x + r.width + 1e-9;
  const inY = p.y >= r.y - 1e-9 && p.y <= r.y + r.height + 1e-9;
  const onV = Math.abs(p.x - r.x) < 1e-9 || Math.abs(p.x - r.x - r.width) < 1e-9;
  const onH = Math.abs(p.y - r.y) < 1e-9 || Math.abs(p.y - r.y - r.height) < 1e-9;
  return inX && inY && (onV || onH);
};
const inside = (p, r) => p.x > r.x + 1e-6 && p.x < r.x + r.width - 1e-6 && p.y > r.y + 1e-6 && p.y < r.y + r.height - 1e-6;
// Amostra a curva desenhada (spline: cúbicas pelos pontos; polilinha: os trechos).
function samples(re) {
  const pts = re.points, out = [];
  if (re.kind === 'spline') {
    let a = pts[0];
    for (const [c1, c2, b] of splineSegments(pts)) {
      for (let t = 0; t <= 1; t += 0.05) {
        const u = 1 - t;
        out.push({
          x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
          y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y,
        });
      }
      a = b;
    }
  } else {
    for (let i = 0; i + 1 < pts.length; i++) {
      for (let t = 0; t <= 1; t += 0.05) out.push({ x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t });
    }
  }
  return out;
}

describe('laço (A7)', () => {
  test('isLoop: só quando as duas pontas são o mesmo nó', () => {
    assert.equal(isLoop({ source: 'a', target: 'a' }), true);
    assert.equal(isLoop({ source: 'a', target: 'b' }), false);
  });

  for (const orthogonal of [false, true]) {
    test(`sai e volta ao contorno do nó, por fora, sem cruzá-lo (${orthogonal ? 'ortogonal' : 'curvo'})`, () => {
      const out = routeLoops(mkIr([['a', 'a']]), new Map([['a', R]]), { orthogonal });
      const re = out.get('e0');
      assert.ok(re && re.loop);
      assert.ok(onPerimeter(re.sourceAnchor, R) && onPerimeter(re.targetAnchor, R));
      assert.notDeepEqual(re.sourceAnchor, re.targetAnchor);
      assert.deepEqual(re.points[0], re.sourceAnchor);
      assert.deepEqual(re.points[re.points.length - 1], re.targetAnchor);
      for (const p of samples(re)) assert.equal(inside(p, R), false, `ponto ${JSON.stringify(p)} dentro do nó`);
      // a curva vai de fato para fora (não é degenerada)
      const far = Math.max(...samples(re).map((p) => Math.max(R.x - p.x, p.x - R.x - R.width, R.y - p.y, p.y - R.y - R.height)));
      assert.ok(far > 10, `o laço só se afasta ${far}`);
      if (orthogonal) {
        assert.equal(re.kind, undefined);
        for (let i = 0; i + 1 < re.points.length; i++) {
          const a = re.points[i], b = re.points[i + 1];
          assert.ok(a.x === b.x || a.y === b.y, `trecho ${i} não é reto`);
        }
      } else assert.equal(re.kind, 'spline');
      // o desenho cabe nos pontos da geometria (máscara do rótulo)
      assert.ok(geometryPoints(re).length >= re.points.length);
    });
  }

  test('o primeiro laço vai para o canto sem vizinhos', () => {
    // vizinho à direita e acima: o canto livre é o de baixo à esquerda
    const rects = new Map([['a', R], ['b', { x: 400, y: -300, width: 140, height: 48 }]]);
    const re = routeLoops(mkIr([['a', 'b'], ['a', 'a']]), rects).get('e1');
    const mid = re.points[2];
    assert.ok(mid.x < R.x && mid.y > R.y + R.height, `canto ${JSON.stringify(mid)}`);
  });

  test('evita o canto em que encostaria em outro nó, mesmo sem aresta para ele', () => {
    // D logo acima de C, encostado: os cantos de cima ficam bloqueados
    const C = { x: 0, y: 100, width: 140, height: 48 }, D = { x: 0, y: 40, width: 140, height: 48 };
    const box = { x: -50, y: 0, width: 300, height: 220 }; // container dos dois
    const rects = new Map([['caixa', box], ['d', D], ['c', C]]);
    const re = routeLoops(mkIr([['c', 'c']]), rects).get('e0');
    const ys = re.points.map((p) => p.y), xs = re.points.map((p) => p.x);
    const touchesD = Math.min(...xs) < D.x + D.width && Math.max(...xs) > D.x && Math.min(...ys) < D.y + D.height && Math.max(...ys) > D.y;
    assert.equal(touchesD, false, `o laço encosta em D: ${JSON.stringify(re.points)}`);
  });

  test('vários laços no mesmo nó se espalham por cantos diferentes e, depois do quarto, crescem', () => {
    const edges = Array.from({ length: 5 }, () => ['a', 'a']);
    const out = routeLoops(mkIr(edges), new Map([['a', R]]));
    const corner = (re) => `${Math.sign(re.points[2].x - (R.x + R.width / 2))},${Math.sign(re.points[2].y - (R.y + R.height / 2))}`;
    const first4 = [0, 1, 2, 3].map((i) => corner(out.get(`e${i}`)));
    assert.equal(new Set(first4).size, 4, `cantos: ${first4}`);
    const reach = (re) => Math.hypot(re.points[2].x - re.points[0].x, re.points[2].y - re.points[0].y);
    assert.equal(corner(out.get('e4')), first4[0]);
    assert.ok(reach(out.get('e4')) > reach(out.get('e0')) * 1.3, 'o quinto laço deveria ficar por fora do primeiro');
  });

  test('ignora arestas comuns e nós sem retângulo', () => {
    const out = routeLoops(mkIr([['a', 'b'], ['z', 'z']]), new Map([['a', R], ['b', R]]));
    assert.equal(out.size, 0);
  });

  test('acompanha o tamanho do nó (escala do subdiagrama)', () => {
    const small = { x: 0, y: 0, width: 14, height: 4.8 };
    const a = routeLoops(mkIr([['a', 'a']]), new Map([['a', R]])).get('e0');
    const b = routeLoops(mkIr([['a', 'a']]), new Map([['a', small]])).get('e0');
    const span = (re) => Math.hypot(re.points[2].x - re.points[0].x, re.points[2].y - re.points[0].y);
    assert.ok(Math.abs(span(b) / span(a) - 0.1) < 1e-9);
  });
});
