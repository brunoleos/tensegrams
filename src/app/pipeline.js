// Render pipeline: DSL → IR → projection → layout adapter → router →
// anchor clip → renderer. Owns the small set of "current X" handles
// that downstream listeners (gestures, etc.) need to read.
//
// State is owned by the closure — the only externally-visible state is
// exposed via `pipeline.state` getter (read-only snapshot of refs).
// Mutation happens through `rerender()` and `paint()`.

import { parse as parseYaml } from 'yaml';
import { parse } from '../dsl/parser.js';
import { buildIR } from '../dsl/ir.js';
import { parseConfig, CONFIG_PLACEHOLDER } from '../dsl/config.js';
import { getLayoutAdapter } from '../layout/registry.js';
import { getRouter } from '../routing/registry.js';
import { buildCollisionResolver } from '../layout/collision.js';
import { restartAlpha } from '../layout/restart-alpha.js';
import { applyLayerFilter, chipLayers } from '../layout/layer-filter.js';
import { applyCollapseFilter } from '../layout/collapse-filter.js';
import { projectIR, createBreadcrumb } from '../controls/abstraction.js';
import { topLevelContainers } from '../controls/drill.js';
import { applyObstacleRouting } from '../routing/obstacle-route.js';
import { conflictMessage } from '../layout/conflicts.js';
import { isLoop, routeLoops } from '../routing/loops.js';
import { touchNodeShapes } from '../routing/shape-anchors.js';
import { edgeScaleFn } from '../layout/scale-of.js';
import { locate, locationText } from './view-location.js';
import { clipAnchorsToContainerFaces } from '../routing/clip-anchors.js';
import { snapContainerEndpointsExternal } from '../routing/snap-container-anchors.js';

// Teto do desvio de arestas por quadro (ms); ver route() em rerender.
const ROUTE_BUDGET_MS = 12;

export function createPipeline(deps) {
  const {
    store, viewport, renderer,
    structuredConfig,
    layerControl, drillControl,
    errorsEl, breadcrumbEl, configEditorEl,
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
  let currentRouter = null;
  let currentMergedOpts = null;

  // Subscriber bookkeeping.
  let lastGraphSig = '';
  let lastSelected = null;

  function refreshConfigPlaceholder() {
    configEditorEl.setAttribute('placeholder', CONFIG_PLACEHOLDER);
  }

  function refreshStructuredConfig() {
    let parsed = {};
    try { parsed = parseYaml(store.state.config || '', { schema: 'core' }) || {}; }
    catch { /* config still being typed */ }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) parsed = {};
    structuredConfig.setValue(parsed);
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
  function readDSL(text) {
    try {
      const ast = parse(text);
      if (ast.fatal) return { fatal: true, errors: ast.errors };
      return { fatal: false, ir: buildIR(ast) };
    } catch (err) {
      return { fatal: true, errors: [{ msg: `não foi possível ler a DSL: ${err && err.message ? err.message : err}` }] };
    }
  }

  async function rerender() {
    const read = readDSL(store.state.dsl);
    const configResult = parseConfig(store.state.config);
    // YAML ilegível no meio da digitação: mostra o erro e mantém a cena e a
    // sessão como estão (REQUISITOS F-0001 A5). Sem cena ainda, desenha vazio.
    if (read.fatal && currentSession) {
      // A sessão segue andando: o aviso de conflito que vier ao assentar
      // não pode apagar o erro de leitura.
      baseDiagnostics = { errors: [...read.errors, ...configResult.errors], warnings: [] };
      showErrors(baseDiagnostics.errors);
      return;
    }
    const fullIR = read.fatal ? { ...buildIR(parse('')), errors: read.errors } : read.ir;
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
    const ir = applyCollapseFilter(layered, collapsedSet);
    currentIR = ir;

    // Garbage-collect a stale selection: if the selected node vanished
    // (drilled out of view, hidden, collapsed), clear it so the FAB
    // doesn't anchor to a ghost. Defer to next tick — `setSelected`
    // synchronously here would re-trigger the subscriber mid-render.
    const sel = store.state.selectedNodeId;
    if (sel && !ir.nodes.some(n => n.id === sel)) {
      queueMicrotask(() => store.setSelected(null));
    }

    refreshConfigPlaceholder();
    createBreadcrumb(breadcrumbEl, fullIR, focused, (id) => {
      store.setFocusedContainer(id);
    });

    // Snapshot the current frame so the next session can resume from
    // these positions instead of the default seed. DSL/config edits
    // then look like a smooth readjustment, not a re-explosion.
    // Both maps merge into one — empty containers live in `containers`,
    // every other body lives in `positions`; same id, never both.
    let seedPositions = null;
    let seedAlpha = 0;
    let userPins = null;
    let sceneCenter = null;
    if (currentSession) {
      // Com escala aninhada, as sementes são os retângulos LOCAIS de cada
      // nível (`session.seeds`), não os da tela.
      seedPositions = new Map(currentSession.seeds || []);
      if (!currentSession.seeds) {
        for (const [id, rect] of currentSession.positions) seedPositions.set(id, rect);
        for (const [id, rect] of currentSession.containers) {
          if (!seedPositions.has(id)) seedPositions.set(id, rect);
        }
      }
      // Calor do reinício: src/layout/restart-alpha.js.
      seedAlpha = restartAlpha({
        atRest: currentSessionAtRest,
        prevAlpha: currentSession.alpha ?? 0,
        prevIds: seedPositions.keys(),
        nextIds: new Set(ir.nodes.map((n) => n.id)),
        reflowKick: configResult.options?.live?.reflowKick,
      });
      // Nós que o usuário fixou ao soltar continuam fixos depois da edição.
      if (currentSession.userPins && currentSession.userPins.size) userPins = currentSession.userPins;
      sceneCenter = currentSession.sceneCenter || null;
      currentSession.stop();
    }

    let adapter, router;
    try {
      [adapter, router] = await Promise.all([
        getLayoutAdapter(),
        getRouter(store.state.routerId),
      ]);
    } catch (err) {
      showErrors([{ msg: String(err.message || err) }]);
      return;
    }

    const mergedOpts = { ...configResult.options };
    if (seedPositions && seedPositions.size) {
      mergedOpts.live = { ...(mergedOpts.live || {}), seedPositions, seedAlpha };
      if (sceneCenter) mergedOpts.live.sceneCenter = sceneCenter;
    }
    if (userPins) mergedOpts.live = { ...(mergedOpts.live || {}), userPins };
    const session = adapter.start(ir, mergedOpts);
    currentSession = session;
    currentSessionAtRest = false;
    currentAdapter = adapter;
    currentRouter = router;
    currentMergedOpts = mergedOpts;

    // Collision resolver + ancestry — computed once per session, reused
    // on every tick by obstacle routing and anchor-clipping.
    const collisionResolver = buildCollisionResolver(ir, {
      avoidAllNodes: mergedOpts.collision?.avoidNodes !== false,
      defaultWeight: Number.isFinite(mergedOpts.collision?.weight) ? mergedOpts.collision.weight : undefined,
    });
    const ancestors = collisionResolver.ancestors;
    // Laços (A7) não passam pelos roteadores nem pelo desvio: não há direção
    // entre um nó e ele mesmo. São roteados à parte (routing/loops.js).
    const hasLoops = ir.edges.some(isLoop);
    const routeIR = hasLoops ? { ...ir, edges: ir.edges.filter((e) => !isLoop(e)) } : ir;

    // Sinal de convergência para testes e ferramentas: `running` enquanto o
    // motor anda, `settled` quando ele emite 'end' (repouso).
    const root = typeof document !== 'undefined' ? document.documentElement : null;
    const setLayoutState = (v) => { if (root && root.dataset.layout !== v) root.dataset.layout = v; };
    setLayoutState('running');
    // Desvio de arestas com orçamento: recalculado a cada quadro enquanto
    // couber em ROUTE_BUDGET_MS; acima disso, durante o movimento as arestas
    // seguem a rota simples e o desvio é feito quando o motor assenta.
    let lastDetourMs = 0;
    let detourLive = true;

    session.on('end', () => {
      if (session !== currentSession) return;
      if (!detourLive && currentLayout) {
        currentLayout = { ...currentLayout, routedEdges: route(true) };
        paint();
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
        routedEdges: route(detourLive),
        bounds: session.bounds,
        regions: session.regions,
        scales: session.scales || null,
      };
      paint();
    });

    function route(withDetour) {
      // Edges may legitimately point at CONTAINERS after layer-filter
      // promotion (onHidden=promote). Routers treat each entry of
      // `positions` as a rect, so we merge containers into the map.
      const routingRects = new Map(session.positions);
      if (session.containers) {
        for (const [id, rect] of session.containers) routingRects.set(id, rect);
      }
      const rawEdges = router.route(routeIR, routingRects, mergedOpts.router || {});
      // Desvio de obstáculos (A*). Roda antes do recorte, para que pontas
      // empurradas para dentro de containers alheios sejam corrigidas depois.
      let detoured = rawEdges;
      if (withDetour) {
        const t0 = performance.now();
        detoured = applyObstacleRouting(routeIR, rawEdges, routingRects, collisionResolver, {
          nodePad: mergedOpts.collision?.nodePad,
          scaleOf: edgeScaleFn(ir, session.scales),
          orthogonal: store.state.routerId === 'orthogonal',
        });
        lastDetourMs = performance.now() - t0;
        detourLive = lastDetourMs <= ROUTE_BUDGET_MS;
      }
      // Single invariant: anchors never end inside a foreign container.
      const clipped = clipAnchorsToContainerFaces(routeIR, detoured, routingRects, ancestors);
      // For edges that end on a container, force the anchor onto the
      // external face facing the other endpoint. High-level behavior
      // configured in the DSL (ir.meta.snapContainerAnchor + per-edge
      // `snap=` attr); see src/routing/snap-container-anchors.js.
      const routed = snapContainerEndpointsExternal(routeIR, clipped, routingRects, ancestors);
      if (hasLoops) {
        const loops = routeLoops(ir, routingRects, { orthogonal: store.state.routerId === 'orthogonal' });
        for (const [id, re] of loops) routed.set(id, re);
      }
      // Por último, as pontas vão da caixa ao contorno da forma do nó (N2).
      return touchNodeShapes(ir, routed, routingRects);
    }
  }

  function paint() {
    if (!currentIR || !currentLayout) return;
    renderer.render(currentIR, currentLayout, viewport, {
      selectedId: store.state.selectedNodeId,
      collapsedIds: new Set(store.state.collapsedContainers),
      // Debug overlay: collision BBoxes
      debugBBoxes: store.state.debugBBoxes,
      mergedOpts: currentMergedOpts,
      session: currentSession,
    });
    showLocation();
  }

  // Onde a câmera está (P9: zoom sem porcentagem): o caminho de containers
  // que dominam a tela. `data-zoom` fica para testes e ferramentas.
  let lastLocation = null;
  function showLocation() {
    const el = deps.locationEl;
    if (!el) return;
    el.dataset.zoom = String(viewport.zoom);
    const size = deps.svg?.getBoundingClientRect?.();
    if (!size) return;
    const { path } = locate(currentIR, currentLayout, viewport, size);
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
    return s.dsl + '' + s.config + '' + s.routerId + ''
         + JSON.stringify(s.viewState)
         + '' + JSON.stringify(s.collapsedContainers) + '' + (s.debugBBoxes ? '1' : '0');
  }

  function bindStoreSubscriber({ applyUI, onSelectionChange }) {
    lastGraphSig = graphSig(store.state);
    store.subscribe((s) => {
      applyUI(s);
      const sig = graphSig(s);
      if (sig !== lastGraphSig) {
        lastGraphSig = sig;
        rerender();
        onSelectionChange(s);
      } else if (s.selectedNodeId !== lastSelected) {
        paint();
        onSelectionChange(s);
      }
      lastSelected = s.selectedNodeId;
    });
  }

  return {
    rerender,
    paint,
    refreshConfigPlaceholder,
    refreshStructuredConfig,
    bindStoreSubscriber,
    // Read-only snapshot of the engine refs. Returns a NEW object on
    // each access — refs inside are stable (mutated by rerender), but
    // the wrapper isn't memoized. Cheap to allocate; not in a tight
    // loop today.
    get state() {
      return {
        currentIR, currentFullIR, currentLayout,
        currentSession, currentAdapter, currentRouter,
      };
    },
  };
}
