// Application boot: instantiate singletons, wire them, kick the first
// render. `main.js` is a thin loader that calls this.

import { installConsoleBuffer } from './console-buffer.js';
installConsoleBuffer();
import { createStore } from '../store.js';
import { createEditor } from '../editor.js';
import { VERSION } from '../version.js';
import { createRenderer } from '../renderer/index.js';
import { createViewport } from '../viewport.js';
import { createStructuredConfigEditor } from '../controls/config-editor.js';
import { createLayerControl } from '../controls/layers.js';
import { createDrillControl } from '../controls/drill.js';
import { createContextMenu } from '../ui/context-menu.js';
import { createActionFab } from '../ui/action-fab.js';
import { createUndoBar } from '../ui/undo-bar.js';

import { createPipeline } from './pipeline.js';
import { EXAMPLES } from '../dsl/examples.js';
import { completeConfig, editConfig } from '../dsl/config.js';
import { createGestures } from './gestures.js';
import { createOpener } from './open-file.js';
import { createWiring } from './wiring.js';
import { installTextMeasurer } from './text-measurer.js';

const $ = (sel, root = document) => root.querySelector(sel);

export async function boot() {
  // Antes do primeiro parse: o tamanho automático dos nós usa a fonte real.
  installTextMeasurer();
  const store = createStore();
  exposeForTests(store);

  const svg = $('#canvas');
  const renderer = createRenderer(svg);
  const viewport = createViewport();

  const editor = createEditor($('#editor'), { onChange: (text) => store.setDSL(text), highlight: true });
  editor.setValue(store.state.dsl);

  const configEditor = createEditor($('#config-editor'), { onChange: (text) => store.setConfig(text), highlight: true });
  configEditor.setValue(store.state.config);

  // Troca uma chave da config, no texto e no que o app usa.
  const changeConfig = (path, value) => {
    const text = editConfig(store.state.config, path, value);
    configEditor.setValue(text);
    store.setConfig(text);
  };
  const structuredConfig = createStructuredConfigEditor($('#config-form'), { onChange: changeConfig });
  // Ao sair do texto, as chaves que faltam voltam com o padrão (spec
  // configuracao); enquanto se digita, nada muda sob o cursor.
  $('#config-editor').addEventListener('blur', () => {
    configEditor.flush();
    const text = completeConfig(store.state.config);
    if (text === store.state.config) return;
    configEditor.setValue(text);
    store.setConfig(text);
  });

  const layerControl = createLayerControl($('#layer-chips'), (_visible, hidden) => {
    // hidden is the source of truth — it may include the synthetic
    // UNTAGGED sentinel for nodes without any `layers=` attribute.
    store.setHiddenLayers(Array.from(hidden));
  });
  const drillControl = createDrillControl($('#drill-chips'), (id) => store.setFocusedContainer(id));

  // Per-node action callbacks — shared by the right-click context menu
  // (desktop) and the action FAB (touch). Single source of truth.
  const nodeActions = {
    onDrill: (id) => store.setFocusedContainer(id),
    onToggleCollapse: (id) => store.toggleCollapsed(id),
    onClearSelection: () => store.setSelected(null),
  };

  const pipeline = createPipeline({
    store, viewport, renderer,
    structuredConfig,
    layerControl, drillControl,
    errorsEl: $('#errors'),
    breadcrumbEl: $('#breadcrumb'),
    locationEl: $('#view-location'),
    svg,
  });
  // Context menu and FAB read `pipeline.state.currentIR` via a getter
  // callback — avoids the chicken-and-egg of "pipeline needs FAB, FAB
  // needs pipeline.state".
  const getNode = (id) => pipeline.state.currentIR?.nodes.find(n => n.id === id);
  createContextMenu($('#context-menu'), svg, getNode, nodeActions);
  const actionFab = createActionFab($('#action-fab'), nodeActions);
  exposePipelineForTests(pipeline);

  const dom = {
    routerSelect: $('#router-select'),
    themeSelect: $('#theme-select'),
    editorToggle: $('#editor-toggle'),
    editorEl: $('#editor'),
    configPane: $('#config-pane'),
    configEditorEl: $('#config-editor'),
    configForm: $('#config-form'),
    cfgModeForm: $('#cfg-mode-form'),
    cfgModeText: $('#cfg-mode-text'),
    tabDsl: $('#tab-dsl'),
    tabConfig: $('#tab-config'),
    splitEl: $('.split'),
    splitter: $('#splitter'),
    fitBtn: $('#fit'),
    debugExportBtn: $('#debug-export-btn'),
    openBtn: $('#open-btn'),
    saveBtn: $('#save-btn'),
    openFile: $('#open-file'),
    openDialog: $('#open-dialog'),
    debugCheckbox: $('#debug-bbox-checkbox'),
    debugChips: $('#debug-chips'),
    zoomIn: $('#zoom-in'),
    zoomOut: $('#zoom-out'),
    zoomRead: $('#zoom-read'),
  };

  const gestures = createGestures({
    svg, viewport, store, pipeline,
    // quem escreve num campo (DSL, Config, valor do painel) não mexe na câmera
    isTyping: () => !!document.activeElement?.matches('textarea, select, [contenteditable], input:not([type="checkbox"])'),
  });

  const editors = { dsl: editor, config: configEditor };
  const opener = createOpener({
    store, pipeline, viewport, editors,
    bar: createUndoBar($('#undo-bar')),
    frame: () => frameNewScene(viewport, gestures),
  });
  const wiring = createWiring({ store, dom, editors, pipeline, gestures, changeConfig, opener });

  // Initial structured-config sync now that the pipeline can populate it.
  pipeline.refreshStructuredConfig();

  // Surface the build version (commit hash on deploy, "dev" locally).
  const versionLabel = $('#version-label');
  if (versionLabel) versionLabel.textContent = VERSION ? `v ${VERSION}` : '';

  wiring.bind();
  gestures.bind();
  pipeline.bindStoreSubscriber({
    applyUI: wiring.applyUI,
    onSelectionChange: (s) => {
      const node = s.selectedNodeId
        ? (pipeline.state.currentIR?.nodes.find(n => n.id === s.selectedNodeId) || null)
        : null;
      actionFab.render(node, s.viewState.focusedContainer);
    },
  });

  await pipeline.rerender();
  frameNewScene(viewport, gestures);
}

// Defer fit-to-view past the first paint so bounds reflect real
// node positions, not the seed circle. O motor é vivo: reenquadra uma
// vez quando o layout assenta, se o usuário não mexeu no zoom/pan.
function frameNewScene(viewport, gestures) {
  setTimeout(() => {
    gestures.fitToView();
    refitOnFirstSettle(viewport, gestures);
  }, 50);
}

function refitOnFirstSettle(viewport, gestures) {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  const root = document.documentElement;
  const fitted = { x: viewport.x, y: viewport.y, zoom: viewport.zoom };
  const untouched = () => viewport.x === fitted.x && viewport.y === fitted.y && viewport.zoom === fitted.zoom;
  const done = () => { if (untouched()) gestures.fitToView(); };
  if (root.dataset.layout === 'settled') { done(); return; }
  const obs = new MutationObserver(() => {
    if (root.dataset.layout !== 'settled') return;
    obs.disconnect();
    done();
  });
  obs.observe(root, { attributes: true, attributeFilter: ['data-layout'] });
}

function exposeForTests(store) {
  if (typeof window === 'undefined') return;
  // E2E drives state changes without racing the canvas (live sim
  // moves nodes between boundingBox reads).
  window.__store__ = store;
  // Expose example bundle so geometry-invariant tests can iterate
  // every shipped example without duplicating their DSL text.
  window.__examples__ = EXAMPLES;
}

// Pipeline introspection for E2E. Wired here once the pipeline exists.
export function exposePipelineForTests(pipeline) {
  if (typeof window === 'undefined') return;
  Object.defineProperty(window, '__currentIR__', {
    get: () => pipeline.state.currentIR, configurable: true,
  });
  Object.defineProperty(window, '__currentLayout__', {
    get: () => pipeline.state.currentLayout, configurable: true,
  });
}
