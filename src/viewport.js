// Limites do zoom (spec navegacao). Sem escala aninhada: de 0,1 a 8 vezes
// o tamanho de leitura. Com ela, dá para aproximar até 8 vezes o tamanho de
// leitura do subdiagrama mais fundo (`minScale` = a menor escala desenhada).
// `view`: o bloco da config.
import { DEFAULT_CONFIG } from './dsl/config.js';

export function zoomLimits(minScale = 1, { minZoom, maxZoom, deepZoom } = DEFAULT_CONFIG.view) {
  const s = minScale > 0 && minScale < 1 ? minScale : 1;
  return { min: minZoom, max: Math.min(deepZoom, maxZoom / s) };
}

export function createViewport() {
  return { x: 0, y: 0, zoom: 1 };
}

export function screenToWorld(vp, sx, sy) {
  return { x: (sx - vp.x) / vp.zoom, y: (sy - vp.y) / vp.zoom };
}

export function worldToScreen(vp, wx, wy) {
  return { x: wx * vp.zoom + vp.x, y: wy * vp.zoom + vp.y };
}

export function zoomAt(vp, sx, sy, factor, { min, max } = zoomLimits()) {
  const w = screenToWorld(vp, sx, sy);
  vp.zoom = Math.max(min, Math.min(max, vp.zoom * factor));
  vp.x = sx - w.x * vp.zoom;
  vp.y = sy - w.y * vp.zoom;
}

export function pan(vp, dx, dy) {
  vp.x += dx;
  vp.y += dy;
}
