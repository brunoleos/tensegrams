// Regiões de atração-repulsão (docs/ESPECIFICACAO.md, seção 6).
//
// Uma região é uma ZONA (o núcleo: ponto, reta, segmento, círculo, anel,
// retângulo, moldura ou polígono) com um ALCANCE (`reach`, a largura da rampa em volta
// do núcleo), um EFEITO (atrair ou repelir) e uma INTENSIDADE (`k`, ou
// rígida). Age sobre o CENTRO dos nós.
//
// Perfil (zona de força do ADR-0011, medido no playground de física): força
// linear e limitada. Atrair: zero dentro do núcleo, sobe em linha reta na
// rampa e fica em `k` além do alcance. Repelir: `k` dentro do núcleo (para a
// saída mais curta), cai em linha reta até zero na borda do alcance.
// `reach: 0` vira degrau (o que o ADR-0011 mediu tremendo; por isso o padrão
// tem rampa).
//
// Este módulo é puro (geometria e perfil); o motor monta os contribuintes em
// compile-world.js.

import { LINE } from '../dsl/text-metrics.js';

export const DEFAULT_REACH = 7.5 * LINE;
export const DEFAULT_K = 4;
const EPS = 1e-9;

// Consulta à zona: `inside` (o ponto está no núcleo), `nx, ny` (o ponto mais
// próximo do núcleo, ou, de dentro de um núcleo com área, o ponto mais
// próximo da borda: a saída) e `d` (distância até o núcleo; 0 dentro).
// `ox, oy`: deslocamento da âncora (a zona é relativa a ela).
export function queryZone(z, px, py, ox = 0, oy = 0) {
  const x = px - ox, y = py - oy;
  let r;
  switch (z.type) {
    case 'point': r = nearestPoint(z.x, z.y, x, y); break;
    case 'line': r = nearestLine(z, x, y, false); break;
    case 'segment': r = nearestLine(z, x, y, true); break;
    case 'circle': r = nearestAnnulus(z.x, z.y, 0, z.r, x, y); break;
    case 'ring': r = nearestAnnulus(z.x, z.y, z.r0, z.r1, x, y); break;
    case 'rect': r = nearestRect(z.x, z.y, z.w, z.h, x, y); break;
    case 'frame': r = nearestFrame(z, x, y); break;
    case 'polygon': r = nearestPolygon(z.points, x, y); break;
    default: throw new Error(`zona desconhecida: ${z.type}`);
  }
  r.nx += ox; r.ny += oy;
  return r;
}

function nearestPoint(cx, cy, x, y) {
  const d = Math.hypot(x - cx, y - cy);
  return { inside: d < EPS, nx: cx, ny: cy, d };
}

// Reta (infinita) ou segmento por a → b.
function nearestLine(z, x, y, clamp) {
  const vx = z.bx - z.ax, vy = z.by - z.ay;
  const L2 = vx * vx + vy * vy || EPS;
  let t = ((x - z.ax) * vx + (y - z.ay) * vy) / L2;
  if (clamp) t = Math.max(0, Math.min(1, t));
  const nx = z.ax + vx * t, ny = z.ay + vy * t;
  const d = Math.hypot(x - nx, y - ny);
  return { inside: d < EPS, nx, ny, d };
}

// Disco (r0 = 0) ou anel r0 ≤ |p − c| ≤ r1.
function nearestAnnulus(cx, cy, r0, r1, x, y) {
  const dx = x - cx, dy = y - cy;
  const rr = Math.hypot(dx, dy);
  const ux = rr < EPS ? 1 : dx / rr, uy = rr < EPS ? 0 : dy / rr;
  if (rr < r0) return { inside: false, nx: cx + ux * r0, ny: cy + uy * r0, d: r0 - rr };
  if (rr > r1) return { inside: false, nx: cx + ux * r1, ny: cy + uy * r1, d: rr - r1 };
  // Dentro: a saída é a borda mais próxima (a de dentro só existe num anel).
  const toOuter = r1 - rr, toInner = r0 > 0 ? rr - r0 : Infinity;
  const rb = toOuter <= toInner ? r1 : r0;
  return { inside: true, nx: cx + ux * rb, ny: cy + uy * rb, d: 0 };
}

function nearestRect(rx, ry, w, h, x, y) {
  const x1 = rx + w, y1 = ry + h;
  if (x >= rx && x <= x1 && y >= ry && y <= y1) {
    const exits = [[x - rx, rx, y], [x1 - x, x1, y], [y - ry, x, ry], [y1 - y, x, y1]];
    let best = exits[0];
    for (const e of exits) if (e[0] < best[0]) best = e;
    return { inside: true, nx: best[1], ny: best[2], d: 0 };
  }
  const nx = Math.max(rx, Math.min(x1, x)), ny = Math.max(ry, Math.min(y1, y));
  return { inside: false, nx, ny, d: Math.hypot(x - nx, y - ny) };
}

// Moldura: a faixa de largura `band` junto à borda de dentro do retângulo.
function nearestFrame(z, x, y) {
  const outer = nearestRect(z.x, z.y, z.w, z.h, x, y);
  if (!outer.inside) return outer;
  const b = Math.min(z.band, z.w / 2, z.h / 2);
  const ix = z.x + b, iy = z.y + b, iw = z.w - 2 * b, ih = z.h - 2 * b;
  const strictlyInner = x > ix && x < ix + iw && y > iy && y < iy + ih;
  if (!strictlyInner) {
    // Na faixa: a saída é a borda (de fora ou de dentro) mais próxima.
    const inner = nearestRect(ix, iy, iw, ih, x, y);
    const toInner = inner.inside ? Math.min(x - ix, ix + iw - x, y - iy, iy + ih - y) : Infinity;
    const toOuter = Math.hypot(x - outer.nx, y - outer.ny);
    if (toInner < toOuter) {
      const r = nearestRect(ix, iy, iw, ih, x, y);
      return { inside: true, nx: r.nx, ny: r.ny, d: 0 };
    }
    return { inside: true, nx: outer.nx, ny: outer.ny, d: 0 };
  }
  // No miolo vazio: fora do núcleo; o mais próximo é a borda de dentro.
  const r = nearestRect(ix, iy, iw, ih, x, y);
  const d = Math.hypot(x - r.nx, y - r.ny);
  return { inside: false, nx: r.nx, ny: r.ny, d };
}

// Polígono: dentro pela regra par-ímpar; o ponto mais próximo é o da borda
// (de dentro, é a saída mais curta).
function nearestPolygon(pts, x, y) {
  let inside = false, best = Infinity, nx = pts[0][0], ny = pts[0][1];
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j], [bx, by] = pts[i];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    const vx = bx - ax, vy = by - ay;
    const L2 = vx * vx + vy * vy;
    const t = L2 < EPS ? 0 : Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L2));
    const px = ax + vx * t, py = ay + vy * t;
    const d = Math.hypot(x - px, y - py);
    if (d < best) { best = d; nx = px; ny = py; }
  }
  return inside ? { inside: true, nx, ny, d: 0 } : { inside: false, nx, ny, d: best };
}

// Força do perfil linear limitado sobre um ponto p, dada a consulta q.
// Devolve [fx, fy] (sem o fator alpha).
export function regionForce(effect, k, reach, q, px, py) {
  if (effect === 'repel') {
    if (q.inside) {
      const ex = q.nx - px, ey = q.ny - py, el = Math.hypot(ex, ey);
      // Exatamente sobre um núcleo sem área (ponto, reta): sai pela direção
      // fixa +x, determinística.
      if (el < EPS) return [k, 0];
      return [(ex / el) * k, (ey / el) * k];
    }
    if (reach <= 0 || q.d >= reach) return [0, 0];
    const m = k * (1 - q.d / reach);
    return [((px - q.nx) / q.d) * m, ((py - q.ny) / q.d) * m];
  }
  if (q.inside || q.d < EPS) return [0, 0];
  const m = reach <= 0 ? k : k * Math.min(q.d / reach, 1);
  return [((q.nx - px) / q.d) * m, ((q.ny - py) / q.d) * m];
}

// Projeção da regra rígida: para onde levar o centro do nó. Atrair: ao ponto
// mais próximo do núcleo. Repelir: para fora do alcance (núcleo + reach),
// pela saída mais curta. Devolve null quando já cumpre.
export function rigidTarget(effect, reach, q, px, py) {
  if (effect === 'repel') {
    const r = Math.max(reach, 0);
    if (q.inside) {
      const ex = q.nx - px, ey = q.ny - py, el = Math.hypot(ex, ey);
      const ux = el < EPS ? 1 : ex / el, uy = el < EPS ? 0 : ey / el;
      return [q.nx + ux * r, q.ny + uy * r];
    }
    if (q.d >= r) return null;
    return [q.nx + ((px - q.nx) / q.d) * r, q.ny + ((py - q.ny) / q.d) * r];
  }
  if (q.inside) return null;
  return [q.nx, q.ny];
}

// Zona efetiva da regra rígida de ATRAIR para um nó com meia-extensão
// (hw, hh): círculo e retângulo encolhem para o nó caber inteiro dentro.
export function shrinkForNode(z, hw, hh) {
  if (z.type === 'rect') {
    const w = Math.max(0, z.w - 2 * hw), h = Math.max(0, z.h - 2 * hh);
    return { ...z, x: z.x + (z.w - w) / 2, y: z.y + (z.h - h) / 2, w, h };
  }
  if (z.type === 'circle') return { ...z, r: Math.max(0, z.r - Math.max(hw, hh)) };
  return z;
}
