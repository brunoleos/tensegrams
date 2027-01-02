// Render pipeline: DSL → IR → projection → layout adapter → router →
// anchor clip → renderer. Owns the small set of "current X" handles
// that downstream listeners (gestures, etc.) need to read.
//
// State is owned by the closure — the only externally-visible state is
// exposed via `pipeline.state` getter (read-only snapshot of refs).
// Mutation happens through `rerender()` and `paint()`.

import { parse } from '../dsl/parser.js';
import { buildIR } from '../dsl/ir.js';
import { parseConfig, readRaw, DEFAULT_CONFIG } from '../dsl/config.js';
import { getLayoutAdapter } from '../layout/registry.js';
import { buildCollisionResolver } from '../layout/collision.js';
import { restartAlpha } from '../layout/restart-alpha.js';
import { applyLayerFilter, chipLayers } from '../layout/layer-filter.js';
import { applyCollapseFilter } from '../layout/collapse-filter.js';
import { projectIR, createBreadcrumb } from '../controls/abstraction.js';
import { topLevelContainers } from '../controls/drill.js';
import { conflictMessage } from '../layout/conflicts.js';
import { routeAll } from '../routing/route-all.js';
import { asksForRoom, createRooms } from '../layout/room.js';
import { locate, locationText } from './view-location.js';

export function createPipeline(deps) {
  const {
    store, viewport, renderer,
    structuredConfig,
    layerControl, drillControl,
    errorsEl, breadcrumbEl,
  } = deps;

  // Engine state. Updated by `rerender()`; read by gestures via the
  // `state` getter. No outside writer.
  let currentFullIR = null;
  let currentIR = null;
  let currentSession = null;
  // A sessão atual emitiu 'end' (repouso) e nada a reaqueceu desde então.
  let currentSessionAtRest = false;
  let currentLayout = null;
  let currentAdapter = null;
  let currentMergedOpts = null;

  // De onde parte o próximo recomeço, se não da sessão atual: { scene }, o que scene()
  // devolveu antes, ou null para arrumar do zero. E a conta dos recomeços.
  let next = null, turns = 0, rendering = Promise.resolve();

  // Subscriber bookkeeping.
  let lastGraphSig = '';
  let lastSelected = null, lastDebug = '';

  // null com o YAML quebrado: o painel pede para consertá-lo no texto.
  function refreshStructuredConfig() {
    structuredConfig.setValue(readRaw(store.state.config));
  }

  // Erros e avisos da descrição e da config da última leitura; os avisos de
  // conflito de regras (layout/conflicts.js) somam-se a eles quando o motor
  // assenta.
  let baseDiagnostics = { errors: [], warnings: [] };
  function showConflicts(session) {
    if (typeof session.conflicts !== 'function') return;
    const msgs = [...new Set(session.conflicts().map(conflictMessage))];
    showErrors(baseDiagnostics.errors, [...baseDiagnostics.warnings, ...msgs.map((msg) => ({ msg }))]);
  }

  // Barra de diagnóstico: erros (vermelho) e avisos (⚠), com a linha.
  function showErrors(errors, warnings = []) {
    const fmt = (e) => (e.line ? `L${e.line}: ` : '') + e.msg;
    const items = [...(errors || []).map(fmt), ...(warnings || []).map((w) => `⚠ ${fmt(w)}`)];
    errorsEl.classList.toggle('has-errors', !!(errors && errors.length));
    errorsEl.classList.toggle('has-warnings', !(errors && errors.length) && items.length > 0);
    errorsEl.textContent = items.join(' · ');
    errorsEl.title = items.join('\n');
  }

  // Lê a DSL sem nunca lançar. `fatal` = não deu para ler o YAML.
  function readDSL(text, config) {
    try {
      const ast = parse(text);
      if (ast.fatal) return { fatal: true, errors: ast.errors };
      return { fatal: false, ir: buildIR(ast, config) };
    } catch (err) {
      return { fatal: true, errors: [{ msg: `não foi possível ler a DSL: ${err && err.message ? err.message : err}` }] };
    }
  }

  // O arranjo da sessão atual, o bastante para outra partir dele.
  function scene() {
    const s = currentSession;
    if (!s) return null;
    // Com escala aninhada, as sementes são os retângulos LOCAIS de cada
    // nível (`session.seeds`), não os da tela. Um container vazio mora em `containers`,
    // e os outros corpos, em `positions`.
    const seedPositions = new Map(s.seeds || [...s.containers, ...s.positions]);
    return {
      seedPositions, atRest: currentSessionAtRest, alpha: s.alpha ?? 0,
      // Nós que o usuário fixou ao soltar continuam fixos depois da edição.
      userPins: s.userPins && s.userPins.size ? s.userPins : null,
      sceneCenter: s.sceneCenter || null, textSeeds: s.textSeeds || null, gaps: s.gaps || null, frames: s.frames || null,
    };
  }

  // Faz `change` (que mexe na store) e recomeça o motor a partir de `from`, um arranjo de
  // scene(), ou do zero. Recomeça mesmo que nada tenha mudado. Promise: sessão no ar.
  function rearrange(change, from = null) {
    next = { scene: from };
    change();
    if (next) rendering = rerender();
    return rendering;
  }

  async function rerender() {
    const from = next ? next.scene : scene();
    next = null;
    const configResult = parseConfig(store.state.config), config = configResult.options;
    const read = readDSL(store.state.dsl, config);
    // YAML ilegível no meio da digitação: mostra o erro e mantém a cena e a
    // sessão como estão (spec descricao). Sem cena ainda, desenha vazio.
    if (read.fatal && currentSession) {
      // A sessão segue andando: o aviso de conflito que vier ao assentar
      // não pode apagar o erro de leitura.
      baseDiagnostics = { errors: [...read.errors, ...configResult.errors], warnings: [] };
      showErrors(baseDiagnostics.errors);
      return;
    }
    const fullIR = read.fatal ? { ...buildIR(parse(''), config), errors: read.errors } : read.ir;
    currentFullIR = fullIR;
    baseDiagnostics = { errors: [...fullIR.errors, ...configResult.errors], warnings: [...fullIR.warnings, ...configResult.warnings] };
    showErrors(baseDiagnostics.errors, baseDiagnostics.warnings);

    const focused = store.state.viewState.focusedContainer;
    const projected = projectIR(fullIR, focused);

    // Drill-down chips: containers visible at the current focus, BEFORE
    // layer filtering — toggling a layer off shouldn't remove the chip
    // (otherwise users couldn't toggle it back on).
    drillControl.setContainers(topLevelContainers(projected));

    // Layer chips: from the projected (unfiltered) view so a layer
    // toggle doesn't make its own chip vanish. chipLayers appends a
    // synthetic UNTAGGED chip when the view mixes tagged and untagged
    // nodes (lets the user isolate tagged stuff without DSL edits).
    const hiddenSet = new Set(store.state.viewState.hiddenLayers);
    layerControl.setLayers(chipLayers(projected), hiddenSet);

    const layered = applyLayerFilter(projected, hiddenSet);
    const collapsedSet = new Set(store.state.collapsedContainers);
    const ir = applyCollapseFilter(layered, collapsedSet, config);
    currentIR = ir;

    // Garbage-collect a stale selection: if the selected node vanished
    // (drilled out of view, hidden, collapsed), clear it so the FAB
    // doesn't anchor to a ghost. Defer to next tick — `setSelected`
    // synchronously here would re-trigger the subscriber mid-render.
    const sel = store.state.selectedNodeId;
    if (sel && !ir.nodes.some(n => n.id === sel)) {
      queueMicrotask(() => store.setSelected(null));
    }

    createBreadcrumb(breadcrumbEl, fullIR, focused, (id) => {
      store.setFocusedContainer(id);
    });

    // The next session resumes from these positions instead of the default
    // seed. DSL/config edits then look like a smooth readjustment, not a
    // re-explosion.
    const { seedPositions = null, userPins = null, sceneCenter = null, textSeeds = null, gaps = null, frames = null } = from || {};
    // Calor do reinício: src/layout/restart-alpha.js.
    const seedAlpha = from ? restartAlpha({
      atRest: from.atRest,
      prevAlpha: from.alpha,
      prevIds: seedPositions.keys(),
      nextIds: new Set(ir.nodes.map((n) => n.id)),
      reflowKick: config.live.reflowKick,
    }) : 0;
    currentSession?.stop();
    const turn = ++turns;

    let adapter;
    try {
      adapter = await getLayoutAdapter();
    } catch (err) {
      showErrors([{ msg: String(err.message || err) }]);
      return;
    }

    // Outra mudança já pediu um recomeço mais novo.
    if (turn !== turns) return;

    const mergedOpts = { ...config };
    if (seedPositions && seedPositions.size) {
      mergedOpts.live = { ...(mergedOpts.live || {}), seedPositions, seedAlpha, textSeeds, gaps, frames };
      if (sceneCenter) mergedOpts.live.sceneCenter = sceneCenter;
    }
    if (userPins) mergedOpts.live = { ...(mergedOpts.live || {}), userPins };
    const session = adapter.start(ir, mergedOpts);
    // Ao montar o mundo, o motor também avisa: uma região sem onde se apoiar, por exemplo.
    if (fullIR.warnings.length + configResult.warnings.length > baseDiagnostics.warnings.length) {
      baseDiagnostics.warnings = [...fullIR.warnings, ...configResult.warnings];
      showErrors(baseDiagnostics.errors, baseDiagnostics.warnings);
    }
    currentSession = session;
    currentSessionAtRest = false;
    currentAdapter = adapter;
    currentMergedOpts = mergedOpts;

    // Collision resolver + ancestry — computed once per session, reused
    // on every tick by obstacle routing and anchor-clipping.
    const collisionResolver = buildCollisionResolver(ir, {
      avoidAllNodes: mergedOpts.collision.avoidNodes,
      defaultWeight: mergedOpts.collision.weight,
    });

    // Sinal de convergência para testes e ferramentas: `running` enquanto o
    // motor anda, `settled` quando ele emite 'end' (repouso).
    const root = typeof document !== 'undefined' ? document.documentElement : null;
    const setLayoutState = (v) => { if (root && root.dataset.layout !== v) root.dataset.layout = v; };
    setLayoutState('running');
    // Desvio de arestas com orçamento: refeito a cada quadro enquanto cabe em
    // `live.routeBudget`; acima disso, durante o movimento as arestas seguem a rota
    // simples, e o desvio é feito quando o motor assenta. Tenta de novo de tempos em
    // tempos, cada vez mais espaçados: a primeira rota, com o código ainda frio,
    // estoura o orçamento até numa cena de três nós.
    const { routeBudget, routeRetry, routeRetryMax } = mergedOpts.live;
    let detourLive = true, untilRetry = 0, retryAfter = routeRetry;
    // O que a rota guarda de um passo para o outro: os contatos, para uma ponta não
    // ficar pulando entre dois pontos quase equivalentes.
    const memory = {};

    // Uma ponta, uma linha ou um texto sem lugar: os nós se afastam, e a cena volta a andar.
    const makeRoom = createRooms(session, mergedOpts.live.roomEvery, () => asksForRoom(ir, route(true, false)));

    session.on('end', () => {
      if (session !== currentSession) return;
      if (currentLayout) {
        currentLayout = { ...currentLayout, routedEdges: route(true, false) };
        paint();
        if (makeRoom()) return;
      }
      currentSessionAtRest = true;
      showConflicts(session);
      setLayoutState('settled');
    });

    session.on('tick', () => {
      if (session !== currentSession) return;
      // 'tick' vem antes de 'end' no mesmo passo; um tick depois do 'end'
      // (arrasto, edição) volta a 'running'.
      currentSessionAtRest = false;
      setLayoutState('running');
      currentLayout = {
        positions: session.positions,
        containers: session.containers,
        routedEdges: routeInMotion(),
        bounds: session.bounds,
        regions: session.regions,
        scales: session.scales || null,
      };
      paint();
      if (!session.settled) makeRoom();
    });

    // Uma tentativa que não coube não aparece: um quadro com desvio entre dois sem
    // faria as arestas piscarem.
    function routeInMotion() {
      if (detourLive) return route(true);
      if (--untilRetry > 0) return route(false);
      const tried = route(true);
      return detourLive ? tried : route(false);
    }

    function route(withDetour, moving = true) {
      const t0 = performance.now();
      const out = routeAll(ir, session, { config: mergedOpts, resolver: collisionResolver, detour: withDetour, memory });
      if (withDetour && moving) {
        detourLive = performance.now() - t0 <= routeBudget;
        retryAfter = detourLive ? routeRetry : Math.min(2 * retryAfter, routeRetryMax);
        untilRetry = retryAfter;
      }
      return out;
    }
  }

  function paint() {
    if (!currentIR || !currentLayout) return;
    renderer.render(currentIR, currentLayout, viewport, {
      selectedId: store.state.selectedNodeId,
      collapsedIds: new Set(store.state.collapsedContainers),
      debugLayers: store.state.debugOn ? new Set(store.state.debugLayers) : null,
      mergedOpts: currentMergedOpts,
      session: currentSession,
    });
    showLocation();
  }

  // Onde a câmera está (spec navegacao: zoom sem porcentagem): o caminho de containers
  // que dominam a tela. `data-zoom` fica para testes e ferramentas.
  let lastLocation = null;
  function showLocation() {
    const el = deps.locationEl;
    if (!el) return;
    el.dataset.zoom = String(viewport.zoom);
    const size = deps.svg?.getBoundingClientRect?.();
    if (!size) return;
    const { path } = locate(currentIR, currentLayout, viewport, size, currentMergedOpts?.view);
    const text = locationText(currentIR, path);
    if (text !== lastLocation) { el.textContent = text; lastLocation = text; }
  }

  // Only re-run the (expensive) graph pipeline when graph-affecting
  // state changes. UI-only changes update the DOM but skip rerender.
  //
  // hiddenLayers IS in graphSig: layer toggle removes nodes from the
  // IR, rebuilds edges, and re-runs the layout. In live mode that's
  // a reflow animation for the remaining nodes.
  function graphSig(s) {
    return s.dsl + '' + s.config + ''
         + JSON.stringify(s.viewState)
         + '' + JSON.stringify(s.collapsedContainers);
  }

  function bindStoreSubscriber({ applyUI, onSelectionChange }) {
    lastGraphSig = graphSig(store.state);
    store.subscribe((s) => {
      applyUI(s);
      const sig = graphSig(s);
      if (sig !== lastGraphSig) {
        lastGraphSig = sig;
        rendering = rerender();
        onSelectionChange(s);
      } else if (s.selectedNodeId !== lastSelected) {
        paint();
        onSelectionChange(s);
      }
      lastSelected = s.selectedNodeId;
      // A depuração só pinta: não mexe no motor.
      const debug = s.debugOn ? s.debugLayers.join() : '';
      if (debug !== lastDebug) { lastDebug = debug; paint(); }
    });
  }

  return {
    rerender,
    rearrange,
    scene,
    paint,
    refreshStructuredConfig,
    bindStoreSubscriber,
    // Read-only snapshot of the engine refs. Returns a NEW object on
    // each access — refs inside are stable (mutated by rerender), but
    // the wrapper isn't memoized. Cheap to allocate; not in a tight
    // loop today.
    get state() {
      return {
        currentIR, currentFullIR, currentLayout,
        currentSession, currentAdapter,
        config: currentMergedOpts || DEFAULT_CONFIG,
      };
    },
  };
}
