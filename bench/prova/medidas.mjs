// Legibilidade de um desenho, em dois grupos (spec posicionamento): o que o motor
// otimiza (`cabo`) e o que o leitor sente e ele não otimiza (`leitor`). Só medem:
// quem aprova um diagrama é o autor. Funções puras; comprimentos em linhas de
// texto, na escala em que cada aresta vive.
//
// As medidas dos nós vêm do HOLA (Kieffer e outros, 2016), em que pessoas
// arrumaram à mão diagramas ortogonais e outras escolheram os melhores.
//
//   nodes: [{ id, parent, container, rect, scale, title? }]   title: caixa do título
//   edges: [{ id, source, target, scale, points: [{ x, y }], text?: rect, curve? }]
//   `curve`: os pontos são amostras de uma curva, que não tem dobras
import { LINE } from '../../src/dsl/line.js';

// `melhor`: 1 = quanto maior, melhor. `base`: quanto uma mudança pequena vale perto
// de zero, para comparar por razão. `media`: fração por cena, e não contagem.
export const MEDIDAS = {
  comprimento: { grupo: 'cabo', melhor: -1, base: 10 },
  dobras: { grupo: 'cabo', melhor: -1, base: 3 },
  cruzamentos: { grupo: 'leitor', melhor: -1, base: 2 },
  linhaSobreLinha: { grupo: 'leitor', melhor: -1, base: 10 },
  textosRuins: { grupo: 'leitor', melhor: -1, base: 1 },
  titulosRiscados: { grupo: 'leitor', melhor: -1, base: 1 },
  piorAresta: { grupo: 'leitor', melhor: -1, base: 2, media: true },
  grade: { grupo: 'leitor', melhor: 1, base: 0.1, media: true },
  compacto: { grupo: 'leitor', melhor: 1, base: 0.02, media: true },
  simetria: { grupo: 'leitor', melhor: 1, base: 0.1, media: true },
  irregular: { grupo: 'leitor', melhor: -1, base: 0.1, media: true },
  stress: { grupo: 'leitor', melhor: -1, base: 0.03, media: true },
};

const NEAR = 0.5 * LINE;      // mais perto que isto, duas linhas se confundem
const ALIGNED = 0.25 * LINE;  // desalinho que não se vê
const TEXT_PAD = LINE / 8;    // linha alheia a esta distância já risca o texto

const sum = (a) => a.reduce((x, y) => x + y, 0);
const center = (r) => [r.x + r.width / 2, r.y + r.height / 2];
const grow = (r, m) => ({ x: r.x - m, y: r.y - m, width: r.width + 2 * m, height: r.height + 2 * m });
const covers = (a, b, e = 0.5) => a.x + e < b.x + b.width && b.x + e < a.x + a.width && a.y + e < b.y + b.height && b.y + e < a.y + a.height;

function segmentsOf(points) {
  return points.slice(1).map((q, i) => ({ p: points[i], q, long: Math.hypot(q.x - points[i].x, q.y - points[i].y) })).filter((s) => s.long > 1e-6);
}
// O trecho passa pelo interior do retângulo? (Liang–Barsky)
function hits({ p, q }, r) {
  let t0 = 0, t1 = 1;
  for (const [a, d, lo, hi] of [[p.x, q.x - p.x, r.x, r.x + r.width], [p.y, q.y - p.y, r.y, r.y + r.height]]) {
    if (Math.abs(d) < 1e-9) { if (a <= lo || a >= hi) return false; continue; }
    const u = (lo - a) / d, v = (hi - a) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 < t1;
}
const turn = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
// Cruzam-se no meio dos dois? Tocar a ponta não conta.
function crossed(g, h) {
  const side = (s, r) => turn(s.p, s.q, r) / s.long;
  const a = side(g, h.p), b = side(g, h.q), c = side(h, g.p), d = side(h, g.q);
  return Math.min(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d)) > 0.5 && a * b < 0 && c * d < 0;
}
// Quanto dois trechos paralelos correm juntos, a menos de `near` um do outro.
function together(g, h, near) {
  const u = { x: (g.q.x - g.p.x) / g.long, y: (g.q.y - g.p.y) / g.long };
  if (Math.abs(turn({ x: 0, y: 0 }, u, { x: (h.q.x - h.p.x) / h.long, y: (h.q.y - h.p.y) / h.long })) > 0.02) return 0;
  const at = (r) => [(r.x - g.p.x) * u.x + (r.y - g.p.y) * u.y, Math.abs((r.x - g.p.x) * u.y - (r.y - g.p.y) * u.x)];
  const [a, d] = at(h.p), [b, e] = at(h.q);
  if (Math.max(d, e) >= near) return 0;
  const run = Math.min(g.long, Math.max(a, b)) - Math.max(0, Math.min(a, b));
  return run > near ? run : 0;
}

export function medidas({ nodes, edges }) {
  const byId = new Map(nodes.map((n) => [n.id, n])), leaves = nodes.filter((n) => !n.container);
  const lines = edges.map((e) => ({ ...e, segments: segmentsOf(e.points), loop: e.source === e.target, crossings: 0, shared: 0, bad: false }));
  const plain = lines.filter((e) => !e.loop);
  let cruzamentos = 0, linhaSobreLinha = 0;
  lines.forEach((a, i) => lines.slice(i + 1).forEach((b) => {
    const k = Math.min(a.scale, b.scale);
    for (const g of a.segments) for (const h of b.segments) {
      if (crossed(g, h)) { cruzamentos++; a.crossings++; b.crossings++; continue; }
      const run = together(g, h, NEAR * k) / LINE / k;
      if (run) { linhaSobreLinha += run; a.shared += run; b.shared += run; }
    }
  }));
  // Texto ruim: sob um nó ou outro texto, riscado por outra linha, ou fora da sua.
  const texts = lines.filter((e) => e.text);
  for (const e of texts) {
    const box = grow(e.text, TEXT_PAD * e.scale);
    e.bad = leaves.some((n) => covers(e.text, n.rect)) || texts.some((o) => o !== e && covers(e.text, o.text))
      || lines.some((o) => o !== e && o.segments.some((s) => hits(s, box))) || !e.segments.some((s) => hits(s, e.text));
  }
  const titulosRiscados = sum(nodes.filter((n) => n.title).map((n) => lines.filter((e) => e.segments.some((s) => hits(s, n.title))).length));
  const bends = (e) => (e.curve ? 0 : Math.max(0, e.segments.length - 1));
  const hard = plain.map((e) => bends(e) + e.crossings + (e.shared > 0 ? 2 : 0) + (e.bad ? 2 : 0));

  const at = leaves.map((n) => center(n.rect)), n = at.length || 1;
  const inRow = at.filter((p) => [0, 1].some((a) => at.filter((q) => Math.abs(q[a] - p[a]) <= ALIGNED).length >= 3)).length;
  const lengths = plain.flatMap((e) => e.segments.map((s) => s.long / e.scale)), mean = sum(lengths) / (lengths.length || 1);
  return {
    comprimento: sum(lengths) / LINE,
    dobras: sum(plain.map(bends)),
    cruzamentos, linhaSobreLinha,
    textosRuins: texts.filter((e) => e.bad).length,
    titulosRiscados,
    piorAresta: Math.max(0, ...hard),
    grade: inRow / n,
    compacto: compactness(nodes, leaves, lines),
    simetria: symmetry(at) / n,
    irregular: mean ? Math.sqrt(sum(lengths.map((l) => (l - mean) ** 2)) / lengths.length) / mean : 0,
    stress: stress(leaves, at, edges.filter((e) => byId.has(e.source) && byId.has(e.target))),
  };
}

// Área dos nós sobre a do desenho inteiro.
function compactness(nodes, leaves, lines) {
  const xs = [], ys = [];
  for (const r of [...nodes.map((n) => n.rect), ...lines.flatMap((e) => (e.text ? [e.text] : []))]) { xs.push(r.x, r.x + r.width); ys.push(r.y, r.y + r.height); }
  for (const e of lines) for (const p of e.points) { xs.push(p.x); ys.push(p.y); }
  const area = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  return area > 0 ? sum(leaves.map((n) => n.rect.width * n.rect.height)) / area : 0;
}
// Quantos nós têm par (ou são o próprio par) no melhor eixo, vertical ou horizontal.
function symmetry(at) {
  let best = 0;
  for (const a of [0, 1]) {
    const axes = new Set(at.flatMap((p, i) => at.slice(i).map((q) => Math.round((p[a] + q[a]) / ALIGNED) * (ALIGNED / 2))));
    for (const m of axes) best = Math.max(best, at.filter((p) => at.some((q) => Math.abs(q[a] - 2 * m + p[a]) <= 2 * ALIGNED && Math.abs(q[1 - a] - p[1 - a]) <= 2 * ALIGNED)).length);
  }
  return best;
}
// O quanto a distância no papel foge da distância no grafo, na melhor escala (0 a 1).
function stress(leaves, at, edges) {
  const index = new Map(leaves.map((n, i) => [n.id, i])), N = leaves.length;
  const D = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => (i === j ? 0 : Infinity)));
  for (const e of edges) { const a = index.get(e.source), b = index.get(e.target); if (a !== undefined && b !== undefined && a !== b) D[a][b] = D[b][a] = 1; }
  for (let m = 0; m < N; m++) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) D[i][j] = Math.min(D[i][j], D[i][m] + D[m][j]);
  let one = 0, two = 0, pairs = 0;
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (D[i][j] < Infinity) {
    const r = Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]) / D[i][j];
    one += r; two += r * r; pairs++;
  }
  return two > 0 ? 1 - (one * one) / (two * pairs) : 0;
}

// Duas versões, cena a cena: { id: medidas } de cada uma. Por medida, o total (ou a
// média) das duas e em quantas cenas melhorou e piorou mais de 2%. `nota`: por
// grupo, a melhora média, com peso igual para cada medida. É uma bússola.
export function comparar(antes, depois) {
  const ids = Object.keys(antes).filter((id) => depois[id]), linhas = {}, notas = { cabo: [], leitor: [] };
  for (const [nome, { grupo, melhor, base, media }] of Object.entries(MEDIDAS)) {
    const a = ids.map((id) => antes[id][nome]), b = ids.map((id) => depois[id][nome]), por = media ? ids.length || 1 : 1;
    const ganho = a.map((x, i) => (b[i] - x) * melhor), limite = a.map((x) => 0.02 * Math.abs(x) + 1e-9);
    linhas[nome] = { antes: sum(a) / por, depois: sum(b) / por, melhorou: ganho.filter((g, i) => g > limite[i]).length, piorou: ganho.filter((g, i) => g < -limite[i]).length };
    notas[grupo].push(sum(a.map((x, i) => melhor * Math.log((b[i] + base) / (x + base)))) / (ids.length || 1));
  }
  const nota = Object.fromEntries(Object.entries(notas).map(([g, v]) => [g, Math.exp(sum(v) / v.length) - 1]));
  return { cenas: ids.length, linhas, nota };
}
