import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { installDOM, makeSVG } from '../dom-mock.js';

installDOM();
const { renderEdges, roundedD } = await import('../../src/renderer/edges.js');

function makeG() {
  const svg = makeSVG();
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  svg.appendChild(g);
  return g;
}

describe('renderEdges', () => {
  test('thickness declarado vira espessura inline; sem ele volta ao tema (P8)', () => {
    const g = makeG();
    const routed = new Map([['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sourceAnchor: {}, targetAnchor: {} }]]);
    renderEdges(g, { edges: [{ id: 'e1', source: 'a', target: 'b', label: '', layers: [], thickness: 4 }] }, routed);
    const path = g.children[0].querySelector('path.edge-path');
    assert.equal(path.style.strokeWidth, '4');
    renderEdges(g, { edges: [{ id: 'e1', source: 'a', target: 'b', label: '', layers: [] }] }, routed);
    assert.ok(!path.style.strokeWidth);
  });

  test('creates a path for each edge', () => {
    const g = makeG();
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: '', layers: [] }] };
    const routed = new Map([
      ['e1', {
        points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
        sourceAnchor: { x: 0, y: 0 }, targetAnchor: { x: 100, y: 0 },
      }],
    ]);
    renderEdges(g, ir, routed);
    assert.equal(g.children.length, 1);
    const path = g.children[0].querySelector('path');
    assert.match(path.getAttribute('d'), /^M\s*0\s*0\s*L\s*100\s*0/);
  });

  test('emits a Bezier d for curve kind', () => {
    const g = makeG();
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: '', layers: [] }] };
    const routed = new Map([
      ['e1', {
        kind: 'curve',
        points: [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 60, y: 100 }, { x: 100, y: 100 }],
        sourceAnchor: {}, targetAnchor: {},
      }],
    ]);
    renderEdges(g, ir, routed);
    const d = g.children[0].querySelector('path').getAttribute('d');
    // Exato: os 4 pontos do roteador, na ordem (antes só conferia um "C").
    assert.equal(d, 'M 0 0 C 40 0, 60 100, 100 100');
  });

  test('shows/hides label based on edge.label', () => {
    const g = makeG();
    const irNoLabel = { edges: [{ id: 'e1', source: 'a', target: 'b', label: '', layers: [] }] };
    const irWithLabel = { edges: [{ id: 'e1', source: 'a', target: 'b', label: 'hello', layers: [] }] };
    const routed = new Map([
      ['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, irNoLabel, routed);
    assert.equal(g.children[0].querySelector('.edge-label').style.display, 'none');
    renderEdges(g, irWithLabel, routed);
    assert.notEqual(g.children[0].querySelector('.edge-label').style.display, 'none');
  });

  test('mask de occlusion: path tem mask=url(#…) e <mask> contém fill branco + occlusion preto', () => {
    const g = makeG();
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: 'AB', layers: [] }] };
    const routed = new Map([
      ['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, ir, routed);
    const edge = g.children[0];
    const path = edge.querySelector('path.edge-path');
    assert.match(path.getAttribute('mask') || '', /^url\(#edge-mask-/);
    const mask = edge.querySelector('mask.edge-mask');
    assert.ok(mask, '<mask> deve existir');
    const fill = mask.querySelector('rect.edge-mask-fill');
    const occlusion = mask.querySelector('rect.edge-label-occlusion');
    assert.equal(fill.getAttribute('fill'), 'white');
    assert.equal(occlusion.getAttribute('fill'), 'black');
  });

  test('occlusion rect é dimensionado pelo bbox do label + padding', () => {
    const g = makeG();
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: 'AB', layers: [] }] };
    const routed = new Map([
      ['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, ir, routed);
    const occlusion = g.children[0].querySelector('rect.edge-label-occlusion');
    // padX=4 padY=1, bbox.width = "AB".length * 7 = 14, height = 14
    assert.equal(Number(occlusion.getAttribute('width')),  14 + 8);
    assert.equal(Number(occlusion.getAttribute('height')), 14 + 2);
    assert.notEqual(occlusion.style.display, 'none');
  });

  test('mask cobre o BBox dos pontos da edge + padding', () => {
    const g = makeG();
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: 'X', layers: [] }] };
    const routed = new Map([
      ['e1', { points: [{ x: 10, y: 20 }, { x: 110, y: 80 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, ir, routed);
    const mask = g.children[0].querySelector('mask.edge-mask');
    // pad = 8 no sizeMask: cobre 10..110 → -8..118 em x, 20..80 → 12..88 em y
    assert.equal(Number(mask.getAttribute('x')), -8 + 10);
    assert.equal(Number(mask.getAttribute('y')), -8 + 20);
    assert.equal(Number(mask.getAttribute('width')),  100 + 16);
    assert.equal(Number(mask.getAttribute('height')), 60 + 16);
    assert.equal(mask.getAttribute('maskUnits'), 'userSpaceOnUse');
  });

  test('occlusion é escondida quando label vazio (mask vira pass-through)', () => {
    const g = makeG();
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: '', layers: [] }] };
    const routed = new Map([
      ['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, ir, routed);
    const occlusion = g.children[0].querySelector('rect.edge-label-occlusion');
    assert.equal(occlusion.style.display, 'none');
  });

  test('mask id é derivado do edge.id e referenciado pelo path', () => {
    // edge.id "e:a|b" tem caracteres não-CSS-safe; o mask id deve
    // sobreviver a esse formato (id SVG aceita; url() resolve).
    const g = makeG();
    const ir = { edges: [{ id: 'e:a|b', source: 'a', target: 'b', label: 'X', layers: [] }] };
    const routed = new Map([
      ['e:a|b', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, ir, routed);
    const edge = g.children[0];
    const mask = edge.querySelector('mask.edge-mask');
    const path = edge.querySelector('path.edge-path');
    const id = mask.getAttribute('id');
    assert.equal(id, 'edge-mask-e:a|b');
    assert.equal(path.getAttribute('mask'), `url(#${id})`);
  });

  test('re-render com label diferente atualiza occlusion (sem vazar dimensões antigas)', () => {
    const g = makeG();
    const ir1 = { edges: [{ id: 'e1', source: 'a', target: 'b', label: 'X', layers: [] }] };
    const ir2 = { edges: [{ id: 'e1', source: 'a', target: 'b', label: 'XXXXX', layers: [] }] };
    const routed = new Map([
      ['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, ir1, routed);
    const occlusion = g.children[0].querySelector('rect.edge-label-occlusion');
    const w1 = Number(occlusion.getAttribute('width'));
    renderEdges(g, ir2, routed);
    const w2 = Number(occlusion.getAttribute('width'));
    // "X" = 7px, "XXXXX" = 35px → bbox.width muda → occlusion.width muda.
    assert.ok(w2 > w1, `occlusion width deve crescer (w1=${w1} w2=${w2})`);
  });

  test('o texto é medido uma vez, e o recorte o acompanha em cada quadro e escala', () => {
    const g = makeG();
    const ir = { edges: [{ id: 'e', source: 'a', target: 'b', layers: [], label: 'abc' }] };
    const at = (x, y) => new Map([['e', { kind: 'line', points: [{ x, y }, { x: x + 100, y }] }]]);
    renderEdges(g, ir, at(0, 50));
    const label = g.children[0].querySelector('text.edge-label');
    const occlusion = g.children[0].querySelector('rect.edge-label-occlusion');
    // Como no navegador: a caixa sai da âncora e do tamanho da fonte.
    let measured = 0;
    label.getBBox = function () {
      measured += 1;
      const k = this.style.fontSize ? parseFloat(this.style.fontSize) / 11 : 1;
      return { x: Number(this.getAttribute('x')) - 10 * k, y: Number(this.getAttribute('y')) - 11 * k, width: 20 * k, height: 14 * k };
    };
    const box = () => ['x', 'y', 'width', 'height'].map((a) => Number(occlusion.getAttribute(a)));
    ir.edges[0].label = 'outro';
    renderEdges(g, ir, at(0, 50), { zoom: 0.1 });
    assert.equal(measured, 0, 'texto escondido, longe demais, não se mede');
    renderEdges(g, ir, at(0, 50));
    assert.deepEqual(box(), [50 - 10 - 4, 46 - 11 - 1, 28, 16]);
    renderEdges(g, ir, at(300, 80));
    assert.deepEqual(box(), [350 - 10 - 4, 76 - 11 - 1, 28, 16]);
    renderEdges(g, ir, at(300, 80), { scaleOf: () => 0.5 });
    assert.deepEqual(box(), [350 - 5 - 4, 78 - 5.5 - 1, 18, 9]);
    assert.equal(measured, 1);
  });

  test('re-render com points diferentes atualiza dimensões do mask', () => {
    const g = makeG();
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: 'X', layers: [] }] };
    const r1 = new Map([
      ['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    const r2 = new Map([
      ['e1', { points: [{ x: 0, y: 0 }, { x: 300, y: 200 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, ir, r1);
    const mask = g.children[0].querySelector('mask.edge-mask');
    const w1 = Number(mask.getAttribute('width'));
    const h1 = Number(mask.getAttribute('height'));
    renderEdges(g, ir, r2);
    const w2 = Number(mask.getAttribute('width'));
    const h2 = Number(mask.getAttribute('height'));
    assert.ok(w2 > w1 && h2 > h1, `mask deve crescer (w:${w1}→${w2}, h:${h1}→${h2})`);
  });

  test('label volta a aparecer após edge passar por estado label="" (occlusion re-mostrada)', () => {
    const g = makeG();
    const ir1 = { edges: [{ id: 'e1', source: 'a', target: 'b', label: 'AB', layers: [] }] };
    const ir2 = { edges: [{ id: 'e1', source: 'a', target: 'b', label: '',   layers: [] }] };
    const ir3 = { edges: [{ id: 'e1', source: 'a', target: 'b', label: 'CD', layers: [] }] };
    const routed = new Map([
      ['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, ir1, routed);
    const occlusion = g.children[0].querySelector('rect.edge-label-occlusion');
    renderEdges(g, ir2, routed);
    assert.equal(occlusion.style.display, 'none');
    renderEdges(g, ir3, routed);
    assert.notEqual(occlusion.style.display, 'none');
  });

  test('mask fill e mask cobrem mesma região (fill subindo a mask = pass-through correto)', () => {
    const g = makeG();
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: 'X', layers: [] }] };
    const routed = new Map([
      ['e1', { points: [{ x: 5, y: 10 }, { x: 95, y: 60 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, ir, routed);
    const mask = g.children[0].querySelector('mask.edge-mask');
    const fill = g.children[0].querySelector('rect.edge-mask-fill');
    for (const a of ['x', 'y', 'width', 'height']) {
      assert.equal(mask.getAttribute(a), fill.getAttribute(a),
        `mask.${a} deve igualar fill.${a}`);
    }
  });

  test('reaps disappeared edges', () => {
    const g = makeG();
    const routed = new Map([
      ['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, { edges: [{ id: 'e1', source: 'a', target: 'b', label: '', layers: [] }] }, routed);
    renderEdges(g, { edges: [] }, new Map());
    assert.equal(g.children.length, 0);
  });

  test('startStyle/endStyle map to marker-start / marker-end', () => {
    const g = makeG();
    const ir = { edges: [{
      id: 'e1', source: 'a', target: 'b', label: '', layers: [],
      startStyle: 'crowfoot', endStyle: 'filledArrow',
    }] };
    const routed = new Map([
      ['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, ir, routed);
    const path = g.children[0].querySelector('path');
    assert.match(path.getAttribute('marker-start'), /crowfoot/);
    assert.match(path.getAttribute('marker-end'),   /filledArrow/);
  });

  test('startStyle="none" omits marker-start attribute', () => {
    const g = makeG();
    const ir = { edges: [{
      id: 'e1', source: 'a', target: 'b', label: '', layers: [],
      startStyle: 'none', endStyle: 'filledArrow',
    }] };
    const routed = new Map([
      ['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, ir, routed);
    const path = g.children[0].querySelector('path');
    assert.equal(path.getAttribute('marker-start'), null);
    assert.match(path.getAttribute('marker-end'), /filledArrow/);
  });
});

describe('roundedD — cantos arredondados', () => {
  test('cada vértice interno vira um arco Q com o raio pedido', () => {
    const d = roundedD([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], 10);
    assert.equal(d, 'M 0 0 L 90 0 Q 100 0, 100 10 L 100 100');
  });
  test('o raio é limitado à metade dos trechos vizinhos', () => {
    const d = roundedD([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 100 }], 40);
    assert.equal(d, 'M 0 0 L 5 0 Q 10 0, 10 5 L 10 100');
  });
});


describe('roundedD — geometria do canto', () => {
  test('canto não reto: entrada e saída a r do vértice, cada uma no seu trecho', () => {
    // trecho 1: 100 px em x; trecho 2: (30, 40), 50 px. r = 10.
    const d = roundedD([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 130, y: 40 }], 10);
    assert.equal(d, 'M 0 0 L 90 0 Q 100 0, 106 8 L 130 40');
  });
  test('ponto repetido não gera NaN (trecho de comprimento 0 vira canto vivo)', () => {
    const d = roundedD([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }], 10);
    assert.doesNotMatch(d, /NaN/);
    assert.match(d, /Q 100 0, 100 10/);
  });
});

describe('renderEdges — forma do d por tipo', () => {
  const render = (re, opts) => {
    const g = makeG();
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: '', layers: [] }] };
    renderEdges(g, ir, new Map([['e1', { sourceAnchor: {}, targetAnchor: {}, ...re }]]), opts);
    return g.children[0].querySelector('path').getAttribute('d');
  };
  const nums = (d) => d.match(/-?\d+(\.\d+)?(e-?\d+)?/g).map(Number);

  test('cornerRadius > 0 arredonda até uma polilinha de uma dobra só (3 pontos)', () => {
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    assert.equal(render({ points: pts }, { cornerRadius: 10 }), 'M 0 0 L 90 0 Q 100 0, 100 10 L 100 100');
    assert.equal(render({ points: pts }, {}), 'M 0 0 L 100 0 L 100 100', 'sem raio: canto vivo');
  });

  test('spline (desvio do curvo): passa por todos os pontos, sem quina (tangentes alinhadas)', () => {
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 120 }];
    const d = render({ kind: 'spline', points: pts });
    const segs = d.split('C').slice(1).map(nums); // [c1x, c1y, c2x, c2y, x, y]
    assert.equal(segs.length, 3);
    assert.deepEqual(nums(d.split('C')[0]), [0, 0]);
    segs.forEach((s, i) => assert.deepEqual([s[4], s[5]], [pts[i + 1].x, pts[i + 1].y], `segmento ${i} termina no ponto ${i + 1}`));
    for (let i = 0; i + 1 < segs.length; i++) {
      // em cada ponto interno: c2 do segmento que chega, o ponto e c1 do que
      // sai são colineares e em lados opostos (G1: a curva não faz quina).
      const p = pts[i + 1];
      const a = [p.x - segs[i][2], p.y - segs[i][3]], b = [segs[i + 1][0] - p.x, segs[i + 1][1] - p.y];
      const cross = a[0] * b[1] - a[1] * b[0], dot = a[0] * b[0] + a[1] * b[1];
      assert.ok(Math.abs(cross) < 1e-6 * Math.hypot(...a) * Math.hypot(...b) && dot > 0,
        `quina no ponto ${i + 1}: ${a} | ${b}`);
    }
  });

  // O caso do print (2026-12-08): desvio do curvo em volta de uma pilha de
  // nós, com um pé de 6 px antes da dobra. A Catmull-Rom uniforme jogava o
  // ponto de controle 29 px para o lado (gancho junto ao nó).
  const DETOUR = [{ x: 272, y: 710 }, { x: 272, y: 716 }, { x: 446, y: 716 }, { x: 446, y: 1173 }, { x: 272, y: 1173 }];
  const bezierAt = (p0, c1, c2, p1, t) => {
    const u = 1 - t;
    return { x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p1.x,
             y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p1.y };
  };
  const sample = (d) => {
    const segs = d.split('C').slice(1).map(nums);
    let prev = { x: nums(d.split('C')[0])[0], y: nums(d.split('C')[0])[1] };
    const out = [];
    for (const s of segs) {
      const c1 = { x: s[0], y: s[1] }, c2 = { x: s[2], y: s[3] }, e = { x: s[4], y: s[5] };
      for (let k = 0; k <= 40; k++) out.push(bezierAt(prev, c1, c2, e, k / 40));
      prev = e;
    }
    return out;
  };

  test('spline: sem gancho — a curva não sai para o lado oposto ao desvio', () => {
    const pts = sample(render({ kind: 'spline', points: DETOUR }));
    const minX = Math.min(...pts.map((p) => p.x));
    assert.ok(minX > 272 - 4, `a curva vai até x=${minX.toFixed(1)} (gancho à esquerda do nó)`);
  });

  test('máscara cobre a curva inteira, não só os pontos por onde ela passa', () => {
    const g = makeG();
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: '', layers: [] }] };
    renderEdges(g, ir, new Map([['e1', { kind: 'spline', points: DETOUR, sourceAnchor: {}, targetAnchor: {} }]]));
    const el = g.children[0];
    const m = el.querySelector('mask');
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((a) => Number(m.getAttribute(a)));
    for (const p of sample(el.querySelector('path').getAttribute('d'))) {
      assert.ok(p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h,
        `ponto (${p.x.toFixed(1)}, ${p.y.toFixed(1)}) fora da máscara [${x}, ${y}, ${w}, ${h}]`);
    }
  });
});
