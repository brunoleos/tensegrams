// O texto desliza na linha da sua aresta (spec arestas): fica no lugar livre mais
// perto do meio dela, sem cobrir nó, título de container, outro texto nem outra
// linha. Quem não acha lugar volta em `homeless`: a rota se refaz pelo espaço que o
// motor guardou para ele.
//
// texts: [{ id, width, height, k }]; lines: Map<id, pontos da linha desenhada>;
// bodies: retângulos; fixed: Map<id, caixa> dos que não deslizam.
// → { boxes: Map<id, caixa>, homeless: [id] }

import { LINE } from '../dsl/line.js';
import { dist, grow } from './polyline.js';
import { segmentHits } from './search.js';

const STEP = LINE / 4;       // de quanto em quanto se experimenta
const FROM_BODY = LINE / 4;  // distâncias que o texto guarda
const FROM_LINE = LINE / 8;

const apart = (a, b, pad) => a.x >= b.x + b.width + pad || b.x >= a.x + a.width + pad || a.y >= b.y + b.height + pad || b.y >= a.y + a.height + pad;

export function placeTexts({ texts, lines, bodies, fixed }) {
  const boxes = new Map(fixed), homeless = [], segments = [];
  for (const [id, line] of lines) for (let i = 1; i < line.length; i++) segments.push({ id, a: line[i - 1], b: line[i] });
  const waiting = texts.filter((t) => !fixed.has(t.id) && lines.has(t.id)).map((t) => {
    const line = lines.get(t.id), reach = grow(boundsOf(line), Math.max(t.width, t.height));
    const near = bodies.filter((b) => !apart(reach, b, 0)), others = segments.filter((s) => s.id !== t.id && segmentHits(s.a, s.b, reach));
    const free = spotsOn(line, t).filter(({ box }) => near.every((b) => apart(box, b, FROM_BODY * t.k))
      && !others.some((s) => segmentHits(s.a, s.b, grow(box, FROM_LINE * t.k))));
    return { t, line, free: free.sort((p, q) => p.off - q.off) };
  });
  // Primeiro quem tem menos escolha.
  waiting.sort((p, q) => p.free.length - q.free.length);
  for (const { t, line, free } of waiting) {
    const spot = free.find(({ box }) => [...boxes.values()].every((b) => apart(box, b, FROM_LINE * t.k)));
    if (!spot) homeless.push(t.id);
    boxes.set(t.id, (spot || spotsOn(line, t).reduce((m, s) => (s.off < m.off ? s : m))).box);
  }
  return { boxes, homeless };
}

function boundsOf(line) {
  const xs = line.map((p) => p.x), ys = line.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

// Os lugares da linha, com a distância de cada um ao meio dela.
function spotsOn(line, { width, height, k }) {
  const out = [], total = line.reduce((s, p, i) => s + (i ? dist(line[i - 1], p) : 0), 0);
  let run = 0;
  for (let i = 1; i < line.length; i++) {
    const p = line[i - 1], q = line[i], long = dist(p, q), n = Math.max(1, Math.round(long / (STEP * k)));
    for (let j = 0; j <= n; j++) {
      const f = j / n, x = p.x + (q.x - p.x) * f, y = p.y + (q.y - p.y) * f;
      out.push({ off: Math.abs(run + long * f - total / 2), box: { x: x - width / 2, y: y - height / 2, width, height } });
    }
    run += long;
  }
  return out;
}
