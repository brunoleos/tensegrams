import { ensureEl, createSvgEl, setStrokeWidth } from './ensure-el.js';
import { LINE } from '../dsl/text-metrics.js';

// View-state is passed in by the pipeline. The renderer does NOT read
// it from the IR — keeps the SVG layer agnostic of how selection /
// collapse state are stored upstream.
//
// `view` shape: { selectedId: string|null, collapsedIds: Set<string> }.

export function renderNodes(group, ir, positions, containers, view = {}) {
  const selectedId = view.selectedId ?? null;
  const collapsedIds = view.collapsedIds || EMPTY_SET;
  const alive = new Set();
  // Escala do subdiagrama de cada nó (P10) e zoom da câmera: o grupo do nó é
  // desenhado nas medidas locais e reduzido por `scale(s)`; o texto some
  // quando o nó fica pequeno demais NA TELA (zoom × escala).
  const scaleOf = (id) => (view.scales && view.scales.get(id)) || 1;
  const zoom = Number.isFinite(view.zoom) ? view.zoom : 1;

  // Container-shaped nodes first (z-order behind leaf-shaped ones).
  for (const node of ir.nodes) {
    if (!node.hasChildren) continue;
    const rect = containers.get(node.id);
    if (!rect) continue;
    alive.add(node.id);
    const el = ensureNodeEl(group, node);
    placeContainer(el, node, rect, collapsedIds.has(node.id), scaleOf(node.id));
    el.classList.toggle('lod-far', zoom * scaleOf(node.id) < FAR_CONTAINER);
    el.classList.toggle('selected', node.id === selectedId);
  }
  for (const node of ir.nodes) {
    if (node.hasChildren) continue;
    const rect = positions.get(node.id);
    if (!rect) continue;
    alive.add(node.id);
    const el = ensureNodeEl(group, node);
    placeLeaf(el, node, rect, scaleOf(node.id));
    el.classList.toggle('lod-far', zoom * scaleOf(node.id) < FAR_LEAF);
    el.classList.toggle('selected', node.id === selectedId);
  }

  // Reap stale.
  for (const child of Array.from(group.children)) {
    if (!alive.has(child.dataset.id)) child.remove();
  }
}

const EMPTY_SET = new Set();
// Abaixo destes tamanhos na tela (zoom × escala) o texto não é legível e
// some: o rótulo da folha primeiro, o título do container bem depois.
const FAR_LEAF = 0.4;
const FAR_CONTAINER = 0.18;

// Retângulo na escala da raiz → transform do grupo + tamanho local.
function frame(el, rect, s) {
  el.setAttribute('transform', s === 1
    ? `translate(${rect.x} ${rect.y})`
    : `translate(${rect.x} ${rect.y}) scale(${s})`);
  return { width: rect.width / s, height: rect.height / s };
}

function ensureNodeEl(group, node) {
  return ensureEl(group, node.id, (el) => {
    el.classList.add('node');
    // `data-kind` is purely a visual hint for CSS / E2E selectors — the
    // abstract model has only one Node type. The value reflects whether
    // this node has children (renders as a frame) or not (renders as a box).
    el.dataset.kind = node.hasChildren ? 'container' : 'leaf';
    el.setAttribute('data-layers', node.layers.join(' '));

    const rect = createSvgEl('rect');
    rect.classList.add('node-rect');
    rect.setAttribute('rx', '6');
    el.appendChild(rect);

    if (node.hasChildren) {
      const header = createSvgEl('rect');
      header.classList.add('container-header');
      header.setAttribute('rx', '6');
      el.appendChild(header);
    }

    const label = createSvgEl('text');
    label.classList.add('node-label');
    label.textContent = node.label;
    el.appendChild(label);
  });
}

function placeLeaf(el, node, world, s = 1) {
  const rect = frame(el, world, s);
  const r = el.querySelector('.node-rect');
  r.setAttribute('width', rect.width);
  r.setAttribute('height', rect.height);
  setBorder(r, node);
  const label = el.querySelector('.node-label');
  label.setAttribute('x', rect.width / 2);
  setLabelLines(label, node.label, rect.width / 2, rect.height / 2);
  el.setAttribute('data-layers', node.layers.join(' '));
}

// Espessura da borda declarada (`border`, em unidades; 1 = a mais fina). Sem
// declaração vale o tema (CSS).
function setBorder(rectEl, node) {
  setStrokeWidth(rectEl, node.border);
}

// Rótulo centrado no nó, uma linha de texto por linha do rótulo (`\n`).
// A altura da linha é LINE (a mesma do tamanho automático do nó).
function setLabelLines(label, text, cx, cy) {
  const lines = String(text ?? '').split('\n');
  if (lines.length === 1) {
    label.setAttribute('y', cy + 5);
    if (label.childElementCount || label.textContent !== lines[0]) label.textContent = lines[0];
    delete label.dataset.lines;
    return;
  }
  const key = lines.join('\n');
  if (label.dataset.lines !== key) {
    label.textContent = '';
    for (const l of lines) {
      const t = createSvgEl('tspan');
      t.textContent = l;
      label.appendChild(t);
    }
    label.dataset.lines = key;
  }
  const y0 = cy + 5 - ((lines.length - 1) * LINE) / 2;
  label.removeAttribute('y');
  Array.from(label.children).forEach((t, i) => {
    t.setAttribute('x', cx);
    t.setAttribute('y', y0 + i * LINE);
  });
}

function placeContainer(el, node, world, isCollapsed, s = 1) {
  const rect = frame(el, world, s);
  const r = el.querySelector('.node-rect');
  r.setAttribute('width', rect.width);
  r.setAttribute('height', rect.height);
  setBorder(r, node);
  const header = el.querySelector('.container-header');
  if (header) {
    header.setAttribute('width', rect.width);
    header.setAttribute('height', 22);
  }
  const label = el.querySelector('.node-label');
  // Two label positions for containers — chosen by collapse state so
  // the user can read the name at a glance regardless of size:
  //   - expanded:  label inside the header strip (top-left), leaving
  //                the body free for descendants.
  //   - collapsed: label centered in the body (the header is just a
  //                tap target for toggle), since there are no
  //                descendants to compete with.
  if (isCollapsed) {
    label.setAttribute('x', rect.width / 2);
    label.setAttribute('y', rect.height / 2 + 5);
    label.setAttribute('text-anchor', 'middle');
    label.textContent = `▸ ${node.label}`;
  } else {
    label.setAttribute('x', 10);
    label.setAttribute('y', 15);
    label.setAttribute('text-anchor', 'start');
    label.textContent = node.label;
  }
  el.setAttribute('data-layers', node.layers.join(' '));
  el.classList.toggle('collapsed', isCollapsed);
}
