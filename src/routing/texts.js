// O lugar do texto na linha da sua aresta (spec arestas): o mais perto do meio dela, sem
// cobrir nó, título de container, outro texto, outra linha, parede nem seta nenhuma. O
// colisor do texto é o retângulo dele, ali. Quem não acha lugar volta em `homeless`, e os
// nós abrem espaço para ele (layout/text-room.js).
//
// texts: [{ id, width, height, k, inside, outside }]; `inside`: o container em que a aresta
//   vive, se há um; `outside`: os containers em que o texto não entra;
// lines: Map<id, pontos da linha desenhada>; walls: as paredes, que contam como linhas;
// arrows: Map<id, [comprimento da seta em cada ponta, 0 se não há]>;
// bodies: retângulos; fixed: Map<id, caixa> dos que já têm lugar certo;
// text: o bloco da config, com as distâncias que o texto guarda e de quanto em quanto se procura.
// → { boxes: Map<id, caixa>, homeless: [id] }

import { NEAR } from '../rounding.js';
import { arrowHead, dist, grow, holds, pathLength, sub, unit } from './polyline.js';
import { crosses, segmentHits } from './search.js';

const apart = (a, b, pad) => a.x >= b.x + b.width + pad || b.x >= a.x + a.width + pad || a.y >= b.y + b.height + pad || b.y >= a.y + a.height + pad;

export function placeTexts({ texts, lines, walls = [], bodies, fixed, arrows = new Map(), text: { step, fromNode, fromLine } }) {
  const boxes = new Map(fixed), homeless = [], segments = [];
  for (const [id, line] of [...lines, ...walls.map((w) => [null, w])]) for (let i = 1; i < line.length; i++) segments.push({ id, a: line[i - 1], b: line[i] });
  const heads = [...lines].flatMap(([id, line]) => [line, [...line].reverse()].map((l, i) => headOf(l, (arrows.get(id) || [0, 0])[i])).filter(Boolean));
  const waiting = texts.filter((t) => !fixed.has(t.id) && lines.has(t.id)).map((t) => {
    const line = lines.get(t.id), reach = grow(boundsOf(line), Math.max(t.width, t.height));
    const near = [...bodies, ...(t.outside || [])].filter((b) => !apart(reach, b, 0)), others = segments.filter((s) => s.id !== t.id && segmentHits(s.a, s.b, reach));
    const sharp = heads.filter((h) => crosses(h, reach));
    const free = spotsOn(line, t, step).filter(({ box }) => (!t.inside || holds(t.inside, box)) && near.every((b) => apart(box, b, fromNode * t.k))
      && !others.some((s) => segmentHits(s.a, s.b, grow(box, fromLine * t.k)))
      && !sharp.some((h) => crosses(h, box)));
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

// A seta no começo da linha. Ela é reta, mesmo que a linha dobre antes
// do fim dela, e tem de largura o que tem de comprimento.
function headOf([p, ...rest], size) {
  const q = rest.find((w) => dist(p, w) > NEAR);
  if (!(size > 0) || !q) return null;
  return arrowHead(p, unit(sub(q, p)), size);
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
