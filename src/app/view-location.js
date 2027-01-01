// Onde a câmera está (spec navegacao: zoom sem porcentagem).
//
// Com escala aninhada (spec containers) não existe um "100%" do diagrama: cada
// subdiagrama tem o seu. Em vez de um número, o app diz ONDE a câmera está —
// o caminho de containers que dominam a tela — e oferece dois enquadramentos:
// "Ajustar" (a cena inteira) e "Tamanho de leitura" (o texto do lugar onde a
// câmera está no tamanho natural: zoom × escala do lugar = 1).

import { DEFAULT_CONFIG } from '../dsl/config.js';

// → { path: [ids, de fora para dentro], scale: escala do conteúdo do lugar }
// `inside`: a fração da tela que o container precisa ocupar (largura ou altura).
export function locate(ir, layout, vp, size, { inside } = DEFAULT_CONFIG.view) {
  const out = { path: [], scale: 1 };
  if (!ir || !layout || !vp || !size || !(vp.zoom > 0)) return out;
  const cx = (size.width / 2 - vp.x) / vp.zoom, cy = (size.height / 2 - vp.y) / vp.zoom;
  const kids = new Map(); // id do pai ('' = raiz) → filhos
  for (const n of ir.nodes) {
    const p = n.parent || '';
    if (!kids.has(p)) kids.set(p, []);
    kids.get(p).push(n);
  }
  let here = '';
  for (;;) {
    const next = (kids.get(here) || []).find((n) => {
      if (!kids.has(n.id)) return false; // folha, ou container recolhido
      const r = layout.containers.get(n.id);
      if (!r) return false;
      if (cx < r.x || cx > r.x + r.width || cy < r.y || cy > r.y + r.height) return false;
      return r.width * vp.zoom >= inside * size.width || r.height * vp.zoom >= inside * size.height;
    });
    if (!next) break;
    out.path.push(next.id);
    here = next.id;
  }
  if (here) {
    const child = kids.get(here)[0];
    out.scale = (layout.scales && layout.scales.get(child.id)) || 1;
  }
  return out;
}

// Texto do lugar: os rótulos do caminho, ou `root` na cena inteira.
export function locationText(ir, path, root = 'Tudo') {
  if (!path.length) return root;
  const byId = new Map(ir.nodes.map((n) => [n.id, n]));
  return path.map((id) => String(byId.get(id)?.label ?? id).replace(/\s+/g, ' ')).join(' › ');
}

// Menor escala desenhada (o subdiagrama mais fundo): define até onde dá para
// aproximar.
export function minScale(layout) {
  let m = 1;
  if (layout && layout.scales) for (const s of layout.scales.values()) if (s > 0 && s < m) m = s;
  return m;
}

// O que "Ajustar" enquadra com um elemento selecionado (spec navegacao):
// o retângulo dele e o tamanho de leitura de quem se quer ler — num nó, a
// escala do subdiagrama em que ele vive; num container, a do conteúdo dele
// (a menor entre os filhos), para que enquadrar um container deixe o que
// há dentro legível quando couber. null se o elemento não está na cena.
export function selectionFrame(layout, ir, id) {
  if (!layout || id == null) return null;
  const rect = (layout.positions && layout.positions.get(id)) || (layout.containers && layout.containers.get(id));
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
  const scales = layout.scales;
  const scaleOf = (nid) => (scales && scales.get(nid) > 0 ? scales.get(nid) : 1);
  let scale = scaleOf(id);
  if (layout.containers && layout.containers.has(id) && ir) {
    for (const n of ir.nodes) if (n.parent === id) scale = Math.min(scale, scaleOf(n.id));
  }
  return { rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, scale };
}

// O que "Ajustar" enquadra: os nós mais as regiões desenhadas de extensão
// finita (ponto, segmento, círculo, anel, retângulo, moldura). Reta é
// infinita e não entra.
export function frameBounds(layout) {
  const b = layout && layout.bounds;
  if (!b || !(b.width > 0) || !(b.height > 0)) return b || null;
  let x0 = b.x, y0 = b.y, x1 = b.x + b.width, y1 = b.y + b.height;
  const add = (ax, ay, bx, by) => {
    if (![ax, ay, bx, by].every(Number.isFinite)) return;
    x0 = Math.min(x0, ax); y0 = Math.min(y0, ay); x1 = Math.max(x1, bx); y1 = Math.max(y1, by);
  };
  for (const r of layout.regions || []) {
    const z = r.zone;
    if (!z) continue;
    switch (z.type) {
      case 'line': break;
      case 'point': add(z.x, z.y, z.x, z.y); break;
      case 'segment': add(Math.min(z.ax, z.bx), Math.min(z.ay, z.by), Math.max(z.ax, z.bx), Math.max(z.ay, z.by)); break;
      case 'circle': add(z.x - z.r, z.y - z.r, z.x + z.r, z.y + z.r); break;
      case 'ring': add(z.x - z.r1, z.y - z.r1, z.x + z.r1, z.y + z.r1); break;
      case 'polygon': for (const [x, y] of z.points) add(x, y, x, y); break;
      default: add(z.x, z.y, z.x + z.w, z.y + z.h);
    }
  }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
