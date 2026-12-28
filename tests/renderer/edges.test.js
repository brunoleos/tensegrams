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

  test('curva: as cúbicas da rota, na ordem', () => {
    const g = makeG();
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: '', layers: [] }] };
    const routed = new Map([
      ['e1', {
        points: [{ x: 0, y: 0 }, { x: 100, y: 100 }],
        curve: [[{ x: 40, y: 0 }, { x: 60, y: 100 }, { x: 100, y: 100 }]],
        sourceAnchor: {}, targetAnchor: {},
      }],
    ]);
    renderEdges(g, ir, routed);
    const d = g.children[0].querySelector('path').getAttribute('d');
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

  test('o texto fica no centro da caixa que o motor lhe deu, e o recorte a cobre com folga', () => {
    const g = makeG();
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: 'AB', layers: [] }] };
    const routed = new Map([['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sourceAnchor: {}, targetAnchor: {} }]]);
    const box = { x: 40, y: 200, width: 20, height: 14 };
    renderEdges(g, ir, routed, { labels: new Map([['e1', box]]) });
    const text = g.children[0].querySelector('text.edge-label'), occlusion = g.children[0].querySelector('rect.edge-label-occlusion');
    const num = (el, ...keys) => keys.map((k) => Number(el.getAttribute(k)));
    assert.equal(num(text, 'x')[0], 50);
    assert.ok(num(text, 'y')[0] > 207 && num(text, 'y')[0] < 214, 'linha de base entre o centro e o pé da caixa');
    assert.deepEqual(num(occlusion, 'x', 'y', 'width', 'height'), [36, 199, 28, 16]);
    assert.notEqual(occlusion.style.display, 'none');
  });

  test('sem lugar dado pelo motor, o texto fica no meio da linha, na escala dela', () => {
    const g = makeG();
    const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: 'AB', layers: [] }] };
    const routed = new Map([['e1', { points: [{ x: 0, y: 50 }, { x: 100, y: 50 }], sourceAnchor: {}, targetAnchor: {} }]]);
    const size = (k) => {
      renderEdges(g, ir, routed, { scaleOf: () => k });
      const o = g.children[0].querySelector('rect.edge-label-occlusion'), [x, y, w, h] = ['x', 'y', 'width', 'height'].map((a) => Number(o.getAttribute(a)));
      assert.ok(Math.abs(x + w / 2 - 50) < 1e-9 && Math.abs(y + h / 2 - 50) < 1e-9, 'centrado no meio da linha');
      return [w, h];
    };
    const [w, h] = size(1);
    assert.deepEqual(size(0.5), [w / 2, h / 2]);
    assert.ok(w > 8 && h > 2);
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
    assert.ok(w2 > w1, `occlusion width deve crescer (w1=${w1} w2=${w2})`);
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

  test('o desenho de cada ponta vem da rota: marker-start e marker-end', () => {
    const g = makeG();
    const ir = { edges: [{
      id: 'e1', source: 'a', target: 'b', label: '', layers: [],
    }] };
    const routed = new Map([
      ['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], styles: { start: 'crowfoot', end: 'filledArrow' }, sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, ir, routed);
    const path = g.children[0].querySelector('path');
    assert.match(path.getAttribute('marker-start'), /crowfoot/);
    assert.match(path.getAttribute('marker-end'),   /filledArrow/);
  });

  test('none: sem marker', () => {
    const g = makeG();
    const ir = { edges: [{
      id: 'e1', source: 'a', target: 'b', label: '', layers: [],
    }] };
    const routed = new Map([
      ['e1', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], styles: { start: 'none', end: 'filledArrow' }, sourceAnchor: {}, targetAnchor: {} }],
    ]);
    renderEdges(g, ir, routed);
    const path = g.children[0].querySelector('path');
    assert.equal(path.getAttribute('marker-start'), null);
    assert.match(path.getAttribute('marker-end'), /filledArrow/);
  });
});

describe('roundedD — vértices arredondados', () => {
  test('cada vértice interno vira um arco do seu raio, tangente aos dois trechos', () => {
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
    assert.equal(roundedD(pts, [10, 20]).replace(/\d+\.\d+/g, (n) => +(+n).toFixed(6)), 'M 0 0 L 90 0 A 10 10 0 0 1 100 10 L 100 80 A 20 20 0 0 1 80 100 L 0 100');
  });
  test('raio 0 ou ausente: canto vivo', () => {
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    assert.equal(roundedD(pts, [0]), 'M 0 0 L 100 0 L 100 100');
    assert.equal(roundedD(pts, []), 'M 0 0 L 100 0 L 100 100');
  });
  test('vértice que não é reto: o arco começa a r · tan(giro / 2) dele, e gira para o lado certo', () => {
    // (3, 4) depois de (1, 0): giro de 53,13 graus à direita na tela; tan(giro / 2) = 0,5
    const d = roundedD([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 130, y: 40 }], [10]);
    const [, sx, , r, , , , sweep, ex, ey] = /L ([\d.]+) ([\d.]+) A ([\d.]+) ([\d.]+) (\d) (\d) (\d) ([\d.]+) ([\d.]+)/.exec(d);
    assert.equal(r, '10');
    assert.equal(sweep, '1');
    for (const [v, w] of [[sx, 95], [ex, 103], [ey, 4]]) assert.ok(Math.abs(v - w) < 1e-9, d);
    assert.match(roundedD([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: -50 }], [10]), /A 10 10 0 0 0 /);
  });
  test('ponto repetido não gera NaN', () => {
    assert.doesNotMatch(roundedD([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }], [10, 10]), /NaN/);
  });
});

test('a máscara cobre a curva inteira, não só os pontos por onde ela passa', () => {
  const g = makeG();
  const ir = { edges: [{ id: 'e1', source: 'a', target: 'b', label: '', layers: [] }] };
  const curve = [[{ x: 0, y: 90 }, { x: 200, y: 90 }, { x: 200, y: 0 }]];
  renderEdges(g, ir, new Map([['e1', { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }], curve, sourceAnchor: {}, targetAnchor: {} }]]));
  const m = g.children[0].querySelector('mask');
  const [y, h] = ['y', 'height'].map((a) => Number(m.getAttribute(a)));
  // o meio da curva desce a 3/4 dos pontos de controle
  assert.ok(y <= 0 && y + h >= 67.5, `máscara de ${y} a ${y + h}`);
});
