// Pontas das arestas (src/routing/endpoints.js; decisão do autor,
// 2026-12-15): contorno, ângulo de chegada, toco e colisor.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { placeEndpoints, endpointParams, ENDPOINT_DEFAULTS, ARROW_PER_THICKNESS } from '../../src/routing/endpoints.js';
import { perimeter } from '../../src/shapes/perimeter.js';
import { router as straight } from '../../src/routing/routers/straight.js';
import { router as orthogonal } from '../../src/routing/routers/orthogonal.js';
import { router as curved } from '../../src/routing/routers/curved.js';

const ROUTERS = { straight, orthogonal, curved };
const R = (x, y, w = 144, h = 48) => ({ x, y, width: w, height: h });
// raio padrão: metade da seta de uma aresta de espessura 1,5
const R0 = (ARROW_PER_THICKNESS * 1.5) / 2;

function run(routerId, nodes, rects, edges, routerOpts = {}) {
  const ir = { nodes, edges };
  const rm = new Map(Object.entries(rects));
  const routed = ROUTERS[routerId].route(ir, rm);
  return placeEndpoints(ir, routed, rm, { router: routerId, routerOpts });
}
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const seg = (p, q) => ({ x: q.x - p.x, y: q.y - p.y });
const unit = (v) => { const L = Math.hypot(v.x, v.y); return { x: v.x / L, y: v.y / L }; };

describe('perimeter', () => {
  test('retângulo: normais para fora, nearest, quinas nos 4 vértices', () => {
    const p = perimeter('rect', null, R(0, 0, 100, 50));
    assert.equal(p.length, 300);
    const eq = (a, b) => Object.keys(b).forEach((k) => assert.ok(Math.abs(a[k] - b[k]) < 1e-9, `${k}: ${a[k]} ≠ ${b[k]}`));
    eq(p.at(50), { x: 50, y: 0, nx: 0, ny: -1 });
    eq(p.at(125), { x: 100, y: 25, nx: 1, ny: 0 });
    assert.equal(p.nearest({ x: 130, y: 20 }), 120);
    assert.deepEqual(p.corners.map((c) => c.s), [0, 100, 150, 250]);
    assert.equal(p.cornerAt(100).x, 100);
    assert.equal(p.cornerAt(103), null);
  });
  test('losango: a normal da quina é o eixo dela', () => {
    const p = perimeter('diamond', null, R(0, 0, 200, 60));
    const axis = p.corners.map((c) => [c.x, c.y, Math.round(c.nx * 1e6) / 1e6 + 0, Math.round(c.ny * 1e6) / 1e6 + 0]);
    assert.deepEqual(axis.sort((a, b) => a[0] - b[0] || a[1] - b[1]), [[0, 30, -1, 0], [100, 0, 0, -1], [100, 60, 0, 1], [200, 30, 1, 0]]);
  });
  test('elipse: pontos no contorno e normal radial (círculo)', () => {
    const p = perimeter('circle', null, R(0, 0, 100, 100));
    for (const s of [0, p.length / 3, p.length / 2]) {
      const a = p.at(s);
      assert.ok(Math.abs(Math.hypot(a.x - 50, a.y - 50) - 50) < 0.1);
      const r = unit({ x: a.x - 50, y: a.y - 50 });
      assert.ok(r.x * a.nx + r.y * a.ny > 0.99, 'normal para fora');
    }
    assert.deepEqual(p.corners, [], 'círculo não tem quinas');
  });
});

describe('endpointParams — precedência', () => {
  test('ponta > roteador > comum > padrão', () => {
    assert.deepEqual(endpointParams({}, 'straight', null), ENDPOINT_DEFAULTS);
    const ro = { endpoints: { angle: 10, size: 2 }, straight: { endpoints: { angle: 20 } } };
    assert.deepEqual(endpointParams(ro, 'straight', { collide: false }), { collide: false, angle: 20, size: 2, mode: 'stub' });
    assert.deepEqual(endpointParams(ro, 'curved', { angle: 45 }), { collide: true, angle: 45, size: 2, mode: 'stub' });
    assert.equal(endpointParams(ro, 'straight', { angle: 5 }).angle, 5, 'a ponta vence o roteador na mesma chave');
  });
});

describe('placeEndpoints — reto', () => {
  const nodes = [{ id: 'a' }, { id: 'b' }];
  const e = [{ id: 'e', source: 'a', target: 'b' }];

  test('nós alinhados: reta só, perpendicular nas duas pontas', () => {
    const out = run('straight', nodes, { a: R(0, 0), b: R(300, 0) }, e).get('e');
    assert.deepEqual(out.points, [{ x: 144, y: 24 }, { x: 300, y: 24 }]);
  });

  test('a ponta desliza até a reta caber no ângulo (projeções que se cruzam)', () => {
    const out = run('straight', nodes, { a: R(0, 0), b: R(300, 30) }, e).get('e');
    assert.equal(out.points.length, 2, 'sem toco');
    assert.ok(near(out.points[0].y, out.points[1].y), 'reta horizontal: chega na normal');
    assert.ok(near(out.points[0].x, 144) && near(out.points[1].x, 300));
  });

  test('não cabe: toco na normal, do diâmetro do colisor, nas duas pontas', () => {
    const out = run('straight', nodes, { a: R(0, 0), b: R(300, 200) }, e).get('e');
    const p = out.points;
    assert.equal(p.length, 4);
    for (const [P, Q] of [[p[0], p[1]], [p[3], p[2]]]) {
      const L = Math.hypot(Q.x - P.x, Q.y - P.y);
      assert.ok(near(L, 2 * R0), `toco de ${L}`);
      const u = unit(seg(P, Q));
      assert.ok(near(Math.abs(u.x) + Math.abs(u.y), 1), `toco na normal (eixo): ${JSON.stringify(u)}`);
    }
  });

  test('angle: 90 aceita qualquer chegada: reta só', () => {
    const out = run('straight', nodes, { a: R(0, 0), b: R(300, 200) }, e, { endpoints: { angle: 90 } }).get('e');
    assert.equal(out.points.length, 2);
  });

  test('angle intermediário: toco desviado no máximo esse ângulo da normal', () => {
    const out = run('straight', nodes, { a: R(0, 0), b: R(300, 400) }, e, { straight: { endpoints: { angle: 30 } } }).get('e');
    const [P, Q] = out.points;
    const n = { x: 0, y: 1 }; // sai pela face de baixo de a
    const u = unit(seg(P, Q));
    const deg = (Math.acos(u.x * n.x + u.y * n.y) * 180) / Math.PI;
    assert.ok(deg <= 30 + 1e-6, `${deg}°`);
  });

  test('o colisor acompanha a espessura: o toco cresce com ela', () => {
    const thick = [{ id: 'e', source: 'a', target: 'b', thickness: 3 }];
    const p = run('straight', nodes, { a: R(0, 0), b: R(300, 200) }, thick).get('e').points;
    assert.ok(near(Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y), 2 * R0 * 2));
  });

  test('size é coeficiente do tamanho da ponta', () => {
    const p = run('straight', nodes, { a: R(0, 0), b: R(300, 200) }, e, { endpoints: { size: 2 } }).get('e').points;
    assert.ok(near(Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y), 4 * R0));
  });
});

describe('placeEndpoints — colisor', () => {
  const nodes = [{ id: 'a' }, { id: 'b' }];
  const two = [{ id: 'e1', source: 'a', target: 'b' }, { id: 'e2', source: 'a', target: 'b' }];
  const rects = { a: R(0, 0), b: R(300, 0) };

  for (const id of ['straight', 'orthogonal', 'curved']) {
    test(`${id}: duas arestas entre o mesmo par não ficam uma sobre a outra`, () => {
      const out = run(id, nodes, rects, two);
      for (const end of ['start', 'end']) {
        const c1 = out.get('e1').colliders.find((c) => c.end === end);
        const c2 = out.get('e2').colliders.find((c) => c.end === end);
        const d = Math.hypot(c1.x - c2.x, c1.y - c2.y);
        assert.ok(d >= c1.r + c2.r - 1e-6, `${end}: colisores a ${d}`);
      }
    });
  }

  test('collide: false — não desliza (as duas ficam no mesmo lugar)', () => {
    const out = run('straight', nodes, rects, two, { endpoints: { collide: false } });
    assert.deepEqual(out.get('e1').points, out.get('e2').points);
  });

  test('a ponta desliza para fora de um nó vizinho colado', () => {
    // c encosta no meio da face direita de a, bem onde a ponta pousaria
    const n3 = [...nodes, { id: 'c' }];
    const out = run('straight', n3, { a: R(0, 0), b: R(300, 0), c: R(146, 18, 20, 12) }, [{ id: 'e', source: 'a', target: 'b' }]);
    const c = out.get('e').colliders.find((k) => k.end === 'start');
    const rect = { x: 146, y: 18, width: 20, height: 12 };
    const x = Math.max(rect.x, Math.min(c.x, rect.x + rect.width)), y = Math.max(rect.y, Math.min(c.y, rect.y + rect.height));
    assert.ok(Math.hypot(c.x - x, c.y - y) >= c.r - 1e-6, 'colisor fora do vizinho');
  });

  test('a quina recebe ponta: a reta que passa por ela fica onde está', () => {
    const out = run('straight', nodes, { a: R(0, 0, 100, 100), b: R(200, 200, 100, 100) }, [{ id: 'e', source: 'a', target: 'b' }], { endpoints: { angle: 90 } });
    assert.deepEqual(out.get('e').points, [{ x: 100, y: 100 }, { x: 200, y: 200 }]);
  });
});

describe('placeEndpoints — formas e roteadores', () => {
  const nodes = [{ id: 'a' }, { id: 'd', shape: 'diamond' }];
  const rects = { a: R(0, 0), d: R(0, 200, 96, 96) };
  const e = [{ id: 'e', source: 'a', target: 'd' }];

  test('ortogonal num losango: a seta chega reta ao vértice', () => {
    const p = run('orthogonal', nodes, rects, e).get('e').points;
    assert.deepEqual(p[p.length - 1], { x: 48, y: 200 }, 'no vértice de cima');
    assert.ok(near(p[p.length - 2].x, 48), `de pé: ${JSON.stringify(p)}`);
    for (let i = 0; i < p.length - 1; i++) {
      assert.ok(near(p[i].x, p[i + 1].x) || near(p[i].y, p[i + 1].y), `trecho ${i} não ortogonal: ${JSON.stringify(p)}`);
    }
  });

  test('ortogonal: um desalinho menor que a seta não a tira do vértice nem a entorta', () => {
    for (const dx of [0.3, 2, -4]) {
      const p = run('orthogonal', nodes, { a: R(0, 0), d: R(24 + dx, 200, 96, 96) }, e).get('e').points;
      const [q, z] = p.slice(-2);
      assert.ok(near(z.x, 72 + dx, 0.5) && near(z.y, 200, 0.5) && near(q.x, z.x, 0.5), `${dx}: ${JSON.stringify(p)}`);
    }
  });

  test('ortogonal num losango bem achatado: o vértice de cima ainda é vértice', () => {
    const p = run('orthogonal', nodes, { a: R(100, 0), d: R(0, 200, 400, 60) }, e).get('e').points;
    const [q, z] = p.slice(-2);
    assert.ok(near(z.x, 200) && near(z.y, 200) && near(q.x, 200), JSON.stringify(p));
  });

  test('ortogonal, fora do vértice (modo stub): toco na normal do lado, o resto ortogonal', () => {
    const ir = { nodes, edges: e }, rm = new Map(Object.entries(rects));
    const routed = new Map([['e', { points: [{ x: 72, y: 48 }, { x: 72, y: 224 }] }]]);
    const p = placeEndpoints(ir, routed, rm, { router: 'orthogonal' }).get('e').points;
    const last = unit(seg(p[p.length - 2], p[p.length - 1]));
    assert.ok(near(Math.abs(last.x), Math.SQRT1_2, 1e-6) && near(Math.abs(last.y), Math.SQRT1_2, 1e-6), `toco diagonal: ${JSON.stringify(last)}`);
  });

  test('reto: um nó acima do losango, deslocado, liga-se ao vértice por uma vertical', () => {
    const p = run('straight', nodes, { a: R(0, 0), d: R(7, 200, 96, 96) }, e).get('e').points;
    assert.equal(p.length, 2, JSON.stringify(p));
    assert.ok(near(p[0].x, 55) && near(p[1].x, 55) && near(p[1].y, 200), JSON.stringify(p));
  });

  test('ortogonal, modo rigid: tudo ortogonal, a ponta segue a aresta', () => {
    const p = run('orthogonal', nodes, rects, e, { orthogonal: { endpoints: { mode: 'rigid' } } }).get('e').points;
    for (let i = 0; i < p.length - 1; i++) {
      assert.ok(near(p[i].x, p[i + 1].x) || near(p[i].y, p[i + 1].y), `trecho ${i} não ortogonal: ${JSON.stringify(p)}`);
    }
  });

  test('a ponta toca o contorno do círculo, não a caixa', () => {
    const n = [{ id: 'a' }, { id: 'c', shape: 'circle' }];
    const p = run('straight', n, { a: R(0, 0), c: R(0, 200, 96, 96) }, [{ id: 'e', source: 'a', target: 'c' }]).get('e').points;
    const P = p[p.length - 1];
    assert.ok(Math.abs(Math.hypot(P.x - 48, P.y - 248) - 48) < 0.2, JSON.stringify(P));
  });

  test('curvo num losango: a curva chega ao vértice pelo eixo dele', () => {
    const p = run('curved', nodes, rects, e).get('e').points;
    const u = unit(seg(p[3], p[2]));
    assert.ok(near(p[3].x, 48) && near(p[3].y, 200) && near(u.x, 0) && near(u.y, -1), JSON.stringify(p));
  });

  test('sobrescrita por ponta vale só naquela ponta', () => {
    const edges = [{ id: 'e', source: 'a', target: 'b', ends: { start: { angle: 90 }, end: {} } }];
    const p = run('straight', [{ id: 'a' }, { id: 'b' }], { a: R(0, 0), b: R(300, 200) }, edges).get('e').points;
    assert.equal(p.length, 3, 'só o fim ganha toco');
  });

  test('faces que se encaram só perto das quinas: a reta cabe ali, sem toco', () => {
    for (const by of [40, -40]) {
      const p = run('straight', [{ id: 'a' }, { id: 'b' }], { a: R(0, 0), b: R(244, by) }, [{ id: 'e', source: 'a', target: 'b' }]).get('e').points;
      assert.equal(p.length, 2, `b em y = ${by}: ${JSON.stringify(p)}`);
      assert.ok(near(p[0].y, p[1].y));
    }
  });

  test('ponta que o roteador pôs numa quina fica nela', () => {
    const ir = { nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ id: 'e', source: 'a', target: 'b' }] };
    const rm = new Map(Object.entries({ a: R(0, 0), b: R(300, 276) }));
    const routed = new Map([['e', { kind: 'curve', points: [{ x: 144, y: 0 }, { x: 200, y: 0 }, { x: 250, y: 300 }, { x: 300, y: 300 }] }]]);
    const p = placeEndpoints(ir, routed, rm, { router: 'curved', routerOpts: { endpoints: { collide: false } } }).get('e').points;
    assert.deepEqual(p[0], { x: 144, y: 0 });
  });

  test('ortogonal rigid: a ponta desliza só na própria face', () => {
    // quatro arestas saindo do mesmo ponto, perto da quina de baixo da face
    // direita: o espaço livre mais perto fica dobrando a quina, e rigid não
    // deixa ir para lá
    const edges = [1, 2, 3, 4].map((k) => ({ id: `e${k}`, source: 'a', target: 'b' }));
    const ir = { nodes: [{ id: 'a' }, { id: 'b' }], edges };
    const rm = new Map(Object.entries({ a: R(0, 0), b: R(300, 276) }));
    const routed = new Map(edges.map((e) => [e.id, { points: [{ x: 144, y: 40 }, { x: 200, y: 40 }, { x: 200, y: 300 }, { x: 300, y: 300 }] }]));
    const out = placeEndpoints(ir, routed, rm, { router: 'orthogonal', routerOpts: { orthogonal: { endpoints: { mode: 'rigid' } } } });
    for (const e of edges) assert.ok(near(out.get(e.id).points[0].x, 144, 1e-6), `${e.id}: ${JSON.stringify(out.get(e.id).points[0])}`);
  });

  test('a ponta no círculo fica onde a perna cruza o contorno, não na projeção da caixa', () => {
    // perna horizontal 18 acima do centro: cruza o círculo em y = 230
    const ir = { nodes: [{ id: 'a' }, { id: 'c', shape: 'circle' }], edges: [{ id: 'e', source: 'a', target: 'c' }] };
    const rm = new Map(Object.entries({ a: R(300, 206), c: R(0, 200, 96, 96) }));
    const routed = new Map([['e', { points: [{ x: 300, y: 230 }, { x: 96, y: 230 }] }]]);
    const p = placeEndpoints(ir, routed, rm, { router: 'straight', routerOpts: { endpoints: { angle: 90, collide: false } } }).get('e').points;
    assert.ok(Math.abs(p[p.length - 1].y - 230) < 0.3, JSON.stringify(p));
  });

  test('slide: false (quadro fora do orçamento): sem deslizar, fica o toco', () => {
    const ir = { nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ id: 'e1', source: 'a', target: 'b' }, { id: 'e2', source: 'a', target: 'b' }] };
    const rm = new Map(Object.entries({ a: R(0, 0), b: R(300, 20) }));
    const routed = straight.route(ir, rm);
    const out = placeEndpoints(ir, routed, rm, { router: 'straight', slide: false });
    const p1 = out.get('e1').points, p2 = out.get('e2').points;
    assert.equal(p1.length, 4, 'não desliza até caber: toco nas duas pontas');
    assert.ok(near(p1[0].x, p2[0].x) && near(p1[0].y, p2[0].y), 'colisores não deslizam');
    const full = placeEndpoints(ir, straight.route(ir, rm), rm, { router: 'straight' });
    assert.equal(full.get('e1').points.length, 2, 'com slide, a reta cabe');
  });

  test('nó sem área (escala aninhada funda): a ponta fica onde o roteador pôs', () => {
    const tiny = { x: 10, y: 10, width: 1e-12, height: 1e-12 };
    const p = run('straight', [{ id: 'a' }, { id: 't' }], { a: R(0, 0), t: tiny }, [{ id: 'e', source: 'a', target: 't' }]).get('e').points;
    const P = p[p.length - 1];
    assert.ok(Number.isFinite(P.x) && Number.isFinite(P.y), JSON.stringify(p));
  });

  test('laço não é mexido', () => {
    const ir = { nodes: [{ id: 'a' }], edges: [{ id: 'l', source: 'a', target: 'a' }] };
    const pts = [{ x: 144, y: 10 }, { x: 170, y: 10 }, { x: 170, y: -20 }, { x: 130, y: -20 }, { x: 130, y: 0 }];
    const out = placeEndpoints(ir, new Map([['l', { points: pts }]]), new Map([['a', R(0, 0)]]), { router: 'orthogonal' });
    assert.deepEqual(out.get('l').points, pts);
  });
});
