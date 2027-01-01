import { ensureEl, createSvgEl, setStrokeWidth } from './ensure-el.js';
import { LINE, textWidth } from '../dsl/text-metrics.js';
import { DEFAULT_CONFIG } from '../dsl/config.js';
import { formOf, outline } from '../shapes/outline.js';
import { round } from '../rounding.js';

// View-state is passed in by the pipeline. The renderer does NOT read
// it from the IR — keeps the SVG layer agnostic of how selection /
// collapse state are stored upstream.
//
// `view` shape: { selectedId: string|null, collapsedIds: Set<string> }.

// Conforme o tamanho na tela (zoom × escala; bloco `view` da config): o texto ilegível
// some, o rótulo da folha primeiro (`textFrom`) e o título do container bem depois
// (`titleFrom`); de perto (`detailFrom`) aparece o `detail` do nó (spec nos), texto pequeno
// que não entra no tamanho dele, porque o zoom não muda o layout (spec navegacao).
export function renderNodes(group, ir, positions, containers, view = {}) {
  const selectedId = view.selectedId ?? null;
  const collapsedIds = view.collapsedIds || EMPTY_SET;
  const alive = new Set();
  // Escala do subdiagrama de cada nó (spec containers) e zoom da câmera: o grupo do nó é
  // desenhado nas medidas locais e reduzido por `scale(s)`; o texto some
  // quando o nó fica pequeno demais NA TELA (zoom × escala).
  const scaleOf = (id) => (view.scales && view.scales.get(id)) || 1;
  const zoom = Number.isFinite(view.zoom) ? view.zoom : 1, config = view.config || DEFAULT_CONFIG, from = config.view;

  // Container-shaped nodes first (z-order behind leaf-shaped ones).
  for (const node of ir.nodes) {
    if (!node.hasChildren) continue;
    const rect = containers.get(node.id);
    if (!rect) continue;
    alive.add(node.id);
    const el = ensureNodeEl(group, node);
    placeContainer(el, node, rect, collapsedIds.has(node.id), scaleOf(node.id), config);
    el.classList.toggle('lod-far', zoom * scaleOf(node.id) < from.titleFrom);
    el.classList.toggle('selected', node.id === selectedId);
  }
  for (const node of ir.nodes) {
    if (node.hasChildren) continue;
    const rect = positions.get(node.id);
    if (!rect) continue;
    alive.add(node.id);
    const el = ensureNodeEl(group, node);
    placeLeaf(el, node, rect, scaleOf(node.id), config);
    el.classList.toggle('lod-far', zoom * scaleOf(node.id) < from.textFrom);
    el.classList.toggle('lod-near', !!node.detail && zoom * scaleOf(node.id) >= from.detailFrom);
    el.classList.toggle('selected', node.id === selectedId);
  }

  // Reap stale.
  for (const child of Array.from(group.children)) {
    if (!alive.has(child.dataset.id)) child.remove();
  }
}

const EMPTY_SET = new Set();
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
    el.appendChild(rect);

    if (node.hasChildren) {
      const header = createSvgEl('rect');
      header.classList.add('container-header');
      el.appendChild(header);
    }

    const label = createSvgEl('text');
    label.classList.add('node-label');
    label.textContent = node.label;
    el.appendChild(label);
  });
}

// Contorno da folha (spec nos): <rect> no retângulo, <ellipse> no círculo,
// <polygon> no losango, polígono e estrela. Sempre com a classe node-rect
// (o estilo e a seleção são os mesmos). Trocar a forma troca o elemento.
function ensureShapeEl(el, form) {
  const { kind } = outline(form, 1, 1);
  let r = el.querySelector('.node-rect');
  if (r && r.tagName.toLowerCase() === kind) return r;
  const next = createSvgEl(kind);
  next.classList.add('node-rect');
  if (r) el.replaceChild(next, r); else el.insertBefore(next, el.firstChild);
  return next;
}

// Do meio de uma linha de texto à linha de base dela.
const baseOf = (text, font) => text.baseline * text[font];

function placeLeaf(el, node, world, s, config) {
  const rect = frame(el, world, s);
  const form = formOf(node, config), r = ensureShapeEl(el, form), o = outline(form, rect.width, rect.height);
  if (o.kind === 'ellipse') {
    r.setAttribute('cx', o.cx); r.setAttribute('cy', o.cy);
    r.setAttribute('rx', o.rx); r.setAttribute('ry', o.ry);
  } else if (o.kind === 'polygon') {
    r.setAttribute('points', o.points.map((p) => p.map(round).join(',')).join(' '));
  } else {
    r.setAttribute('width', rect.width);
    r.setAttribute('height', rect.height);
    r.setAttribute('rx', config.node.round);
  }
  el.dataset.shape = form.shape;
  setBorder(r, node);
  const label = el.querySelector('.node-label');
  label.setAttribute('x', rect.width / 2);
  setLabelLines(label, node.label, rect.width / 2, rect.height / 2 + baseOf(config.text, 'node'));
  setDetail(el, node, rect, config.text);
  el.setAttribute('data-layers', node.layers.join(' '));
}

// Quebra `text` em linhas de até `maxWidth` (unidades da fonte `font`), por
// palavra; `\n` força a quebra. Passando de `maxLines`, corta com reticências.
export function wrapLines(text, maxWidth, maxLines, font) {
  const out = [];
  for (const para of String(text ?? '').split('\n')) {
    let cur = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = cur ? `${cur} ${word}` : word;
      if (cur && textWidth(next, font) > maxWidth) { out.push(cur); cur = word; } else cur = next;
    }
    out.push(cur);
  }
  if (out.length <= maxLines) return out;
  const cut = out.slice(0, Math.max(0, maxLines));
  if (cut.length) cut[cut.length - 1] = `${cut[cut.length - 1].replace(/[\s.…]+$/, '')}…`;
  return cut;
}

// `detail`: texto extra sob o rótulo, visível só de perto (classe lod-near).
// Cabe no espaço que sobra entre o rótulo e a borda de baixo; o que não cabe
// é cortado. Só refaz o texto quando o conteúdo ou o tamanho do nó mudam.
function setDetail(el, node, rect, text) {
  let t = el.querySelector('.node-detail');
  if (!node.detail) { if (t) t.remove(); return; }
  if (!t) {
    t = createSvgEl('text');
    t.classList.add('node-detail');
    el.appendChild(t);
  }
  const key = [node.detail, node.label, rect.width, rect.height, text.detail, text.detailLine, text.detailPadding, text.node].join('\u0000');
  if (t.dataset.key === key) return;
  t.dataset.key = key;
  const labelLines = String(node.label ?? '').split('\n').length;
  const top = (rect.height + labelLines * LINE) / 2; // embaixo do rótulo
  const room = rect.height - text.detailPadding - top;
  // Uma fonte tão pequena o navegador não aceita: escreve-se na do nó, e reduz-se o grupo.
  const scale = text.detail / text.node, step = text.detailLine / scale;
  const lines = wrapLines(node.detail, (rect.width - 2 * text.detailPadding) / scale, Math.floor(room / text.detailLine), text.node);
  t.textContent = '';
  t.setAttribute('transform', `translate(${rect.width / 2} ${top}) scale(${scale})`);
  lines.forEach((l, i) => {
    const s = createSvgEl('tspan');
    s.setAttribute('x', 0);
    s.setAttribute('y', (i + 1 / 2) * step + baseOf(text, 'node'));
    s.textContent = l;
    t.appendChild(s);
  });
}

// Espessura da borda declarada (`border`, em unidades; 1 = a mais fina). Sem
// declaração vale o tema (CSS).
function setBorder(rectEl, node) {
  setStrokeWidth(rectEl, node.border);
}

// Rótulo centrado no nó, uma linha de texto por linha do rótulo (`\n`).
// A altura da linha é LINE (a mesma do tamanho automático do nó).
function setLabelLines(label, text, cx, base) {
  const lines = String(text ?? '').split('\n');
  if (lines.length === 1) {
    label.setAttribute('y', base);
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
  const y0 = base - ((lines.length - 1) * LINE) / 2;
  label.removeAttribute('y');
  Array.from(label.children).forEach((t, i) => {
    t.setAttribute('x', cx);
    t.setAttribute('y', y0 + i * LINE);
  });
}

function placeContainer(el, node, world, isCollapsed, s, { node: { round: corner }, container, text }) {
  const rect = frame(el, world, s);
  const r = el.querySelector('.node-rect');
  r.setAttribute('width', rect.width);
  r.setAttribute('height', rect.height);
  r.setAttribute('rx', corner);
  setBorder(r, node);
  const header = el.querySelector('.container-header');
  if (header) {
    header.setAttribute('width', rect.width);
    header.setAttribute('height', container.header);
    header.setAttribute('rx', corner);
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
    label.setAttribute('y', rect.height / 2 + baseOf(text, 'title'));
    label.setAttribute('text-anchor', 'middle');
    label.textContent = `▸ ${node.label}`;
  } else {
    label.setAttribute('x', container.titleInset);
    label.setAttribute('y', container.header / 2 + baseOf(text, 'title'));
    label.setAttribute('text-anchor', 'start');
    label.textContent = node.label;
  }
  el.setAttribute('data-layers', node.layers.join(' '));
  el.classList.toggle('collapsed', isCollapsed);
}
