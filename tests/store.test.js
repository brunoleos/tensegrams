import { test, describe, beforeEach } from 'node:test';
import { CONFIG_TEXT } from '../src/dsl/config-default.js';
import { parseConfig, DEFAULT_CONFIG } from '../src/dsl/config.js';
import assert from 'node:assert/strict';
import { installLocalStorage } from './dom-mock.js';

installLocalStorage();
const { createStore } = await import('../src/store.js');
const { EXAMPLES } = await import('../src/dsl/examples.js');

beforeEach(() => { globalThis.localStorage.clear(); });

describe('store — defaults', () => {
  test('initial state has DSL and default ids', () => {
    const s = createStore();
    assert.ok(s.state.dsl.length > 0);
    assert.equal(s.state.layoutId, undefined, 'há um motor só; não há escolha de layout');
    assert.equal(s.state.routerId, 'orthogonal');
  });

  test('default DSL é EXAMPLES.quad (fixture canônica)', () => {
    const s = createStore();
    assert.equal(s.state.dsl, EXAMPLES.quad);
  });
});

describe('store — mutations notify subscribers', () => {
  test('setDSL emits and persists', () => {
    const s = createStore();
    let calls = 0;
    s.subscribe(() => calls++);
    s.setDSL('a: A');
    assert.equal(calls, 1);
    assert.equal(s.state.dsl, 'a: A');
    assert.ok(localStorage.getItem('tensegrams:dsl-v2'));
  });

  test('no emit when value unchanged', () => {
    const s = createStore();
    let calls = 0;
    s.subscribe(() => calls++);
    s.setDSL(s.state.dsl);
    assert.equal(calls, 0);
  });

  test('setRouter updates state', () => {
    const s = createStore();
    s.setRouter('straight');
    assert.equal(s.state.routerId, 'straight');
  });

  test('estado salvo com `options` (nunca escrito pelo app) abre sem ele', () => {
    localStorage.setItem('tensegrams:dsl-v2', JSON.stringify({ dsl: 'a: A', options: { live: { damping: 0.1 } } }));
    const s = createStore();
    assert.equal(s.state.dsl, 'a: A');
    assert.equal(s.state.options, undefined);
  });

  test('setHiddenLayers stores a copy', () => {
    const s = createStore();
    const arr = ['x', 'y'];
    s.setHiddenLayers(arr);
    arr.push('z');
    assert.deepEqual(s.state.viewState.hiddenLayers, ['x', 'y']);
  });

  test('setFocusedContainer stores id and null', () => {
    const s = createStore();
    s.setFocusedContainer('outer');
    assert.equal(s.state.viewState.focusedContainer, 'outer');
    s.setFocusedContainer(null);
    assert.equal(s.state.viewState.focusedContainer, null);
  });
});

describe('store — ui (theme / drawer)', () => {
  test('defaults to dark theme and expanded editor', () => {
    const s = createStore();
    assert.equal(s.state.ui.theme, 'dark');
    assert.equal(s.state.ui.editorState, 'expanded');
  });

  test('setTheme updates state and persists', () => {
    const s = createStore();
    let calls = 0;
    s.subscribe(() => calls++);
    s.setTheme('light');
    assert.equal(s.state.ui.theme, 'light');
    assert.equal(calls, 1);
  });

  test('setTheme is a no-op when value unchanged', () => {
    const s = createStore();
    let calls = 0;
    s.subscribe(() => calls++);
    s.setTheme(s.state.ui.theme);
    assert.equal(calls, 0);
  });

  test('setEditorState toggles drawer state', () => {
    const s = createStore();
    s.setEditorState('collapsed');
    assert.equal(s.state.ui.editorState, 'collapsed');
    s.setEditorState('expanded');
    assert.equal(s.state.ui.editorState, 'expanded');
  });

  test('ui state survives reload', () => {
    const s1 = createStore();
    s1.setTheme('sepia');
    s1.setEditorState('collapsed');
    const s2 = createStore();
    assert.equal(s2.state.ui.theme, 'sepia');
    assert.equal(s2.state.ui.editorState, 'collapsed');
  });

  test('setActiveTab toggles between dsl and config', () => {
    const s = createStore();
    assert.equal(s.state.ui.activeTab, 'dsl');
    s.setActiveTab('config');
    assert.equal(s.state.ui.activeTab, 'config');
    s.setActiveTab('dsl');
    assert.equal(s.state.ui.activeTab, 'dsl');
  });

  test('setEditorWidth / setEditorHeight persist sizes', () => {
    const s = createStore();
    s.setEditorWidth(420);
    s.setEditorHeight(320);
    assert.equal(s.state.ui.editorWidth, 420);
    assert.equal(s.state.ui.editorHeight, 320);
    const s2 = createStore();
    assert.equal(s2.state.ui.editorWidth, 420);
    assert.equal(s2.state.ui.editorHeight, 320);
  });

  test('setEditorWidth rejects non-finite values', () => {
    localStorage.clear();
    const s = createStore();
    s.setEditorWidth(NaN);
    s.setEditorWidth(Infinity);
    assert.equal(s.state.ui.editorWidth, 360);
  });

  test('mutating one store instance does not poison defaults', () => {
    localStorage.clear();
    const s1 = createStore();
    s1.setEditorWidth(999);
    localStorage.clear();
    const s2 = createStore();
    assert.equal(s2.state.ui.editorWidth, 360);
  });

  test('setConfig stores config text and emits', () => {
    const s = createStore();
    let calls = 0;
    s.subscribe(() => calls++);
    s.setConfig('{"live":{}}');
    assert.equal(s.state.config, '{"live":{}}');
    assert.equal(calls, 1);
  });
});

describe('store — persistence', () => {
  test('reloads from storage', () => {
    const s1 = createStore();
    s1.setDSL('persistent: P');
    s1.setRouter('straight');

    const s2 = createStore();
    assert.equal(s2.state.dsl, 'persistent: P');
    assert.equal(s2.state.routerId, 'straight');
  });

  test('estado salvo com layout custom/off abre sem layoutId (spec persistencia-e-arquivos)', () => {
    localStorage.setItem('tensegrams:dsl-v2', JSON.stringify({ dsl: 'a: A', layoutId: 'custom', routerId: 'curved' }));
    const s = createStore();
    assert.equal(s.state.layoutId, undefined);
    assert.equal(s.state.dsl, 'a: A');
    assert.equal(s.state.routerId, 'curved');
  });

  test('a config nasce completa, e a salva pela metade é completada (spec configuracao)', () => {
    assert.equal(createStore().state.config, CONFIG_TEXT);
    localStorage.setItem('tensegrams:dsl-v2', JSON.stringify({ dsl: 'a: A', config: 'live:\n  damping: 0.5\n' }));
    const s = createStore();
    assert.equal(s.state.dsl, 'a: A');
    assert.match(s.state.config, /^live:\n  damping: 0\.5\n/);
    assert.deepEqual(parseConfig(s.state.config).options, { ...DEFAULT_CONFIG, live: { ...DEFAULT_CONFIG.live, damping: 0.5 } });
  });

  test('survives malformed storage', () => {
    // Na chave ATUAL (antes o teste escrevia na legada, que é apagada sem
    // ser lida, e o JSON.parse nunca rodava).
    localStorage.setItem('tensegrams:dsl-v2', 'not json');
    const s = createStore();
    assert.equal(s.state.dsl, EXAMPLES.quad);
    assert.equal(s.state.ui.theme, 'dark');
  });

  test('blob salvo sem dsl de texto é ignorado (defaults)', () => {
    localStorage.setItem('tensegrams:dsl-v2', JSON.stringify({ routerId: 'curved', ui: { theme: 'sepia' } }));
    const s = createStore();
    assert.equal(s.state.dsl, EXAMPLES.quad);
    assert.equal(s.state.routerId, 'orthogonal');
    assert.equal(s.state.ui.theme, 'dark');
  });

  test('blob parcial: o que foi salvo volta e o que falta vem do default (spec persistencia-e-arquivos)', () => {
    localStorage.setItem('tensegrams:dsl-v2', JSON.stringify({
      dsl: 'a: A',
      options: { foo: 1 },
      viewState: { hiddenLayers: ['x'] },
      ui: { theme: 'sepia', activeTab: 'config' },
    }));
    const s = createStore();
    assert.equal('options' in s.state, false, 'options saiu do store; blob antigo não o reintroduz');
    assert.deepEqual(s.state.viewState, { hiddenLayers: ['x'], focusedContainer: null });
    assert.equal(s.state.ui.theme, 'sepia');
    assert.equal(s.state.ui.activeTab, 'config');
    assert.equal(s.state.ui.editorWidth, 360, 'default de ui preenchido');
    assert.equal(s.state.ui.configMode, 'form');
  });

  test('viewState e aba ativa sobrevivem ao reload', () => {
    const s1 = createStore();
    s1.setHiddenLayers(['infra']);
    s1.setFocusedContainer('backend');
    s1.setActiveTab('config');
    const s2 = createStore();
    assert.deepEqual(s2.state.viewState, { hiddenLayers: ['infra'], focusedContainer: 'backend' });
    assert.equal(s2.state.ui.activeTab, 'config');
  });

  test('no boot, blobs legados são apagados (spec persistencia-e-arquivos)', () => {
    for (const k of ['tensegrams:dsl-v1', 'whiteboard:dsl-v2', 'whiteboard:dsl-v1']) localStorage.setItem(k, 'x');
    createStore();
    for (const k of ['tensegrams:dsl-v1', 'whiteboard:dsl-v2', 'whiteboard:dsl-v1']) {
      assert.equal(localStorage.getItem(k), null, `${k} ficou`);
    }
  });
});

describe('store — unsubscribe', () => {
  test('unsubscribe stops notifications', () => {
    const s = createStore();
    let calls = 0;
    const off = s.subscribe(() => calls++);
    s.setDSL('a: A');
    off();
    s.setDSL('b: B');
    assert.equal(calls, 1);
  });
});
