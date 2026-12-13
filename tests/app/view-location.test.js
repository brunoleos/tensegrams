// Onde a câmera está (ESPECIFICACAO P9: zoom sem porcentagem).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { locate, locationText, minScale, frameBounds, selectionFrame } from '../../src/app/view-location.js';

const ir = {
  nodes: [
    { id: 'fora', label: 'Fora', parent: null },
    { id: 'dados', label: 'Dados', parent: null },
    { id: 'db', label: 'DB', parent: 'dados' },
    { id: 'interno', label: 'Núcleo\ninterno', parent: 'dados' },
    { id: 'i1', label: 'I1', parent: 'interno' },
    { id: 'vazio', label: 'Recolhido', parent: null },
  ],
};
const layout = {
  positions: new Map(),
  containers: new Map([
    ['dados', { x: 0, y: 0, width: 400, height: 300 }],
    ['interno', { x: 100, y: 100, width: 100, height: 80 }],
    ['vazio', { x: 1000, y: 0, width: 400, height: 300 }],
  ]),
  scales: new Map([['fora', 1], ['dados', 1], ['db', 0.5], ['interno', 0.5], ['i1', 0.1], ['vazio', 1]]),
};
const size = { width: 800, height: 600 };
// câmera com o ponto (wx, wy) no centro da tela
const cam = (wx, wy, zoom) => ({ zoom, x: size.width / 2 - wx * zoom, y: size.height / 2 - wy * zoom });

describe('locate — o lugar é o caminho de containers que dominam a tela', () => {
  test('cena inteira: caminho vazio, escala 1', () => {
    assert.deepEqual(locate(ir, layout, cam(200, 150, 0.5), size), { path: [], scale: 1 });
  });

  test('container ocupa a tela: é o lugar, na escala do conteúdo dele', () => {
    assert.deepEqual(locate(ir, layout, cam(50, 50, 1.5), size), { path: ['dados'], scale: 0.5 });
  });

  test('dois níveis para dentro: o caminho desce enquanto o container domina', () => {
    assert.deepEqual(locate(ir, layout, cam(150, 140, 6), size), { path: ['dados', 'interno'], scale: 0.1 });
  });

  test('centro da tela fora do container: não é o lugar, por maior que ele esteja', () => {
    assert.deepEqual(locate(ir, layout, cam(-50, 150, 4), size).path, []);
  });

  test('container na tela mas pequeno (menos de 60% dela): ainda é a cena inteira', () => {
    // 400 × 0,9 = 360 < 480 e 300 × 0,9 = 270 < 360
    assert.deepEqual(locate(ir, layout, cam(200, 150, 0.9), size).path, []);
    // basta uma das dimensões: 300 × 1,25 = 375 ≥ 360
    assert.deepEqual(locate(ir, layout, cam(200, 150, 1.25), size).path, ['dados']);
  });

  test('container sem filhos na IR (recolhido) não é lugar', () => {
    assert.deepEqual(locate(ir, layout, cam(1200, 150, 2), size).path, []);
  });

  test('sem layout ou sem câmera: cena inteira', () => {
    assert.deepEqual(locate(ir, null, cam(0, 0, 1), size), { path: [], scale: 1 });
    assert.deepEqual(locate(null, layout, cam(0, 0, 1), size), { path: [], scale: 1 });
  });
});

describe('locationText e minScale', () => {
  test('rótulos do caminho, de fora para dentro; quebra de linha vira espaço', () => {
    assert.equal(locationText(ir, []), 'Tudo');
    assert.equal(locationText(ir, ['dados', 'interno']), 'Dados › Núcleo interno');
  });
  test('minScale: a menor escala desenhada; 1 sem escala aninhada', () => {
    assert.equal(minScale(layout), 0.1);
    assert.equal(minScale({ scales: null }), 1);
    assert.equal(minScale(null), 1);
  });
});

describe('frameBounds — o que "Ajustar" enquadra', () => {
  const bounds = { x: 0, y: 0, width: 100, height: 100 };
  test('polígono desenhado entra pela caixa dos vértices', () => {
    const regions = [{ zone: { type: 'polygon', points: [[-50, 10], [80, 300], [20, 40]] } }];
    assert.deepEqual(frameBounds({ bounds, regions }), { x: -50, y: 0, width: 150, height: 300 });
  });
  test('sem regiões desenhadas: os nós', () => {
    assert.deepEqual(frameBounds({ bounds }), bounds);
    assert.deepEqual(frameBounds({ bounds, regions: [] }), bounds);
  });
  test('regiões finitas entram; a reta (infinita) não', () => {
    const regions = [
      { zone: { type: 'ring', x: 50, y: 50, r0: 100, r1: 200 } },
      { zone: { type: 'rect', x: 300, y: -20, w: 50, h: 10 } },
      { zone: { type: 'segment', ax: -400, ay: 0, bx: -400, by: 90 } },
      { zone: { type: 'line', ax: 0, ay: 9999, bx: 1, by: 9999 } },
      { zone: { type: 'circle', x: 0, y: 300, r: 10 } },
      { zone: { type: 'point', x: 10, y: -260 } },
    ];
    assert.deepEqual(frameBounds({ bounds, regions }), { x: -400, y: -260, width: 750, height: 570 });
  });
  test('anel: conta a borda de fora', () => {
    const regions = [{ zone: { type: 'ring', x: 50, y: 50, r0: 100, r1: 200 } }];
    assert.deepEqual(frameBounds({ bounds, regions }), { x: -150, y: -150, width: 400, height: 400 });
  });
  test('sem bounds válidos: devolve como veio', () => {
    assert.equal(frameBounds(null), null);
    assert.deepEqual(frameBounds({ bounds: { x: 0, y: 0, width: 0, height: 0 } }), { x: 0, y: 0, width: 0, height: 0 });
  });
});

describe('selectionFrame — Ajustar com seleção (P11)', () => {
  const lay = { ...layout, positions: new Map([['db', { x: 20, y: 30, width: 70, height: 24 }]]) };
  test('nó: o retângulo dele, na escala em que ele vive', () => {
    assert.deepEqual(selectionFrame(lay, ir, 'db'), { rect: { x: 20, y: 30, width: 70, height: 24 }, scale: 0.5 });
  });
  test('container: o retângulo dele, na escala do conteúdo (a menor entre os filhos)', () => {
    assert.deepEqual(selectionFrame(lay, ir, 'dados'), { rect: { x: 0, y: 0, width: 400, height: 300 }, scale: 0.5 });
    assert.equal(selectionFrame(lay, ir, 'interno').scale, 0.1);
  });
  test('container recolhido (sem filhos na IR): a escala dele', () => {
    assert.equal(selectionFrame(lay, ir, 'vazio').scale, 1);
  });
  test('sem seleção, ou seleção fora da cena: null (Ajustar enquadra tudo)', () => {
    assert.equal(selectionFrame(lay, ir, null), null);
    assert.equal(selectionFrame(lay, ir, 'sumiu'), null);
    assert.equal(selectionFrame(null, ir, 'db'), null);
  });
  test('sem escalas (motor plano): escala 1', () => {
    assert.equal(selectionFrame({ positions: lay.positions }, ir, 'db').scale, 1);
  });
});

