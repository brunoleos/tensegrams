// Abrir um arquivo: troca o texto de uma aba, arruma a cena do zero e oferece «Desfazer»
// (spec persistencia-e-arquivos). Quem escolhe o arquivo é a lista (src/ui/open-dialog.js).
import { completeConfig } from '../dsl/config.js';

const FOLDERS = { dsl: 'diagramas', config: 'configs' };

async function get(path) {
  const r = await fetch(`./exemplos/${path}`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r;
}
// Os exemplos que o servidor oferece para uma aba: [{ file, title, about }].
export const listExamples = async (kind) => (await (await get('indice.json')).json())[FOLDERS[kind]];
export const readExample = async (kind, file) => (await get(`${FOLDERS[kind]}/${encodeURIComponent(file)}`)).text();

// `editors`: { dsl, config }; `bar`: a faixa do «Desfazer» (src/ui/undo-bar.js); `frame()`
// enquadra a cena nova, agora e quando ela assentar.
export function createOpener({ store, pipeline, viewport, editors, bar, frame }) {
  let undo = null;
  const forget = () => { undo = null; bar.hide(); };
  // Depois de editar o que abriu, desfazer apagaria a edição.
  store.subscribe((s) => { if (undo && s[undo.kind] !== undo.opened) forget(); });

  async function show(kind, state, scene) {
    const ready = pipeline.rearrange(() => store.load(state), scene);
    editors[kind].setValue(store.state[kind]);
    await ready;
  }

  async function open(kind, text, title) {
    editors[kind].flush(); // o que se digitou há um instante também volta
    const { viewState, collapsedContainers } = store.state;
    const view = { viewState: { ...viewState }, collapsedContainers: [...collapsedContainers] };
    const last = { kind, before: { [kind]: store.state[kind], ...view }, scene: pipeline.scene(), camera: { ...viewport } };
    // A config aberta pode ser parcial: o que falta entra com o padrão. Outro diagrama é
    // visto inteiro; com outra config, o diagrama é o mesmo, e a vista também.
    const opened = kind === 'config' ? completeConfig(text) : text;
    undo = null;
    await show(kind, { [kind]: opened, ...(kind === 'dsl' && { viewState: { hiddenLayers: [], focusedContainer: null }, collapsedContainers: [] }) }, null);
    undo = { ...last, opened };
    bar.show(title, back);
    frame();
  }

  async function back() {
    const { kind, before, scene, camera } = undo;
    forget();
    await show(kind, before, scene);
    Object.assign(viewport, camera);
    pipeline.paint();
  }

  return { open };
}
