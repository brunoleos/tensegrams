// Medidor de texto do navegador para o tamanho automático do nó
// (dsl/text-metrics.js). Mede com a fonte real do rótulo num canvas, para o
// texto caber no nó em qualquer máquina; fora do navegador (testes, bancada)
// vale a tabela determinística do próprio text-metrics.
//
// A largura é pedida em unidades do diagrama com a fonte de tamanho `font`
// unidades; no zoom 1 uma unidade é um px de CSS, então mede-se em px.

import { setTextMeasurer } from '../dsl/text-metrics.js';

// A mesma família e peso de `.node-label` (style.css).
const FAMILY = '-apple-system, "Segoe UI", Roboto, sans-serif';
const WEIGHT = 500;

export function installTextMeasurer(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return false;
  let ctx = null;
  try { ctx = doc.createElement('canvas').getContext('2d'); } catch { ctx = null; }
  if (!ctx || typeof ctx.measureText !== 'function') return false;
  const cache = new Map();
  setTextMeasurer((text, font) => {
    const key = `${font}\u0000${text}`;
    let w = cache.get(key);
    if (w === undefined) {
      ctx.font = `${WEIGHT} ${font}px ${FAMILY}`;
      w = ctx.measureText(text).width;
      if (cache.size > 5000) cache.clear();
      cache.set(key, w);
    }
    return w;
  });
  return true;
}
