// Pointer + keyboard handling for the canvas: pan, pinch-zoom, node
// drag (single or multi for containers), tap resolution, and zoom
// shortcuts. Owns the pointer state machine; everything else (paint,
// store mutations, layout reads) is delegated.
//
// State machine driven by a Map of active pointers:
//   0  pointers → idle
//   1  pointer  → single mode: starts as 'tap', promotes to 'pan' or
//                 'drag' on first meaningful movement, otherwise
//                 resolves to a tap action at pointerup
//   2+ pointers → pinch (always supersedes single mode)
//
// TAP RESOLUTION (pointerup, no movement):
//   - container header → toggle collapse/expand
//   - container body   → first tap: select; second tap within
//                        `view.doubleTap` on the SAME container: drill in (replaces select)
//   - leaf             → select
//   - background       → clear selection
//
// `view.tapMove` is the movement threshold to distinguish tap from drag/pan —
// generous enough to forgive small touch jitter, tight enough that
// real drags promote within a few millimeters.

import { pan, zoomAt, zoomLimits, screenToWorld } from '../viewport.js';
import { locate, minScale, frameBounds, selectionFrame } from './view-location.js';

export function createGestures(deps) {
  const { svg, viewport, store, pipeline, isTyping } = deps;
  // Até onde dá para aproximar depende do subdiagrama mais fundo (spec containers).
  const limits = () => zoomLimits(minScale(pipeline.state.currentLayout), view());
  // Os números daqui vêm do bloco `view` da config.
  const view = () => pipeline.state.config.view;

  const pointers = new Map();           // pointerId → { x, y }
  let single = null;                    // see TAP_* / DRAG / PAN modes below
  let pinch = null;                     // { startDist, startZoom, midX, midY }
  let spaceDown = false;
  let lastTap = null;                   // { id, time } — for double-tap detection

  function svgCoords(ev) {
    const r = svg.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }

  function bind() {
    svg.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const { x: sx, y: sy } = svgCoords(ev);
      const factor = ev.deltaY < 0 ? view().wheel : 1 / view().wheel;
      zoomAt(viewport, sx, sy, factor, limits());
      pipeline.paint();
    }, { passive: false });

    svg.addEventListener('pointerdown', onPointerDown);
    svg.addEventListener('pointermove', onPointerMove);
    svg.addEventListener('pointerup', endPointer);
    svg.addEventListener('pointercancel', endPointer);
    svg.addEventListener('lostpointercapture', endPointer);
    // Right-click is owned by createContextMenu() (which preventDefaults).

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);
  }

  function onPointerDown(ev) {
    // Right-click (button 2) is reserved for the context menu — let
    // the browser raise `contextmenu` without capturing for pan.
    if (ev.button === 2) return;
    if (ev.button !== 0 && ev.pointerType !== 'touch' && ev.button !== 1) return;
    try { svg.setPointerCapture(ev.pointerId); } catch { /* capture unsupported */ }
    pointers.set(ev.pointerId, svgCoords(ev));

    if (pointers.size === 2) {
      endSingleQuietly();
      startPinch();
      return;
    }
    if (pointers.size > 2) return;

    const { x: sx, y: sy } = svgCoords(ev);
    const onNode = !!(ev.target.closest && ev.target.closest('g.node'));
    // Pan-modifiers (middle-click, space; shift só no fundo) skip tap
    // resolution. Shift sobre um nó é "arrastar e fixar ao soltar".
    const wantsPan = ev.button === 1 || spaceDown || (ev.shiftKey && !onNode);
    if (wantsPan) {
      single = { mode: 'pan', lastX: sx, lastY: sy, startX: sx, startY: sy };
      svg.classList.add('panning');
      ev.preventDefault();
      return;
    }

    const containerTarget = ev.target.closest && ev.target.closest('g.node[data-kind="container"]');
    const leafTarget      = ev.target.closest && ev.target.closest('g.node[data-kind="leaf"]');
    const isHeader        = !!(containerTarget && ev.target.closest('.container-header'));

    if (containerTarget) {
      setupContainerTap(ev, containerTarget.dataset.id, isHeader, sx, sy);
      armPin(ev);
      return;
    }
    if (leafTarget) {
      setupLeafTap(ev, leafTarget.dataset.id, sx, sy);
      armPin(ev);
      return;
    }

    // Background: provisional tap (resolves to clear-selection).
    single = { mode: 'tap', kind: 'bg', startX: sx, startY: sy, lastX: sx, lastY: sy };
    ev.preventDefault();
  }

  function setupContainerTap(ev, containerId, isHeader, sx, sy) {
    single = {
      mode: 'tap', kind: 'container', nodeId: containerId,
      isHeader, startX: sx, startY: sy, lastX: sx, lastY: sy,
    };
    const { currentAdapter, currentSession, currentLayout, currentIR } = pipeline.state;
    if (currentAdapter?.caps?.interactive && currentSession && currentLayout) {
      const w = screenToWorld(viewport, sx, sy);
      // Escala aninhada (spec containers): o container é um corpo no diagrama de cima,
      // com filhos ou recolhido; arrasta-se pelo próprio retângulo e o
      // conteúdo vai junto.
      const rect = currentLayout.containers.get(containerId);
      if (rect) {
        single.dragId = containerId;
        single.grabOffsetX = w.x - rect.x;
        single.grabOffsetY = w.y - rect.y;
      }
    }
    ev.preventDefault();
  }

  function setupLeafTap(ev, leafId, sx, sy) {
    single = {
      mode: 'tap', kind: 'leaf', nodeId: leafId,
      startX: sx, startY: sy, lastX: sx, lastY: sy,
    };
    const { currentAdapter, currentSession, currentLayout } = pipeline.state;
    if (currentAdapter?.caps?.interactive && currentSession && currentLayout) {
      const pos = currentLayout.positions.get(leafId);
      if (pos) {
        const w = screenToWorld(viewport, sx, sy);
        single.dragId = leafId;
        single.grabOffsetX = w.x - pos.x;
        single.grabOffsetY = w.y - pos.y;
      }
    }
    ev.preventDefault();
  }

  // Fixar ao soltar: Shift no pointerdown (desktop) ou toque longo parado
  // sobre o nó antes de arrastar (celular). Soltar sem isso devolve o nó às
  // forças.
  function armPin(ev) {
    if (!single) return;
    if (ev.shiftKey) { single.pinOnRelease = true; return; }
    if (ev.pointerType !== 'touch') return;
    const s = single;
    s.longPressTimer = setTimeout(() => {
      if (single !== s || s.mode !== 'tap') return;
      s.pinOnRelease = true;
      svg.classList.add('pin-armed');
      if (navigator.vibrate) { try { navigator.vibrate(view().buzz); } catch { /* sem vibração */ } }
    }, view().longPress);
  }

  function onPointerMove(ev) {
    if (!pointers.has(ev.pointerId)) return;
    pointers.set(ev.pointerId, svgCoords(ev));

    if (pinch) { tickPinch(); return; }
    if (!single) return;

    if (single.mode === 'tap') {
      promoteTap(ev);
      return;
    }
    if (single.mode === 'drag') {
      tickDrag(ev);
      return;
    }
    if (single.mode === 'pan') {
      tickPan(ev);
    }
  }

  function promoteTap(ev) {
    const { x: sx, y: sy } = svgCoords(ev);
    const dx = sx - single.startX, dy = sy - single.startY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < view().tapMove) return;
    clearTimeout(single.longPressTimer);
    if ((single.kind === 'leaf' || single.kind === 'container') && single.dragId) {
      single.mode = 'drag';
      svg.classList.add('dragging-node');
    } else {
      single.mode = 'pan';
      svg.classList.add('panning');
    }
    single.lastX = sx; single.lastY = sy;
  }

  function tickDrag(ev) {
    const { currentSession } = pipeline.state;
    if (!currentSession) return;
    const { x: sx, y: sy } = svgCoords(ev);
    const w = screenToWorld(viewport, sx, sy);
    currentSession.update({
      drag: {
        id: single.dragId,
        x: w.x - single.grabOffsetX,
        y: w.y - single.grabOffsetY,
      },
    });
    single.lastX = sx; single.lastY = sy;
  }

  function tickPan(ev) {
    const { x: sx, y: sy } = svgCoords(ev);
    pan(viewport, sx - single.lastX, sy - single.lastY);
    single.lastX = sx; single.lastY = sy;
    pipeline.paint();
  }

  function endPointer(ev) {
    if (!pointers.has(ev.pointerId)) return;
    pointers.delete(ev.pointerId);
    try { svg.releasePointerCapture(ev.pointerId); } catch { /* capture unsupported */ }

    if (pinch && pointers.size < 2) {
      pinch = null;
      // If a pointer remains, transition to pan from where it is.
      if (pointers.size === 1) {
        const remaining = pointers.values().next().value;
        single = { mode: 'pan', lastX: remaining.x, lastY: remaining.y };
        svg.classList.add('panning');
      }
      return;
    }
    if (single && pointers.size === 0) endSingle();
  }

  function endSingle() {
    if (!single) return;
    const { currentSession } = pipeline.state;
    if (single.mode === 'drag' && currentSession) {
      releaseDrag(currentSession);
    } else if (single.mode === 'tap') {
      resolveTap(single);
    }
    clearTimeout(single.longPressTimer);
    svg.classList.remove('panning');
    svg.classList.remove('dragging-node');
    svg.classList.remove('pin-armed');
    single = null;
  }

  function endSingleQuietly() {
    if (!single) return;
    const { currentSession } = pipeline.state;
    if (single.mode === 'drag' && currentSession) releaseDrag(currentSession);
    clearTimeout(single.longPressTimer);
    svg.classList.remove('panning');
    svg.classList.remove('dragging-node');
    svg.classList.remove('pin-armed');
    single = null;
  }

  function releaseDrag(currentSession) {
    const pin = !!single.pinOnRelease;
    if (single.dragId) {
      currentSession.update({ release: single.dragId, pin });
    }
  }

  function resolveTap(s) {
    if (s.kind === 'container') {
      if (s.isHeader) {
        store.toggleCollapsed(s.nodeId);
        lastTap = null;
        return;
      }
      // Container body — double-tap window decides between drill and
      // select. Select immediately on the first tap (snappy single
      // action); a second tap replaces it with drill.
      const now = performance.now();
      if (lastTap && lastTap.id === s.nodeId && now - lastTap.time < view().doubleTap) {
        store.setFocusedContainer(s.nodeId);
        lastTap = null;
      } else {
        store.setSelected(s.nodeId);
        lastTap = { id: s.nodeId, time: now };
      }
      return;
    }
    if (s.kind === 'leaf') {
      store.setSelected(s.nodeId);
      lastTap = null;
      return;
    }
    // Background tap → clear selection.
    if (store.state.selectedNodeId) store.setSelected(null);
    lastTap = null;
  }

  function startPinch() {
    const pts = Array.from(pointers.values());
    if (pts.length < 2) return;
    const [a, b] = pts;
    pinch = {
      startDist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      startZoom: viewport.zoom,
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
      startVpX: viewport.x,
      startVpY: viewport.y,
    };
  }

  function tickPinch() {
    const pts = Array.from(pointers.values()).slice(0, 2);
    if (pts.length < 2) return;
    const [a, b] = pts;
    const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;

    const desired = pinch.startZoom * (dist / pinch.startDist);
    const factor = desired / viewport.zoom;
    zoomAt(viewport, midX, midY, factor, limits());

    // Two-finger pan: translate by midpoint delta.
    pan(viewport, midX - pinch.midX, midY - pinch.midY);
    pinch.midX = midX;
    pinch.midY = midY;

    pipeline.paint();
  }

  function onKeyDown(ev) {
    if (isTyping()) return;
    if (ev.code === 'Space') {
      spaceDown = true;
      svg.classList.add('pan-ready');
      ev.preventDefault();
      return;
    }
    if (ev.key === 'Escape') {
      // Selection first (newer, more local), then drill.
      if (store.state.selectedNodeId) { store.setSelected(null); return; }
      if (store.state.viewState.focusedContainer) {
        store.setFocusedContainer(null);
      }
    }
    if (ev.key === 'f' || ev.key === 'F') { fitToView(); return; }
    if (ev.key === '+' || ev.key === '=') { centerZoom(view().keys); return; }
    if (ev.key === '-' || ev.key === '_') { centerZoom(1 / view().keys); return; }
    if (ev.key === '0') { readingSize(); return; }
  }

  function onKeyUp(ev) {
    if (ev.code === 'Space') {
      spaceDown = false;
      svg.classList.remove('pan-ready');
    }
  }

  // Uma pintura por quadro, por mais eventos que venham.
  let resizing = null;
  function onResize() {
    cancelAnimationFrame(resizing);
    resizing = requestAnimationFrame(() => pipeline.paint());
  }

  function centerZoom(factor) {
    const r = svg.getBoundingClientRect();
    zoomAt(viewport, r.width / 2, r.height / 2, factor, limits());
    pipeline.paint();
  }

  // Um passo dos botões de zoom: 1 aproxima, -1 afasta.
  const step = (way) => centerZoom(view().buttons ** way);

  // Tamanho de leitura (spec navegacao): o texto do lugar onde a câmera está fica no
  // tamanho natural — zoom × escala do subdiagrama = 1 —, sem tirar do
  // lugar o que está no centro da tela. Na raiz é o zoom 1; dentro de um
  // container, o "100%" dele.
  function readingSize() {
    const { currentIR, currentLayout } = pipeline.state;
    const r = svg.getBoundingClientRect();
    const { scale } = locate(currentIR, currentLayout, viewport, r, view());
    zoomAt(viewport, r.width / 2, r.height / 2, (1 / scale) / viewport.zoom, limits());
    pipeline.paint();
  }

  // Ajustar (spec navegacao): com um elemento selecionado, enquadra ele; sem seleção,
  // a cena inteira. Nunca passa do tamanho de leitura de quem é enquadrado
  // (zoom × escala = 1): um nó pequeno não é ampliado além disso.
  function fitToView() {
    const { currentLayout: layout, currentIR } = pipeline.state;
    if (!layout) return;
    const sel = selectionFrame(layout, currentIR, store.state.selectedNodeId);
    const b = sel ? sel.rect : frameBounds(layout);
    if (!b || !b.width || !b.height) return;
    const { fitZoom, fitMargin: padding, minZoom } = view(), cap = sel ? fitZoom / sel.scale : fitZoom;
    const r = svg.getBoundingClientRect();
    const scaleX = (r.width - padding * 2) / b.width;
    const scaleY = (r.height - padding * 2) / b.height;
    const zoom = Math.min(cap, Math.max(minZoom, Math.min(scaleX, scaleY)));
    viewport.zoom = zoom;
    viewport.x = padding - b.x * zoom + (r.width - padding * 2 - b.width * zoom) / 2;
    viewport.y = padding - b.y * zoom + (r.height - padding * 2 - b.height * zoom) / 2;
    pipeline.paint();
  }

  return { bind, step, readingSize, fitToView };
}
