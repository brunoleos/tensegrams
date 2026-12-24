import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { applyObstacleRouting, hananRoute } from '../../src/routing/obstacle-route.js';
import { buildCollisionResolver } from '../../src/layout/collision.js';

// Nó e aresta da IR; `overlap` (camadas de sobreposição) opcional. Arestas desviam de todo nó que não é ponta (resolver com
// avoidAllNodes, como no app; spec desvio-de-nos).
function node(id, { overlap = [], ...extra } = {}) {
  return { id, hasChildren: false, overlap: new Set(overlap), ...extra };
}
function edge(id, source, target, opts = {}) {
  return {
    id, source, target,
    overlap: new Set(opts.overlap || []),
  };
}
const resolverOf = (ir) => buildCollisionResolver(ir, { avoidAllNodes: true });
function mkIr(nodes, edges) {
  return { nodes, edges, layers: [], meta: {}, errors: [] };
}

// True when an axis-aligned segment p→q passes through the interior of r.
function segHitsRect(p, q, r) {
  const x0 = r.x, x1 = r.x + r.width, y0 = r.y, y1 = r.y + r.height;
  if (Math.abs(p.y - q.y) < 1e-6) {
    if (p.y <= y0 || p.y >= y1) return false;
    return Math.max(p.x, q.x) > x0 && Math.min(p.x, q.x) < x1;
  }
  if (Math.abs(p.x - q.x) < 1e-6) {
    if (p.x <= x0 || p.x >= x1) return false;
    return Math.max(p.y, q.y) > y0 && Math.min(p.y, q.y) < y1;
  }
  return false;
}

describe('hananRoute — A* over Hanan grid', () => {
  test('no obstacles → null (caller keeps the original)', () => {
    assert.equal(hananRoute({ x: 0, y: 0 }, { x: 200, y: 0 }, []), null);
  });

  test('routes around a blocking obstacle', () => {
    const obs = [{ x: 80, y: -50, width: 40, height: 100 }];
    const path = hananRoute({ x: 0, y: 0 }, { x: 200, y: 0 }, obs);
    assert.ok(path && path.length >= 2);
    assert.deepEqual(path[0], { x: 0, y: 0 });
    assert.deepEqual(path[path.length - 1], { x: 200, y: 0 });
    for (let i = 0; i + 1 < path.length; i++) {
      assert.equal(segHitsRect(path[i], path[i + 1], obs[0]), false,
        `segment ${i} crosses the obstacle`);
    }
  });

  test('deterministic — same input twice → identical path', () => {
    const obs = [{ x: 80, y: -50, width: 40, height: 100 }];
    const a = hananRoute({ x: 0, y: 0 }, { x: 200, y: 0 }, obs);
    const b = hananRoute({ x: 0, y: 0 }, { x: 200, y: 0 }, obs);
    assert.deepEqual(a, b);
  });

  test('returns null when the source is engulfed', () => {
    const obs = [{ x: -10, y: -10, width: 100, height: 100 }];
    assert.equal(hananRoute({ x: 0, y: 0 }, { x: 200, y: 0 }, obs), null);
  });
});

describe('applyObstacleRouting', () => {
  test('edge without collision labels is left untouched', () => {
    const ir = mkIr([node('a'), node('b')], [edge('e1', 'a', 'b')]);
    const resolver = resolverOf(ir);
    const re = { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }],
                 sourceAnchor: { x: 0, y: 0 }, targetAnchor: { x: 200, y: 0 } };
    const out = applyObstacleRouting(ir, new Map([['e1', re]]), new Map(), resolver, {});
    assert.equal(out.get('e1'), re);
  });

  test('edge detours around a node sharing its collision label', () => {
    const ir = mkIr(
      [node('a'), node('b'), node('blocker')],
      [edge('e1', 'a', 'b')],
    );
    const resolver = resolverOf(ir);
    const rects = new Map([
      ['blocker', { x: 80, y: -50, width: 40, height: 100 }],
    ]);
    const re = { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }],
                 sourceAnchor: { x: 0, y: 0 }, targetAnchor: { x: 200, y: 0 } };
    const out = applyObstacleRouting(ir, new Map([['e1', re]]), rects, resolver, { nodePad: 0 });
    const result = out.get('e1');
    assert.ok(result.points.length > 2, 'expected a detour with bends');
    for (let i = 0; i + 1 < result.points.length; i++) {
      assert.equal(segHitsRect(result.points[i], result.points[i + 1], rects.get('blocker')),
        false, `segment ${i} crosses the blocker`);
    }
  });

  // Arestas não têm regra entre si (o corte do routing físico antigo tirou
  // os pares aresta × aresta): com o resolver real e várias arestas, a
  // segunda pode cruzar a primeira, e só os nós são obstáculo.
  test('várias arestas com o resolver real: só nós são obstáculo, arestas podem se cruzar', () => {
    const ir = mkIr(
      [node('a'), node('b'), node('c'), node('d')],
      [edge('h', 'a', 'b'), edge('v', 'c', 'd')],
    );
    const resolver = resolverOf(ir);
    const rects = new Map([
      ['a', { x: -20, y: -10, width: 20, height: 20 }],
      ['b', { x: 200, y: -10, width: 20, height: 20 }],
      ['c', { x: 90, y: -120, width: 20, height: 20 }],
      ['d', { x: 90, y: 100, width: 20, height: 20 }],
    ]);
    const seg = (p, q) => ({ points: [p, q], sourceAnchor: p, targetAnchor: q });
    const routed = new Map([
      ['h', seg({ x: 0, y: 0 }, { x: 200, y: 0 })],
      ['v', seg({ x: 100, y: -100 }, { x: 100, y: 100 })],
    ]);
    const out = applyObstacleRouting(ir, routed, rects, resolver, { nodePad: 0 });
    assert.deepEqual(out.get('h').points, routed.get('h').points);
    assert.deepEqual(out.get('v').points, routed.get('v').points, 'a vertical cruza a horizontal sem desviar');
  });

  test('keeps the original route when no path is found', () => {
    const ir = mkIr(
      [node('a'), node('b'), node('blk')],
      [edge('e1', 'a', 'b')],
    );
    const resolver = resolverOf(ir);
    const rects = new Map([['blk', { x: -10, y: -10, width: 100, height: 100 }]]);
    const re = { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }],
                 sourceAnchor: { x: 0, y: 0 }, targetAnchor: { x: 200, y: 0 } };
    const out = applyObstacleRouting(ir, new Map([['e1', re]]), rects, resolver, { nodePad: 0 });
    assert.deepEqual(out.get('e1').points, [{ x: 0, y: 0 }, { x: 200, y: 0 }]);
  });

  test('curved edge becomes a spline when detoured', () => {
    const ir = mkIr(
      [node('a'), node('b'), node('blocker')],
      [edge('e1', 'a', 'b')],
    );
    const resolver = resolverOf(ir);
    const rects = new Map([
      ['blocker', { x: 80, y: -50, width: 40, height: 100 }],
    ]);
    const re = { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }], kind: 'curve',
                 sourceAnchor: { x: 0, y: 0 }, targetAnchor: { x: 200, y: 0 } };
    const out = applyObstacleRouting(ir, new Map([['e1', re]]), rects, resolver, { nodePad: 0 });
    assert.equal(out.get('e1').kind, 'spline');
  });

  test('curved detour arrives perpendicular to the target face (arrowhead not sideways)', () => {
    // a acima de b, um bloqueio entre os dois: o desvio contorna pelo lado e
    // volta para a face de cima de b. Sem o toco perpendicular, a última
    // perna corria rente à face, e a ponta da seta chegava de lado.
    const ir = mkIr(
      [node('a'), node('b'), node('blk')],
      [edge('e1', 'a', 'b')],
    );
    const resolver = resolverOf(ir);
    const rects = new Map([
      ['a', { x: 0, y: 0, width: 100, height: 40 }],
      ['b', { x: 0, y: 200, width: 100, height: 40 }],
      ['blk', { x: 20, y: 100, width: 60, height: 40 }],
    ]);
    const re = { kind: 'curve', points: [{ x: 50, y: 40 }, { x: 50, y: 120 }, { x: 50, y: 120 }, { x: 50, y: 200 }],
                 sourceAnchor: { x: 50, y: 40 }, targetAnchor: { x: 50, y: 200 } };
    const out = applyObstacleRouting(ir, new Map([['e1', re]]), rects, resolver, { nodePad: 0 }).get('e1');
    assert.equal(out.kind, 'spline');
    const pts = out.points, n = pts.length;
    const [p, q] = [pts[n - 2], pts[n - 1]];
    assert.deepEqual(q, { x: 50, y: 200 });
    assert.equal(p.x, q.x, `última perna rente à face: ${JSON.stringify(pts)}`);
    assert.ok(p.y < q.y, 'chega por cima');
    const [s0, s1] = [pts[0], pts[1]];
    assert.equal(s0.x, s1.x, `primeira perna rente à face: ${JSON.stringify(pts)}`);
    assert.ok(s1.y > s0.y, 'sai por baixo');
  });

  test('orthogonal router keeps every detour segment axis-aligned', () => {
    const ir = mkIr(
      [node('a'), node('b'), node('blocker')],
      [edge('e1', 'a', 'b')],
    );
    const resolver = resolverOf(ir);
    const rects = new Map([
      ['blocker', { x: 80, y: -50, width: 40, height: 100 }],
    ]);
    const re = { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }],
                 sourceAnchor: { x: 0, y: 0 }, targetAnchor: { x: 200, y: 0 } };
    const out = applyObstacleRouting(ir, new Map([['e1', re]]), rects, resolver,
      { nodePad: 0, orthogonal: true });
    const pts = out.get('e1').points;
    assert.ok(pts.length > 2, 'edge must detour');
    for (let i = 0; i + 1 < pts.length; i++) {
      const aligned = Math.abs(pts[i].x - pts[i + 1].x) < 1e-6
                   || Math.abs(pts[i].y - pts[i + 1].y) < 1e-6;
      assert.ok(aligned, `segment ${i} is not axis-aligned`);
    }
  });

  // Regressão: com os rects das pontas, o último leg chegava ao longo da
  // face oeste do alvo; corrigir a perpendicularidade movia um canto e
  // desfazia o desvio inteiro — reta atravessando o bloqueio (critério 4).
  for (const nodePad of [0, 12]) {
    test(`orthogonal detour survives endpoint rects (nodePad ${nodePad})`, () => {
      const ir = mkIr(
        [node('a'), node('b'), node('blocker')],
        [edge('e1', 'a', 'b')],
      );
      const resolver = resolverOf(ir);
      const blocker = { x: 80, y: -50, width: 40, height: 100 };
      const rects = new Map([
        ['a', { x: -40, y: -20, width: 40, height: 40 }],
        ['b', { x: 200, y: -20, width: 40, height: 40 }],
        ['blocker', blocker],
      ]);
      const re = { kind: 'orthogonal', points: [{ x: 0, y: 0 }, { x: 200, y: 0 }],
                   sourceAnchor: { x: 0, y: 0 }, targetAnchor: { x: 200, y: 0 } };
      const out = applyObstacleRouting(ir, new Map([['e1', re]]), rects, resolver,
        { nodePad, orthogonal: true });
      const pts = out.get('e1').points;
      for (let i = 0; i + 1 < pts.length; i++) {
        assert.ok(!segHitsRect(pts[i], pts[i + 1], blocker),
          `segment ${i} crosses the blocker: ${JSON.stringify(pts)}`);
      }
      // Sai e chega de frente, seja qual for a face escolhida.
      const headOn = (tip, next, r) => {
        const onSide = tip.x === r.x || tip.x === r.x + r.width;
        return onSide ? tip.y === next.y && next.x !== tip.x && (next.x < r.x || next.x > r.x + r.width)
          : tip.x === next.x && (next.y < r.y || next.y > r.y + r.height);
      };
      const n = pts.length;
      assert.ok(headOn(pts[0], pts[1], rects.get('a')), `saída: ${JSON.stringify(pts)}`);
      assert.ok(headOn(pts[n - 1], pts[n - 2], rects.get('b')), `chegada: ${JSON.stringify(pts)}`);
    });
  }

  // Obstáculo a 4 px da face do alvo: o stub de 8 px cai dentro dele e não
  // há rota que desvie E chegue perpendicular. Desviar vence: antes, a
  // correção de perpendicularidade devolvia a reta pelo obstáculo.
  test('orthogonal: obstacle hugging the target face still forces a detour', () => {
    const ir = mkIr(
      [node('a'), node('b'), node('blocker')],
      [edge('e1', 'a', 'b')],
    );
    const resolver = resolverOf(ir);
    const blocker = { x: 150, y: -50, width: 46, height: 100 };
    const rects = new Map([
      ['a', { x: -40, y: -20, width: 40, height: 40 }],
      ['b', { x: 200, y: -20, width: 40, height: 40 }],
      ['blocker', blocker],
    ]);
    const re = { kind: 'orthogonal', points: [{ x: 0, y: 0 }, { x: 200, y: 0 }],
                 sourceAnchor: { x: 0, y: 0 }, targetAnchor: { x: 200, y: 0 } };
    const pts = applyObstacleRouting(ir, new Map([['e1', re]]), rects, resolver,
      { nodePad: 0, orthogonal: true }).get('e1').points;
    assert.ok(pts.length > 2, `edge must detour: ${JSON.stringify(pts)}`);
    for (let i = 0; i + 1 < pts.length; i++) {
      assert.ok(!segHitsRect(pts[i], pts[i + 1], blocker), `segment ${i} crosses the blocker: ${JSON.stringify(pts)}`);
      const aligned = Math.abs(pts[i].x - pts[i + 1].x) < 1e-6 || Math.abs(pts[i].y - pts[i + 1].y) < 1e-6;
      assert.ok(aligned, `segment ${i} is not axis-aligned`);
    }
  });

  test('curved edge keeps its Bezier when the detour stays straight', () => {
    const ir = mkIr(
      [node('a'), node('b'), node('c')],
      [edge('e1', 'a', 'b')],
    );
    const resolver = resolverOf(ir);
    // Obstacle's top border lies on the straight anchor line: it "hits" the
    // segment, but A* may run along the border, so the path stays straight.
    const rects = new Map([['c', { x: 80, y: 0, width: 40, height: 50 }]]);
    const re = { kind: 'curve',
                 points: [{ x: 0, y: 0 }, { x: 60, y: 20 }, { x: 140, y: 20 }, { x: 200, y: 0 }],
                 sourceAnchor: { x: 0, y: 0 }, targetAnchor: { x: 200, y: 0 } };
    const out = applyObstacleRouting(ir, new Map([['e1', re]]), rects, resolver, { nodePad: 0 });
    assert.equal(out.get('e1'), re, 'curve must not collapse to a straight line');
  });

  test('a label-sharing node off the straight path triggers no reroute', () => {
    const ir = mkIr(
      [node('a'), node('b'), node('far')],
      [edge('e1', 'a', 'b')],
    );
    const resolver = resolverOf(ir);
    const rects = new Map([['far', { x: 40, y: 200, width: 40, height: 40 }]]);
    const re = { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }],
                 sourceAnchor: { x: 0, y: 0 }, targetAnchor: { x: 200, y: 0 } };
    const out = applyObstacleRouting(ir, new Map([['e1', re]]), rects, resolver, { nodePad: 12 });
    assert.equal(out.get('e1'), re, 'clear straight path must be left untouched');
  });
});

// Interior de um retângulo atravessado por algum trecho (amostrado).
function pathEntersInterior(points, r) {
  for (let i = 0; i + 1 < points.length; i++) {
    const p = points[i], q = points[i + 1];
    for (let k = 0; k <= 40; k++) {
      const t = k / 40, x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t;
      if (x > r.x + 1e-6 && x < r.x + r.width - 1e-6 && y > r.y + 1e-6 && y < r.y + r.height - 1e-6) return true;
    }
  }
  return false;
}

describe('hananRoute — qualidade da rota', () => {
  test('com muitos obstáculos (caminho sob demanda), a rota não entra em obstáculo distante do segmento', () => {
    // Parede W no meio força a volta por y = ±300; F1 e F2 ficam fora da
    // margem inicial (|y| > 120) mas em cima dessas voltas: precisam entrar
    // nas rodadas seguintes.
    const W = { x: 480, y: -300, width: 40, height: 600 };
    const F1 = { x: 200, y: -330, width: 60, height: 50 };
    const F2 = { x: 700, y: 280, width: 60, height: 50 };
    const filler = Array.from({ length: 12 }, (_, i) => ({ x: 3000 + i * 100, y: 3000, width: 20, height: 20 }));
    const obs = [W, F1, F2, ...filler];
    const path = hananRoute({ x: 0, y: 0 }, { x: 1000, y: 0 }, obs);
    assert.ok(path, 'há rota');
    assert.deepEqual(path[0], { x: 0, y: 0 });
    assert.deepEqual(path[path.length - 1], { x: 1000, y: 0 });
    for (const o of obs) assert.equal(pathEntersInterior(path, o), false, `atravessa ${JSON.stringify(o)}`);
  });

  test('entre rotas de mesmo comprimento, prefere a de menos dobras', () => {
    // Obstáculo longe só para criar linhas extras na grade (x = 40, 60).
    const path = hananRoute({ x: 0, y: 0 }, { x: 100, y: 100 }, [{ x: 40, y: 300, width: 20, height: 20 }]);
    assert.equal(path.length, 3, `uma dobra só: ${JSON.stringify(path)}`);
  });

  test('a rota tem o comprimento mínimo (contorna pelo lado mais curto)', () => {
    // Bloco assimétrico: contornar por cima custa 2·20, por baixo 2·100.
    const path = hananRoute({ x: 0, y: 0 }, { x: 200, y: 0 }, [{ x: 80, y: -20, width: 40, height: 120 }]);
    let len = 0;
    for (let i = 0; i + 1 < path.length; i++) len += Math.abs(path[i + 1].x - path[i].x) + Math.abs(path[i + 1].y - path[i].y);
    assert.equal(len, 200 + 2 * 20);
  });
});

describe('applyObstacleRouting — só desvia do que está NO segmento', () => {
  test('o desvio mantém nodePad de folga em todos os lados do nó', () => {
    // Bloco deslocado para cima: a volta mais curta é por baixo (borda y = 20).
    const ir = mkIr(
      [node('a'), node('b'), node('blk')],
      [edge('e1', 'a', 'b')],
    );
    const blk = { x: 80, y: -80, width: 40, height: 100 };
    const re = { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }],
                 sourceAnchor: { x: 0, y: 0 }, targetAnchor: { x: 200, y: 0 } };
    const out = applyObstacleRouting(ir, new Map([['e1', re]]), new Map([['blk', blk]]), resolverOf(ir), { nodePad: 15 });
    const pts = out.get('e1').points;
    const grown = { x: blk.x - 15, y: blk.y - 15, width: blk.width + 30, height: blk.height + 30 };
    assert.equal(pathEntersInterior(pts, grown), false, `rota dentro da folga: ${JSON.stringify(pts)}`);
    assert.ok(pts.some((p) => p.y === 35), `passa por baixo a 15 px: ${JSON.stringify(pts)}`);
  });

  test('nó colinear além da ponta de destino não provoca desvio', () => {
    const ir = mkIr(
      [node('a'), node('b'), node('beyond')],
      [edge('e1', 'a', 'b')],
    );
    const resolver = resolverOf(ir);
    const rects = new Map([['beyond', { x: 300, y: -20, width: 40, height: 40 }]]);
    const re = { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }],
                 sourceAnchor: { x: 0, y: 0 }, targetAnchor: { x: 200, y: 0 } };
    const out = applyObstacleRouting(ir, new Map([['e1', re]]), rects, resolver, { nodePad: 12 });
    assert.equal(out.get('e1'), re);
  });
});

describe('padrão do app (avoidAllNodes): aresta desvia de nó que não é ponta', () => {
  // Três nós alinhados, sem nenhuma layer: a — m — b, aresta a–b.
  const ir = mkIr([node('a'), node('m'), node('b')], [edge('e', 'a', 'b')]);
  const rects = new Map([
    ['a', { x: 0, y: 0, width: 140, height: 48 }],
    ['m', { x: 200, y: 0, width: 140, height: 48 }],
    ['b', { x: 400, y: 0, width: 140, height: 48 }],
  ]);
  const re = { points: [{ x: 140, y: 24 }, { x: 400, y: 24 }],
               sourceAnchor: { x: 140, y: 24 }, targetAnchor: { x: 400, y: 24 } };
  const run = (orthogonal) => applyObstacleRouting(ir, new Map([['e', re]]), rects,
    resolverOf(ir), { orthogonal }).get('e').points;

  test('reto/curvo: a rota contorna m, com a folga padrão de 1,5 linha', () => {
    const pts = run(false);
    assert.ok(pts.length > 2);
    const m = rects.get('m');
    assert.equal(pathEntersInterior(pts, m), false, JSON.stringify(pts));
    const grown = { x: m.x - 24, y: m.y - 24, width: m.width + 48, height: m.height + 48 };
    assert.equal(pathEntersInterior(pts, grown), false, `folga < 24: ${JSON.stringify(pts)}`);
  });

  test('ortogonal: a rota contorna m', () => {
    const pts = run(true);
    assert.equal(pathEntersInterior(pts, rects.get('m')), false, JSON.stringify(pts));
  });

  test('sem avoidAllNodes (collision.avoidNodes: false), a aresta não desvia', () => {
    const out = applyObstacleRouting(ir, new Map([['e', re]]), rects, buildCollisionResolver(ir, { avoidAllNodes: false }), {});
    assert.equal(out.get('e'), re);
  });
});

// Referência independente: Dijkstra simples (O(V²)) sobre a mesma grade de
// Hanan, com trecho bloqueado quando o ponto médio cai no interior de um
// obstáculo. A grade de Hanan contém uma rota retilínea ótima.
function optimalLength(S, T, obstacles) {
  const xs = [...new Set([S.x, T.x, ...obstacles.flatMap((o) => [o.x, o.x + o.width])])].sort((a, b) => a - b);
  const ys = [...new Set([S.y, T.y, ...obstacles.flatMap((o) => [o.y, o.y + o.height])])].sort((a, b) => a - b);
  const inside = (x, y) => obstacles.some((o) => x > o.x && x < o.x + o.width && y > o.y && y < o.y + o.height);
  const nx = xs.length, V = nx * ys.length;
  const dist = new Array(V).fill(Infinity), done = new Array(V).fill(false);
  dist[ys.indexOf(S.y) * nx + xs.indexOf(S.x)] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < V; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) return Infinity;
    done[u] = true;
    const ux = u % nx, uy = Math.floor(u / nx);
    if (xs[ux] === T.x && ys[uy] === T.y) return dist[u];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const vx = ux + dx, vy = uy + dy;
      if (vx < 0 || vx >= nx || vy < 0 || vy >= ys.length) continue;
      if (inside((xs[ux] + xs[vx]) / 2, (ys[uy] + ys[vy]) / 2)) continue;
      const v = vy * nx + vx;
      const nd = dist[u] + Math.abs(xs[vx] - xs[ux]) + Math.abs(ys[vy] - ys[uy]);
      if (nd < dist[v]) dist[v] = nd;
    }
  }
}

describe('hananRoute — rota ótima em cenas aleatórias', () => {
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  test('40 cenas de 10 obstáculos: comprimento igual ao ótimo e nenhum obstáculo atravessado', () => {
    const S = { x: 0, y: 0 }, T = { x: 1000, y: 0 };
    let routed = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const r = rng(seed);
      const obs = Array.from({ length: 10 }, () => ({
        x: Math.round(r() * 900) + 50, y: Math.round(r() * 600) - 300,
        width: 20 + Math.round(r() * 120), height: 20 + Math.round(r() * 200),
      }));
      const path = hananRoute(S, T, obs);
      const opt = optimalLength(S, T, obs);
      if (opt === Infinity) { assert.equal(path, null, `seed ${seed}: sem rota possível`); continue; }
      assert.ok(path, `seed ${seed}: rota existe (ótimo ${opt})`);
      routed++;
      let len = 0;
      for (let i = 0; i + 1 < path.length; i++) len += Math.abs(path[i + 1].x - path[i].x) + Math.abs(path[i + 1].y - path[i].y);
      assert.equal(len, opt, `seed ${seed}: comprimento ${len}, ótimo ${opt}`);
      for (const o of obs) assert.equal(pathEntersInterior(path, o), false, `seed ${seed}: atravessa ${JSON.stringify(o)}`);
    }
    assert.ok(routed >= 30, `cenas com rota: ${routed}`);
  });
});
