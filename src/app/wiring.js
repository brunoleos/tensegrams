// UI wiring: listeners for selectors, toggles, tabs, chips,
// splitter, zoom buttons, and the `applyUI` reconciler that projects
// store state onto the DOM (theme, drawer, tab visibility, panel
// sizes). Knows about DOM ids; everything else is delegated.

import { MODES } from '../dsl/config-schema.js';
import { parseConfig } from '../dsl/config.js';
import { DEBUG_LAYERS } from '../renderer/debug.js';
import { exportDebugPack } from './debug-export.js';
import { downloadTextFile } from './download.js';
import { fileNameFor } from './file-info.js';
import { listExamples, readExample } from './open-file.js';
import { createOpenDialog } from '../ui/open-dialog.js';

const MODE_LABELS = { manhattan: 'Manhattan', straight: 'Reto', curved: 'Curvo' };

export function createWiring(deps) {
  const {
    store, dom, editors, pipeline, gestures, changeConfig, opener,
  } = deps;

  function showMode(state) {
    dom.routerSelect.value = parseConfig(state.config).options.router.mode;
  }

  function applyUI(state) {
    document.documentElement.dataset.theme = state.ui.theme;
    document.body.dataset.editorState = state.ui.editorState;
    if (dom.themeSelect.value !== state.ui.theme) dom.themeSelect.value = state.ui.theme;
    showMode(state);
    dom.editorToggle.setAttribute('aria-expanded', state.ui.editorState === 'expanded' ? 'true' : 'false');
    dom.editorToggle.textContent = state.ui.editorState === 'expanded' ? '▾' : '▸';

    const dsl = state.ui.activeTab !== 'config';
    dom.editorEl.hidden = !dsl;
    dom.configPane.hidden = dsl;
    dom.tabDsl.setAttribute('aria-selected', dsl ? 'true' : 'false');
    dom.tabConfig.setAttribute('aria-selected', dsl ? 'false' : 'true');

    // Config sub-mode (structured form vs. raw text).
    const formMode = state.ui.configMode !== 'text';
    dom.configForm.hidden = !formMode;
    dom.configEditorEl.hidden = formMode;
    dom.cfgModeForm.setAttribute('aria-pressed', formMode ? 'true' : 'false');
    dom.cfgModeText.setAttribute('aria-pressed', formMode ? 'false' : 'true');
    if (formMode) pipeline.refreshStructuredConfig();

    showDebug(state);

    dom.splitEl.style.setProperty('--editor-w', `${state.ui.editorWidth}px`);
    dom.splitEl.style.setProperty('--editor-h', `${state.ui.editorHeight}px`);
  }

  // «Debug» abre a fila de camadas; cada chip liga e desliga a sua.
  function showDebug(state) {
    if (!dom.debugCheckbox) return;
    dom.debugCheckbox.checked = state.debugOn;
    dom.debugChips.hidden = !state.debugOn;
    for (const chip of dom.debugChips.children) {
      const on = state.debugLayers.includes(chip.dataset.debug);
      chip.classList.toggle('on', on);
      chip.setAttribute('aria-pressed', String(on));
    }
  }

  function populateSelectors() {
    for (const [id, { label }] of Object.entries(DEBUG_LAYERS)) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.dataset.debug = id;
      chip.textContent = label;
      chip.addEventListener('click', () => {
        const now = store.state.debugLayers;
        store.setDebugLayers(now.includes(id) ? now.filter((x) => x !== id) : [...now, id]);
      });
      dom.debugChips?.appendChild(chip);
    }
    for (const id of MODES) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = MODE_LABELS[id];
      dom.routerSelect.appendChild(opt);
    }
    dom.themeSelect.value = store.state.ui.theme;
  }

  function bindControls() {
    // O seletor escreve na config: o modo é um padrão do desenho como os outros.
    dom.routerSelect.addEventListener('change', () => {
      changeConfig(['router', 'mode'], dom.routerSelect.value);
      showMode(store.state);
    });
    dom.themeSelect.addEventListener('change', () => store.setTheme(dom.themeSelect.value));

    dom.editorToggle.addEventListener('click', () => {
      const next = store.state.ui.editorState === 'collapsed' ? 'expanded' : 'collapsed';
      store.setEditorState(next);
    });

    dom.tabDsl.addEventListener('click', () => store.setActiveTab('dsl'));
    dom.tabConfig.addEventListener('click', () => store.setActiveTab('config'));
    dom.cfgModeForm.addEventListener('click', () => store.setConfigMode('form'));
    dom.cfgModeText.addEventListener('click', () => store.setConfigMode('text'));

    dom.fitBtn.addEventListener('click', gestures.fitToView);
    dom.zoomIn.addEventListener('click', () => gestures.centerZoom(1.25));
    dom.zoomOut.addEventListener('click', () => gestures.centerZoom(1 / 1.25));
    dom.zoomRead.addEventListener('click', gestures.readingSize);

    if (dom.debugCheckbox) dom.debugCheckbox.addEventListener('change', () => store.setDebug(dom.debugCheckbox.checked));

    if (dom.debugExportBtn) {
      dom.debugExportBtn.addEventListener('click', async () => {
        dom.debugExportBtn.disabled = true;
        try { await exportDebugPack(store); }
        finally { dom.debugExportBtn.disabled = false; }
      });
    }

    // Os dois botões agem na aba aberta.
    const active = () => (store.state.ui.activeTab === 'config' ? 'config' : 'dsl');
    dom.saveBtn.addEventListener('click', () => {
      const kind = active();
      // O texto da tela, e não o de antes da espera do editor.
      editors[kind].flush();
      downloadTextFile(fileNameFor(kind, store.state.dsl), store.state[kind], 'text/yaml');
    });
    const dialog = createOpenDialog(dom.openDialog, { list: listExamples, read: readExample, onOpen: opener.open, onDevice: () => dom.openFile.click() });
    dom.openBtn.addEventListener('click', () => dialog.open(active()));
    dom.openFile.addEventListener('change', async () => {
      const file = dom.openFile.files?.[0];
      if (!file) return;
      const text = await file.text();
      dom.openFile.value = ''; // o mesmo arquivo pode ser aberto de novo
      opener.open(active(), text, file.name);
    });
  }

  function bindSplitter() {
    const splitter = dom.splitter;
    const isMobile = () => window.matchMedia('(max-width: 760px)').matches;

    splitter.addEventListener('pointerdown', (ev) => {
      splitter.setPointerCapture(ev.pointerId);
      splitter.classList.add('active');
      const rect = dom.splitEl.getBoundingClientRect();

      const onMove = (e) => {
        if (e.pointerId !== ev.pointerId) return;
        if (isMobile()) {
          const fromBottom = rect.bottom - e.clientY;
          const h = Math.max(36, Math.min(rect.height - 80, fromBottom));
          dom.splitEl.style.setProperty('--editor-h', `${h}px`);
        } else {
          const w = Math.max(40, Math.min(rect.width - 200, e.clientX - rect.left));
          dom.splitEl.style.setProperty('--editor-w', `${w}px`);
        }
      };
      const onEnd = (e) => {
        if (e.pointerId !== ev.pointerId) return;
        splitter.removeEventListener('pointermove', onMove);
        splitter.removeEventListener('pointerup', onEnd);
        splitter.removeEventListener('pointercancel', onEnd);
        try { splitter.releasePointerCapture(ev.pointerId); } catch { /* capture unsupported */ }
        splitter.classList.remove('active');
        if (isMobile()) {
          const h = parseFloat(dom.splitEl.style.getPropertyValue('--editor-h')) || 280;
          store.setEditorHeight(h);
        } else {
          const w = parseFloat(dom.splitEl.style.getPropertyValue('--editor-w')) || 360;
          store.setEditorWidth(w);
        }
      };
      splitter.addEventListener('pointermove', onMove);
      splitter.addEventListener('pointerup', onEnd);
      splitter.addEventListener('pointercancel', onEnd);
      ev.preventDefault();
    });

    splitter.addEventListener('keydown', (ev) => {
      const step = ev.shiftKey ? 40 : 10;
      if (isMobile()) {
        if (ev.key === 'ArrowUp')   { store.setEditorHeight(store.state.ui.editorHeight + step); ev.preventDefault(); }
        if (ev.key === 'ArrowDown') { store.setEditorHeight(Math.max(36, store.state.ui.editorHeight - step)); ev.preventDefault(); }
      } else {
        if (ev.key === 'ArrowLeft')  { store.setEditorWidth(Math.max(40, store.state.ui.editorWidth - step)); ev.preventDefault(); }
        if (ev.key === 'ArrowRight') { store.setEditorWidth(store.state.ui.editorWidth + step); ev.preventDefault(); }
      }
    });
  }

  function bind() {
    populateSelectors();
    bindControls();
    bindSplitter();
    applyUI(store.state);
  }

  return { bind, applyUI };
}
