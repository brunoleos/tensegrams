// Abrir um arquivo e desfazer (spec persistencia-e-arquivos), com a store de verdade e um
// motor de mentira, que só anota de onde partiu.
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installLocalStorage } from '../dom-mock.js';
import { completeConfig } from '../../src/dsl/config.js';

installLocalStorage();
const { createStore } = await import('../../src/store.js');
const { createOpener } = await import('../../src/app/open-file.js');

const DSL = 'connections:\n  - [x, y]\n', SCENE = { seedPositions: new Map([['a', { x: 1, y: 2 }]]) };
let store, starts, framed, bar, editors, viewport, opener;
beforeEach(() => {
  localStorage.clear();
  store = createStore(); starts = []; framed = 0; viewport = { x: 5, y: 6, zoom: 2 };
  bar = { title: null, undo: null, show(title, undo) { this.title = title; this.undo = undo; }, hide() { this.title = this.undo = null; } };
  editors = Object.fromEntries(['dsl', 'config'].map((k) => [k, { text: store.state[k], flush() {}, setValue(t) { this.text = t; } }]));
  const pipeline = { scene: () => SCENE, rearrange(change, from) { change(); starts.push(from); return Promise.resolve(); }, paint() {} };
  opener = createOpener({ store, pipeline, viewport, editors, bar, frame: () => { framed++; viewport.zoom = 1; } });
});

describe('abrir', () => {
  test('troca o texto e o editor, parte do zero, enquadra e oferece «Desfazer»', async () => {
    await opener.open('dsl', DSL, 'Pedido');
    assert.deepEqual([store.state.dsl, editors.dsl.text, starts, framed, bar.title], [DSL, DSL, [null], 1, 'Pedido']);
  });
  test('um diagrama começa fora de qualquer container e com as camadas de visão ligadas', async () => {
    store.setFocusedContainer('caixa'); store.setHiddenLayers(['extra']); store.toggleCollapsed('caixa'); store.setSelected('a');
    await opener.open('dsl', DSL, 'x');
    assert.deepEqual([store.state.viewState, store.state.collapsedContainers, store.state.selectedNodeId], [{ hiddenLayers: [], focusedContainer: null }, [], null]);
  });
  test('uma config entra completa, e a vista do diagrama continua', async () => {
    store.setHiddenLayers(['extra']);
    await opener.open('config', 'router: { mode: curved }\n', 'Curvo');
    assert.equal(store.state.config, completeConfig('router: { mode: curved }\n'));
    assert.match(store.state.config, /nodePad: 1\.5 \* line/);
    assert.deepEqual(store.state.viewState.hiddenLayers, ['extra']);
  });
  test('texto e vista mudam num aviso só', async () => {
    let calls = 0;
    store.subscribe(() => calls++);
    await opener.open('dsl', DSL, 'x');
    assert.equal(calls, 1);
  });
});

describe('desfazer', () => {
  test('devolve o texto, a vista, o arranjo e a câmera', async () => {
    const was = store.state.dsl;
    store.setFocusedContainer('caixa'); store.setHiddenLayers(['extra']); store.toggleCollapsed('caixa');
    await opener.open('dsl', DSL, 'x');
    await bar.undo();
    assert.deepEqual([store.state.dsl, editors.dsl.text, store.state.viewState, store.state.collapsedContainers], [was, was, { focusedContainer: 'caixa', hiddenLayers: ['extra'] }, ['caixa']]);
    assert.equal(starts[1], SCENE);
    assert.deepEqual(viewport, { x: 5, y: 6, zoom: 2 });
    assert.equal(bar.title, null);
  });
  test('some quando o texto aberto é editado; mexer na outra aba, não', async () => {
    await opener.open('dsl', DSL, 'x');
    store.setConfig('live: { damping: 0.5 }\n'); store.setHiddenLayers(['extra']);
    assert.equal(bar.title, 'x');
    store.setDSL(`${DSL}z: {}\n`);
    assert.equal(bar.title, null);
  });
  test('abrindo dois seguidos, volta ao primeiro', async () => {
    await opener.open('dsl', DSL, 'um');
    await opener.open('dsl', 'connections:\n  - [p, q]\n', 'dois');
    await bar.undo();
    assert.equal(store.state.dsl, DSL);
  });
});
