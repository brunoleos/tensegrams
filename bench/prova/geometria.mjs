// Leitura de um desenho: o que as máquinas barram e o que só medem (spec
// prova). Funções puras sobre a geometria tirada da tela, em unidades do
// diagrama:
//   nodes:  [{ id, parent, container, rect, poly, header?, overlap: [], scale }]
//   edges:  [{ id, source, target, points: [[x, y], …], heads: ['end'], thickness, scale }]
//   labels: [{ edge, text, rect }]
// `scale` é a do subdiagrama (1 na raiz): as tolerâncias e as medidas a
// acompanham, porque dentro de um container encolhido um nó inteiro pode ser
// menor que a tolerância da raiz.

const EPS = 1;       // encostar não é cobrir
const SAME = 2.5;    // duas arestas mais perto que isto parecem uma linha só
const RUN = 10;      // menos que isto lado a lado é um cruzamento, não um trecho
const APART = 12;    // a esta distância do ponto comum, quem cruza já se separou

const scaleOf = (x) => x?.scale || 1;
const inter = (a, b, e) => a.x + e < b.x + b.width && b.x + e < a.x + a.width && a.y + e < b.y + b.height && b.y + e < a.y + a.height;
const corners = (r) => [[r.x, r.y], [r.x + r.width, r.y], [r.x + r.width, r.y + r.height], [r.x, r.y + r.height]];

// A caixa de um texto de uma linha tem folga acima das maiúsculas e, sem letra
// que desça da linha, abaixo dela. Encoberto é quando a tinta é atingida.
export function ink(rect, text) {
  const top = rect.height * 0.17, bottom = /[gjpqyçQ,;()[\]{}]/.test(text) ? 0 : rect.height * 0.19;
  return { x: rect.x, y: rect.y + top, width: rect.width, height: rect.height - top - bottom };
}

export function inPoly([x, y], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
// Onde os segmentos pq e rs se cruzam (fração de pq), ou null. Paralelos: null.
function meet(p, q, r, s) {
  const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]);
  if (d === 0) return null;
  const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d;
  const u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d;
  return t >= 0 && t < 1 && u >= 0 && u < 1 ? t : null;
}
const entersPoly = (p, q, poly) => inPoly(p, poly) || inPoly(q, poly) || poly.some((r, i) => meet(p, q, r, poly[(i + 1) % poly.length]) !== null);

// A forma do nó, menos uma beirada de `e`: quem só encosta não entra nela.
function shrunk(node, e) {
  const r = node.rect, cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const kx = Math.max(0, 1 - (2 * e) / r.width), ky = Math.max(0, 1 - (2 * e) / r.height);
  return (node.poly || corners(r)).map(([x, y]) => [cx + (x - cx) * kx, cy + (y - cy) * ky]);
}
function covers(node, r, e) {
  if (!inter(node.rect, r, e)) return false;
  const shape = shrunk(node, e), box = corners(r);
  return inPoly(shape[0], box) || box.some((p, i) => entersPoly(p, box[(i + 1) % 4], shape));
}

const dist = ([x, y], [ax, ay], [bx, by]) => {
  const l = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = l ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l)) : 0;
  return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
};
const distTo = (p, line) => { let m = Infinity; for (let i = 0; i + 1 < line.length; i++) m = Math.min(m, dist(p, line[i], line[i + 1])); return m; };
const gap = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
// O ponto a `d` do ponto `at` (no trecho i), andando para a frente ou para trás.
function along(line, i, at, d, dir) {
  let p = at;
  for (let j = dir > 0 ? i + 1 : i; j >= 0 && j < line.length; j += dir) {
    const l = gap(p, line[j]);
    if (l >= d) return [p[0] + ((line[j][0] - p[0]) * d) / l, p[1] + ((line[j][1] - p[1]) * d) / l];
    d -= l; p = line[j];
  }
  return p;
}
const angleOf = (p, q, r, s) => {
  const g = Math.abs(Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.atan2(s[1] - r[1], s[0] - r[0])) * (180 / Math.PI) % 180;
  return Math.min(g, 180 - g);
};

// Quanto `a` corre colada em `b`, em unidades da escala `s`.
function sharedLength(a, b, s) {
  let run = 0, total = 0;
  for (let i = 0; i + 1 < a.length; i++) {
    const mid = [(a[i][0] + a[i + 1][0]) / 2, (a[i][1] + a[i + 1][1]) / 2];
    if (distTo(mid, b) < SAME * s) run += gap(a[i], a[i + 1]);
    else { if (run >= RUN * s) total += run; run = 0; }
  }
  return (total + (run >= RUN * s ? run : 0)) / s;
}
// Os ângulos em que `a` cruza `b`. Duas arestas que correm juntas e se separam
// não se cruzam ali: dos dois lados do ponto, elas têm de estar afastadas.
function crossingAngles(a, b, s) {
  const out = [], apart = APART * s * Math.sin(Math.PI / 60);
  for (let i = 0; i + 1 < a.length; i++) for (let j = 0; j + 1 < b.length; j++) {
    const t = meet(a[i], a[i + 1], b[j], b[j + 1]);
    if (t === null) continue;
    const at = [a[i][0] + (a[i + 1][0] - a[i][0]) * t, a[i][1] + (a[i + 1][1] - a[i][1]) * t];
    if ([1, -1].every((dir) => distTo(along(a, i, at, APART * s, dir), b) > apart)) out.push(angleOf(a[i], a[i + 1], b[j], b[j + 1]));
  }
  return out;
}

// A ponta desenhada (renderer/edge-end-styles.js): 8 traços de comprimento e de
// largura, com a base 0,9 do comprimento atrás do fim da linha.
function headOf(e, which) {
  const pts = which === 'end' ? e.points : [...e.points].reverse(), s = scaleOf(e), size = 8 * e.thickness * s;
  const tip = pts.at(-1), from = pts.findLast((p) => gap(p, tip) > 0.25 * s);
  if (!from) return null;
  const l = gap(from, tip), ux = (tip[0] - from[0]) / l, uy = (tip[1] - from[1]) / l;
  const at = (back, side) => [tip[0] - ux * back * size - uy * side * size, tip[1] - uy * back * size + ux * side * size];
  return [tip, at(0.9, 0.5), at(0.9, -0.5)];
}

export function analyze({ nodes, edges, labels: drawn }) {
  const labels = drawn.map((l) => ({ ...l, rect: ink(l.rect, l.text) }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const line = (id) => { const s = new Set(); for (let n = byId.get(id); n; n = byId.get(n.parent)) s.add(n.id); return s; };
  const leaves = nodes.filter((n) => !n.container), boxes = nodes.filter((n) => n.container);
  const barred = [];

  nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => {
    if (line(a.id).has(b.id) || line(b.id).has(a.id)) return;
    if ((a.overlap || []).some((l) => (b.overlap || []).includes(l))) return;
    if (inter(a.rect, b.rect, EPS * Math.min(scaleOf(a), scaleOf(b)))) barred.push(`nó sobre nó: ${a.id} e ${b.id}`);
  }));

  const edge = new Map(edges.map((e) => [e.id, e]));
  labels.forEach((l, i) => {
    const e = edge.get(l.edge), what = `«${l.text}» (${e?.source} – ${e?.target})`;
    const eps = (x) => EPS * Math.min(scaleOf(e), scaleOf(x));
    const n = leaves.find((x) => covers(x, l.rect, eps(x)));
    if (n) barred.push(`texto encoberto: ${what} sob ${n.id}`);
    const c = boxes.find((x) => x.header && inter(x.header, l.rect, eps(x)));
    if (c) barred.push(`texto encoberto: ${what} no título de ${c.id}`);
    labels.slice(i + 1).forEach((m) => { if (inter(l.rect, m.rect, eps(edge.get(m.edge)))) barred.push(`texto encoberto: ${what} e «${m.text}» se cobrem`); });
  });

  // A própria aresta é recortada sob o texto dela; as outras o riscam.
  const struck = labels.filter((l) => edges.some((e) => e.id !== l.edge
    && e.points.some((q, i) => i > 0 && entersPoly(e.points[i - 1], q, corners(l.rect))))).length;

  let behindOwn = 0;
  for (const e of edges) {
    const own = new Set([...line(e.source), ...line(e.target)]);
    const pieces = e.points.slice(1).map((q, i) => [e.points[i], q]);
    for (const n of nodes) {
      const mine = n.id === e.source || n.id === e.target;
      if (own.has(n.id) && (!mine || n.container)) continue;
      const shape = shrunk(n, EPS * scaleOf(n));
      if (mine) for (const [p, q] of pieces) { if (inPoly([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], shape)) behindOwn += gap(p, q) / scaleOf(e); }
      else if (pieces.some(([p, q]) => entersPoly(p, q, shape))) barred.push(`aresta sobre nó: ${e.source} – ${e.target} sobre ${n.id}`);
    }
  }

  // Os nós são desenhados sobre as arestas: escondem também a seta da própria.
  for (const e of edges) for (const which of e.heads || []) {
    const head = headOf(e, which);
    const n = head && leaves.find((x) => { const shape = shrunk(x, EPS * scaleOf(x)); return inPoly(head[1], shape) || inPoly(head[2], shape); });
    if (n) barred.push(`seta escondida: ${e.source} – ${e.target} sob ${n.id}`);
  }

  let shared = 0, trunk = 0;
  const angles = [];
  const span = (e) => e.points.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
  const spans = new Map(edges.map((e) => [e.id, span(e)]));
  edges.forEach((a, i) => edges.slice(i + 1).forEach((b) => {
    const A = spans.get(a.id), B = spans.get(b.id), s = Math.min(scaleOf(a), scaleOf(b)), near = SAME * s;
    if (A[2] + near < B[0] || B[2] + near < A[0] || A[3] + near < B[1] || B[3] + near < A[1]) return;
    const together = sharedLength(a.points, b.points, s);
    // Arestas do mesmo nó podem sair juntas: é um tronco, e conta à parte.
    if ([a.source, a.target].some((x) => x === b.source || x === b.target)) trunk += together;
    else { shared += together; angles.push(...crossingAngles(a.points, b.points, s)); }
  }));

  return {
    barrado: barred,
    medidas: {
      trechoComum: Math.round(shared), tronco: Math.round(trunk), cruzamentos: angles.length,
      menorAngulo: angles.length ? Math.round(Math.min(...angles)) : null, atrasDoProprioNo: Math.round(behindOwn), textosRiscados: struck,
    },
  };
}
