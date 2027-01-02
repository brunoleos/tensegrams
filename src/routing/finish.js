// O acabamento da linha (spec arestas): os vértices de `straight` e `manhattan`
// viram arcos, e `curved` troca a linha por uma curva sem vértice.

import { along, cross, dist, dot, sub, unit } from './polyline.js';
import { crosses } from './search.js';
import { boxOf, nearby } from './end-body.js';
import { DEFAULT_CONFIG } from '../dsl/config.js';
import { EPS, THIN } from '../rounding.js';

// Raio de cada vértice interno: o pedido, ou o maior que cabe. O arco não passa
// da metade do trecho vizinho, não alcança o corpo das pontas (`ends`: [início, fim]) nem
// encosta num nó (`rects`). `seen`: a menor diferença que se vê; `samples`, em quantos pontos
// se confere onde o arco passa.
export function cornerRadii(points, radius, ends, rects, seen, samples = DEFAULT_CONFIG.curve.samples) {
  const last = points.length - 1, out = [];
  for (let i = 1; i < last; i++) {
    const p = points[i], a = unit(sub(points[i - 1], p)), b = unit(sub(points[i + 1], p));
    if (!a || !b) { out.push(0); continue; }
    // o arco tangencia os dois trechos a `t` do vértice: t = r · tan(giro / 2)
    const tan = Math.tan((Math.PI - Math.atan2(Math.abs(cross(a, b)), dot(a, b))) / 2);
    const room = (j) => { const l = dist(p, points[j]); return j === 0 ? l - ends[0] : j === last ? l - ends[1] : l / 2; };
    let t = Math.max(0, Math.min(radius * tan, room(i - 1), room(i + 1)));
    // o arco fica dentro do triângulo do vértice: quem não toca a caixa dele não conta
    const corner = boxOf([p, along(p, a, t), along(p, b, t)]), close = rects.filter((r) => nearby(corner, r));
    const hits = (t) => close.length > 0 && close.some(((arc) => (r) => crosses(arc, r))(arcOf(p, a, b, t, samples)));
    if (hits(t)) {
      let free = 0;
      while (t - free > seen) { const half = (free + t) / 2; if (hits(half)) t = half; else free = half; }
      t = free;
    }
    out.push(tan > EPS ? t / tan : 0);
  }
  return out;
}

// O arco que troca o vértice `p`, de `t` antes dele a `t` depois, em `n` trechos retos.
function arcOf(p, a, b, t, n) {
  const out = [], from = along(p, a, t), to = along(p, b, t), w = Math.sqrt((1 - dot(a, b)) / 2);
  for (let i = 0; i <= n; i++) {
    const f = i / n, u = 1 - f, [x, y, z] = [u * u, 2 * u * f * w, f * f], all = x + y + z;
    out.push({ x: (x * from.x + y * p.x + z * to.x) / all, y: (x * from.y + y * p.y + z * to.y) / all });
  }
  return out;
}

// Curva pelos vértices da linha: [[c1, c2, fim]…], cúbicas emendadas com a mesma
// tangente. Sai e chega na direção dos tocos (`da`, `db`, para fora dos nós), com
// ao menos o comprimento deles. Se encostaria num nó, ganha pontos no meio dos
// trechos e fica mais perto da linha, que já o contorna. `how`: o bloco `curve` da config.
export function curveOf(points, da, db, stubs, rects, how) {
  const p = points[0], q = points.at(-1);
  // os fins de toco não são passagem: a curva já sai na direção deles
  let through = points.slice(1, -1).filter((w) => !onStub(w, p, da, stubs[0]) && !onStub(w, q, db, stubs[1]));
  for (let k = 0; ; k++) {
    const line = [p, ...through, q], curve = hermite(line, da, db, stubs, how.lever);
    if (k === how.refine || !rects.some((r) => crosses(sampled(p, curve, how.samples), r))) return curve;
    const full = k === 0 ? points : line;
    through = full.slice(1).flatMap((w, i) => [{ x: (full[i].x + w.x) / 2, y: (full[i].y + w.y) / 2 }, ...(i + 2 < full.length ? [w] : [])]);
  }
}
const onStub = (w, p, d, stub) => { const v = sub(w, p); return Math.abs(cross(d, v)) < THIN && dot(d, v) >= 0 && dot(d, v) <= stub + THIN; };

function hermite(line, da, db, stubs, lever) {
  const last = line.length - 1;
  // direção em cada ponto: a do toco nas pontas; no meio, a dos dois vizinhos
  const dir = line.map((w, i) => (i === 0 ? da : i === last ? { x: -db.x, y: -db.y } : unit(sub(line[i + 1], line[i - 1])) || da));
  return line.slice(1).map((w, i) => {
    const v = line[i], l = dist(v, w), k = last === 1 ? lever : 1 / 3;
    // na ponta, a alavanca é ao menos o toco, sem passar do meio do trecho
    const c1 = i === 0 ? Math.max(l * k, Math.min(stubs[0], l / 2)) : l * k, c2 = i + 1 === last ? Math.max(l * k, Math.min(stubs[1], l / 2)) : l * k;
    return [along(v, dir[i], c1), along(w, dir[i + 1], -c2), w];
  });
}

export function sampled(from, curve, n = DEFAULT_CONFIG.curve.samples) {
  const out = [from];
  let a = from;
  for (const [b, c, d] of curve) {
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      out.push({ x: w[0] * a.x + w[1] * b.x + w[2] * c.x + w[3] * d.x, y: w[0] * a.y + w[1] * b.y + w[2] * c.y + w[3] * d.y });
    }
    a = d;
  }
  return out;
}
