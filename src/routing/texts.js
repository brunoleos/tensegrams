// O lugar do texto na linha da sua aresta (spec arestas): o mais perto do meio dela, sem
// cobrir nó, título de container, outro texto, outra linha, parede nem ponta nenhuma. O
// colisor do texto é o retângulo dele, ali. Quem não acha lugar volta em `homeless`, e os
// nós abrem espaço para ele (layout/room.js).
//
// texts: [{ id, width, height, k, inside, outside }]; `inside`: o container em que a aresta
//   vive, se há um; `outside`: os containers em que o texto não entra;
// lines: Map<id, pontos da linha desenhada>; walls: as paredes, que contam como linhas;
// ends: os corpos das pontas, [{ at, box }] (end-body.js);
// bodies: retângulos; fixed: Map<id, caixa> dos que já têm lugar certo;
// text: o bloco da config, com as distâncias que o texto guarda e de quanto em quanto se procura.
// → { boxes: Map<id, caixa>, homeless: [id] }

import { NEAR } from '../rounding.js';
import { dist, grow, holds, pathLength } from './polyline.js';
import { cornersOf, nearby, overlaps } from './end-body.js';
import { segmentHits } from './search.js';

const apart = (a, b, pad) => a.x >= b.x + b.width + pad || b.x >= a.x + a.width + pad || a.y >= b.y + b.height + pad || b.y >= a.y + a.height + pad;

export function placeTexts({ texts, lines, walls = [], bodies, fixed, ends = [], text: { step, fromNode, fromLine } }) {
  const boxes = new Map(fixed), homeless = [], segments = [];
  for (const [id, line] of [...lines, ...walls.map((w) => [null, w])]) for (let i = 1; i < line.length; i++) segments.push({ id, a: line[i - 1], b: line[i] });
  const waiting = texts.filter((t) => !fixed.has(t.id) && lines.has(t.id)).map((t) => {
    const line = lines.get(t.id), reach = grow(boundsOf(line), Math.max(t.width, t.height));
    const near = [...bodies, ...(t.outside || [])].filter((b) => !apart(reach, b, 0)), others = segments.filter((s) => s.id !== t.id && segmentHits(s.a, s.b, reach));
    const close = ends.filter((b) => nearby(b.box, reach));
    const free = spotsOn(line, t, step).filter(({ box }) => (!t.inside || holds(t.inside, box)) && near.every((b) => apart(box, b, fromNode * t.k))
      && !others.some((s) => segmentHits(s.a, s.b, grow(box, fromLine * t.k)))
      && !close.some((b) => { const own = grow(box, fromLine * t.k); return nearby(b.box, own) && overlaps(b.at, cornersOf(own)); }));
    return { t, line, free: free.sort((p, q) => p.off - q.off) };
  });
  // Primeiro quem tem menos escolha.
  waiting.sort((p, q) => p.free.length - q.free.length);
  for (const { t, line, free } of waiting) {
    const spot = free.find(({ box }) => [...boxes].every(([, b]) => apart(box, b, fromLine * t.k)));
    if (!spot) homeless.push(t.id);
    boxes.set(t.id, (spot || spotsOn(line, t, step).reduce((m, s) => (s.off < m.off ? s : m))).box);
  }
  return { boxes, homeless };
}

function boundsOf(line) {
  const xs = line.map((p) => p.x), ys = line.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

// Os lugares da linha, com a distância de cada um ao meio dela.
function spotsOn(line, { width, height, k }, step) {
  const out = [], total = pathLength(line);
  let run = 0;
  for (let i = 1; i < line.length; i++) {
    const p = line[i - 1], q = line[i], long = dist(p, q), n = Math.max(1, Math.round(long / (step * k)));
    for (let j = 0; j <= n; j++) {
      const f = j / n, x = p.x + (q.x - p.x) * f, y = p.y + (q.y - p.y) * f;
      out.push({ off: Math.abs(run + long * f - total / 2), box: { x: x - width / 2, y: y - height / 2, width, height } });
    }
    run += long;
  }
  return out;
}
