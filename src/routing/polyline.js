// Contas de ponto, direção e linha quebrada usadas pelo roteamento.

import { EPS, POINT, THIN } from '../rounding.js';

export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const dot = (a, b) => a.x * b.x + a.y * b.y;
export const cross = (a, b) => a.x * b.y - a.y * b.x;
export const along = (p, d, t) => ({ x: p.x + d.x * t, y: p.y + d.y * t });
export const unit = (v) => { const l = Math.hypot(v.x, v.y); return l < EPS ? null : { x: v.x / l, y: v.y / l }; };
export const angleBetween = (a, b) => Math.atan2(Math.abs(cross(a, b)), dot(a, b));

// Gira `n` em direção a `u` até no máximo `max` radianos.
export function clampToward(n, u, max) {
  if (angleBetween(n, u) <= max + EPS) return u;
  const t = cross(n, u) >= 0 ? max : -max, c = Math.cos(t), s = Math.sin(t);
  return { x: n.x * c - n.y * s, y: n.x * s + n.y * c };
}

export const centerOf = (r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
export const grow = (r, pad) => ({ x: r.x - pad, y: r.y - pad, width: r.width + pad * 2, height: r.height + pad * 2 });

// A seta que tem a ponta em `p` e a base na direção `u`, como uma linha: o contorno e o
// eixo, para achar também quem está todo dentro dela. A largura é igual ao comprimento.
export function arrowHead(p, u, size) {
  const base = along(p, u, size), side = { x: -u.y, y: u.x };
  return [p, along(base, side, size / 2), along(base, side, -size / 2), p, base];
}

// O contorno de um retângulo, como uma linha fechada.
export const wallOf = (r) => [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]].map(([x, y]) => ({ x: r.x + x * r.width, y: r.y + y * r.height }));

export const pathLength = (line) => line.reduce((s, p, i) => s + (i ? dist(line[i - 1], p) : 0), 0);

// `r` contém `q` inteiro?
export const holds = (r, q) => r.x <= q.x && r.y <= q.y && r.x + r.width >= q.x + q.width && r.y + r.height >= q.y + q.height;

// Distância de um ponto a um retângulo (0 dentro dele), pelo maior dos dois eixos:
// é a folga com que o retângulo pode crescer sem o ponto cair no interior.
export const gapTo = (p, r) => Math.max(0, r.x - p.x, p.x - r.x - r.width, r.y - p.y, p.y - r.y - r.height);

// Numa linha de trechos horizontais e verticais, tira os degraus menores que `least`: os
// que nascem de duas bordas quase iguais, e que só se veem como defeito. Anda o trecho do
// lado que não termina numa das pontas, que ficam onde estão.
export function straighten(points, least) {
  const straight = (p, a, b) => a && b && ((a.x === p.x && p.x === b.x) || (a.y === p.y && p.y === b.y));
  const P = points.filter((p, i) => !straight(p, points[i - 1], points[i + 1])).map((p) => ({ ...p }));
  for (let i = 1; i + 2 < P.length; i++) {
    const p = P[i], q = P[i + 1], step = sub(q, p), a = sub(p, P[i - 1]), b = sub(P[i + 2], q), long = dist(p, q);
    if (long >= least || long === 0 || Math.abs(dot(a, step)) > EPS || Math.abs(dot(b, step)) > EPS || dot(a, b) <= 0) continue;
    if (i > 1) { P[i - 1].x += step.x; P[i - 1].y += step.y; } else if (i + 2 < P.length - 1) { P[i + 2].x -= step.x; P[i + 2].y -= step.y; } else continue;
    P.splice(i > 1 ? i : i + 1, 1);
    i = Math.max(0, i - 2);
  }
  return P;
}

// Tira pontos repetidos e os que estão na reta entre os vizinhos.
export function simplify(points) {
  const out = [];
  points.forEach((p, i) => {
    if (out.length && dist(out.at(-1), p) < POINT) { if (i === points.length - 1 && out.length > 1) out[out.length - 1] = p; else if (i === points.length - 1) out.push(p); return; }
    out.push(p);
  });
  for (let i = out.length - 2; i > 0; i--) {
    const a = out[i - 1], b = out[i], c = out[i + 1];
    // distância de b à reta a–c, e b entre os dois
    if (Math.abs(cross(sub(c, a), sub(b, a))) <= THIN * dist(a, c) && dot(sub(b, a), sub(c, b)) >= 0) out.splice(i, 1);
  }
  return out;
}
