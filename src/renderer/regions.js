// Desenho das regiões com `draw: true` (spec regioes).
// Camada de fundo, abaixo dos containers: contorno tracejado da zona e o
// nome. Reta infinita é recortada na área visível.

import { DEFAULT_CONFIG } from '../dsl/config.js';
import { EPS } from '../rounding.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function renderRegions(group, regions, visible, { region } = DEFAULT_CONFIG) {
  while (group.firstChild) group.removeChild(group.firstChild);
  if (!regions || !regions.length) return;
  for (const r of regions) {
    const g = el('g', { class: `region region-${r.effect}`, 'data-region': r.name });
    const shapes = shapesOf(r.zone, visible, region);
    for (const s of shapes) g.appendChild(s);
    const at = labelAnchor(r.zone, visible, region.label);
    if (at) {
      const t = el('text', { class: 'region-label', x: at[0], y: at[1] });
      t.textContent = r.label;
      g.appendChild(t);
    }
    group.appendChild(g);
  }
}

// `point`: o raio do ponto desenhado.
export function shapesOf(z, visible, { point }) {
  switch (z.type) {
    case 'point':
      return [el('circle', { class: 'region-shape', cx: z.x, cy: z.y, r: point })];
    case 'segment':
      return [el('line', { class: 'region-shape', x1: z.ax, y1: z.ay, x2: z.bx, y2: z.by })];
    case 'line': {
      const seg = clipLine(z, visible);
      if (!seg) return [];
      const [x1, y1, x2, y2] = seg;
      return [el('line', { class: 'region-shape', x1, y1, x2, y2 })];
    }
    case 'circle':
      return [el('circle', { class: 'region-shape region-area', cx: z.x, cy: z.y, r: z.r })];
    case 'ring':
      return [
        el('circle', { class: 'region-shape', cx: z.x, cy: z.y, r: z.r1 }),
        el('circle', { class: 'region-shape', cx: z.x, cy: z.y, r: z.r0 }),
      ];
    case 'rect':
      return [el('rect', { class: 'region-shape region-area', x: z.x, y: z.y, width: z.w, height: z.h })];
    case 'polygon':
      return [el('polygon', { class: 'region-shape region-area', points: z.points.map((p) => p.join(',')).join(' ') })];
    case 'frame': {
      const b = Math.min(z.band, z.w / 2, z.h / 2);
      return [
        el('rect', { class: 'region-shape', x: z.x, y: z.y, width: z.w, height: z.h }),
        el('rect', { class: 'region-shape', x: z.x + b, y: z.y + b, width: z.w - 2 * b, height: z.h - 2 * b }),
      ];
    }
    default: return [];
  }
}

// O nome fica acima do contorno, a `gap` dele; no ponto, também ao lado.
function labelAnchor(z, visible, gap) {
  switch (z.type) {
    case 'point': return [z.x + 2 * gap, z.y - 2 * gap];
    case 'segment': return [Math.min(z.ax, z.bx), Math.min(z.ay, z.by) - gap];
    case 'line': {
      const seg = clipLine(z, visible);
      if (!seg) return null;
      const [x1, y1, x2, y2] = seg;
      return [Math.min(x1, x2) + gap, Math.min(y1, y2) - gap];
    }
    case 'circle': return [z.x - z.r, z.y - z.r - gap];
    case 'ring': return [z.x - z.r1, z.y - z.r1 - gap];
    case 'polygon': {
      // canto de cima à esquerda da caixa dos vértices
      const xs = z.points.map((p) => p[0]), ys = z.points.map((p) => p[1]);
      return [Math.min(...xs), Math.min(...ys) - gap];
    }
    default: return [z.x, z.y - gap];
  }
}

// Reta por a → b recortada no retângulo visível (Liang–Barsky sobre um
// segmento longo); null se não cruza a área.
export function clipLine(z, v) {
  if (!v) return null;
  const dx = z.bx - z.ax, dy = z.by - z.ay;
  const L = Math.hypot(dx, dy) || 1;
  const span = 2 * (v.width + v.height) + Math.abs(z.ax - v.x) + Math.abs(z.ay - v.y);
  const x0 = z.ax - (dx / L) * span, y0 = z.ay - (dy / L) * span;
  const x1 = z.ax + (dx / L) * span, y1 = z.ay + (dy / L) * span;
  let t0 = 0, t1 = 1;
  const ddx = x1 - x0, ddy = y1 - y0;
  for (const [p, q] of [[-ddx, x0 - v.x], [ddx, v.x + v.width - x0], [-ddy, y0 - v.y], [ddy, v.y + v.height - y0]]) {
    if (Math.abs(p) < EPS) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
    else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  return [x0 + ddx * t0, y0 + ddy * t0, x0 + ddx * t1, y0 + ddy * t1];
}

function el(tag, attrs) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
