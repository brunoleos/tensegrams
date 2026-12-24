import { ensureEl, createSvgEl, setStrokeWidth } from './ensure-el.js';
import { markerUrl } from './edge-end-styles.js';
import { midPoint } from '../routing/geometry.js';

const DEFAULT_THICKNESS = 1.5; // o mesmo de `.edge-path` no style.css
const LABEL_FONT = 11;         // o mesmo de `.edge-label`
const FAR_EDGE_LABEL = 0.4;    // abaixo disso na tela (zoom × escala), o texto some

// `opts.cornerRadius`: raio dos cantos de polilinhas (ortogonal/reta com
// desvio); 0 = canto vivo.
export function renderEdges(group, ir, routedEdges, opts = {}) {
  const cornerRadius = Math.max(0, Number(opts.cornerRadius) || 0);
  // Escala do subdiagrama em que cada aresta vive (spec containers) e zoom da câmera.
  const scaleOf = typeof opts.scaleOf === 'function' ? opts.scaleOf : null;
  const zoom = Number.isFinite(opts.zoom) ? opts.zoom : 1;
  const alive = new Set();
  const texts = [];
  for (const e of ir.edges) {
    const re = routedEdges.get(e.id);
    if (!re) continue;
    alive.add(e.id);
    const el = ensureEdgeEl(group, e);
    el.setAttribute('data-layers', e.layers.join(' '));
    el.setAttribute('data-source', e.source);
    el.setAttribute('data-target', e.target);

    const path = el.querySelector('path.edge-path');
    const k = scaleOf ? scaleOf(e) : 1;
    path.setAttribute('d', edgeD(re, cornerRadius * k));
    // Espessura declarada (`thickness`, em unidades); sem ela vale o tema
    // (1,5). Num subdiagrama, na escala dele.
    setStrokeWidth(path, k === 1 ? e.thickness : (e.thickness ?? DEFAULT_THICKNESS) * k);
    const far = zoom * k < FAR_EDGE_LABEL;
    el.classList.toggle('lod-far', far);
    // startStyle attaches at the `from` endpoint (source); endStyle at
    // `to` (target). Both fall back to safe defaults applied by the IR
    // builder so we never see undefined here.
    setMarker(path, 'marker-start', markerUrl(e.startStyle));
    setMarker(path, 'marker-end',   markerUrl(e.endStyle));

    const label = el.querySelector('text.edge-label');
    const mask = el.querySelector('mask.edge-mask');
    const maskFill = mask.querySelector('rect.edge-mask-fill');
    const occlusion = mask.querySelector('rect.edge-label-occlusion');
    // sizeMask SEMPRE: o <rect.edge-mask-fill> precisa cobrir o bbox
    // da edge inteira em qualquer caminho (com ou sem label). Sem
    // isso o rect fica em 0x0 (default SVG) e a mask vira preto
    // total — path com mask=url(...) some por completo.
    sizeMask(mask, maskFill, geometryPoints(re));
    if (e.label) {
      const mid = midPoint(re.points);
      const x = mid.x, y = mid.y - 4 * k;
      label.setAttribute('x', x);
      label.setAttribute('y', y);
      if (label.style) label.style.fontSize = k === 1 ? '' : `${LABEL_FONT * k}px`;
      if (label.textContent !== e.label) label.textContent = e.label;
      label.style.display = '';
      texts.push({ label, occlusion, text: e.label, x, y, k, far });
    } else {
      label.style.display = 'none';
      // Sem label → occlusion oculto; mask é pass-through (só o
      // rect branco cobrindo o bbox dimensionado acima).
      occlusion.style.display = 'none';
    }
  }
  // O texto perfura a aresta por baixo dele: o rect preto da <mask>. Primeiro
  // se medem todos, depois se escreve: intercalar refaz o layout a cada um.
  const boxes = texts.map(labelBox);
  texts.forEach(({ occlusion, x, y, k }, i) => {
    const box = boxes[i], padX = 4, padY = 1;
    occlusion.style.display = box ? '' : 'none';
    if (!box) return;
    occlusion.setAttribute('x', x + box.x * k - padX);
    occlusion.setAttribute('y', y + box.y * k - padY);
    occlusion.setAttribute('width',  box.width  * k + padX * 2);
    occlusion.setAttribute('height', box.height * k + padY * 2);
  });
  for (const child of Array.from(group.children)) {
    if (!alive.has(child.dataset.id)) child.remove();
  }
}

// Caixa do texto em relação à sua âncora, na escala 1. Medida uma vez por
// texto: `getBBox` obriga o navegador a refazer o layout da página, e medir
// cada texto a cada quadro derrubava um diagrama de 11 nós para 10 quadros por
// segundo. Texto escondido, longe demais, não tem o que medir.
const labelBoxes = new WeakMap();
function labelBox({ label, text, x, y, k, far }) {
  const known = labelBoxes.get(label);
  if (known && known.text === text) return known;
  if (far || typeof label.getBBox !== 'function') return null;
  const b = label.getBBox();
  const box = { text, x: (b.x - x) / k, y: (b.y - y) / k, width: b.width / k, height: b.height / k };
  labelBoxes.set(label, box);
  return box;
}

function ensureEdgeEl(group, edge) {
  return ensureEl(group, edge.id, (el) => {
    el.classList.add('edge');
    // Mask vive como filho da <g class="edge">: o id global resolve
    // url(#…) corretamente, e ao remover a edge a mask cai junto
    // (sem vazar entradas em <defs>). maskUnits='userSpaceOnUse'
    // pra que x/y/width/height fiquem em coordenadas absolutas do
    // canvas — mais previsível que objectBoundingBox.
    const mask = createSvgEl('mask');
    mask.setAttribute('id', maskIdFor(edge.id));
    mask.setAttribute('maskUnits', 'userSpaceOnUse');
    mask.classList.add('edge-mask');
    // Retângulo branco cobrindo o BBox da edge: "pinte tudo" como
    // base. Dimensões preenchidas no render quando os pontos são
    // conhecidos.
    const fill = createSvgEl('rect');
    fill.classList.add('edge-mask-fill');
    fill.setAttribute('fill', 'white');
    mask.appendChild(fill);
    // Retângulo preto sobre o BBox do label: "subtraia aqui". Começa
    // escondido até o text ser medido.
    const occlusion = createSvgEl('rect');
    occlusion.classList.add('edge-label-occlusion');
    occlusion.setAttribute('fill', 'black');
    occlusion.style.display = 'none';
    mask.appendChild(occlusion);
    el.appendChild(mask);

    const path = createSvgEl('path');
    path.classList.add('edge-path');
    path.setAttribute('fill', 'none');
    path.setAttribute('mask', `url(#${maskIdFor(edge.id)})`);
    el.appendChild(path);

    const label = createSvgEl('text');
    label.classList.add('edge-label');
    label.setAttribute('text-anchor', 'middle');
    el.appendChild(label);
  });
}

function maskIdFor(edgeId) {
  return `edge-mask-${edgeId}`;
}

function setMarker(path, attr, url) {
  if (url) path.setAttribute(attr, url);
  else path.removeAttribute(attr);
}

// Calcula o BBox dos pontos + padding pra cobrir o stroke e
// arredondamentos. Aplica ao <mask> e ao <rect.edge-mask-fill> — ambos
// precisam englobar a aresta inteira pra que "fora da mask" seja
// invisível (= preto fora do rect). Recebe geometryPoints(re): numa curva,
// os pontos de controle também (a curva sai da caixa dos pontos por onde
// passa, e o pedaço de fora sumia).
function sizeMask(mask, fill, points) {
  if (!points || !points.length) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const pad = 8; // cobre stroke (1.5px) + markers (até 8px) + folga
  const x = minX - pad;
  const y = minY - pad;
  const w = (maxX - minX) + pad * 2;
  const h = (maxY - minY) + pad * 2;
  mask.setAttribute('x', x);
  mask.setAttribute('y', y);
  mask.setAttribute('width', w);
  mask.setAttribute('height', h);
  fill.setAttribute('x', x);
  fill.setAttribute('y', y);
  fill.setAttribute('width', w);
  fill.setAttribute('height', h);
}

function edgeD(re, cornerRadius = 0) {
  const p = re.points;
  // Classic Bezier from the curved router: [start, c1, c2, end].
  if (re.kind === 'curve' && p.length === 4) {
    return `M ${p[0].x} ${p[0].y} C ${p[1].x} ${p[1].y}, ${p[2].x} ${p[2].y}, ${p[3].x} ${p[3].y}`;
  }
  // Obstacle-routed curved edge: a polyline of pass-through points
  // smoothed into a Catmull-Rom spline.
  if (re.kind === 'spline') return splineD(p);
  if (cornerRadius > 0 && p.length > 2) return roundedD(p, cornerRadius);
  let d = `M ${p[0].x} ${p[0].y}`;
  for (let i = 1; i < p.length; i++) d += ` L ${p[i].x} ${p[i].y}`;
  return d;
}

// Polilinha com cantos arredondados: cada vértice interno vira um arco
// quadrático com raio r, limitado à metade dos trechos vizinhos (dois cantos
// seguidos nunca se sobrepõem).
export function roundedD(p, r) {
  let d = `M ${p[0].x} ${p[0].y}`;
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const k = Math.min(r, l1 / 2, l2 / 2);
    if (k <= 0) { d += ` L ${b.x} ${b.y}`; continue; }
    const inX = b.x + ((a.x - b.x) / l1) * k, inY = b.y + ((a.y - b.y) / l1) * k;
    const outX = b.x + ((c.x - b.x) / l2) * k, outY = b.y + ((c.y - b.y) / l2) * k;
    d += ` L ${inX} ${inY} Q ${b.x} ${b.y}, ${outX} ${outY}`;
  }
  const z = p[p.length - 1];
  return d + ` L ${z.x} ${z.y}`;
}

// Pontos que contêm a geometria desenhada: uma Bezier cúbica fica sempre
// dentro do envoltório dos seus pontos de controle.
export function geometryPoints(re) {
  const p = re.points || [];
  if (re.kind === 'spline' && p.length >= 3) {
    const out = [p[0]];
    for (const [c1, c2, end] of splineSegments(p)) out.push(c1, c2, end);
    return out;
  }
  return p; // reta/ortogonal: os vértices; 'curve': [início, c1, c2, fim]
}

// Catmull-Rom CENTRÍPETA (α = 0,5) por todos os pontos, como cúbicas
// encadeadas [c1, c2, fim]. A uniforme dava laço quando um trecho curto
// (o pé do desvio, 6 px) vem antes de uma dobra fechada: o ponto de controle
// ia 29 px para o lado e a aresta fazia um gancho junto ao nó. A centrípeta
// pondera pelo tamanho dos trechos e não faz laço nem cúspide. Pontas
// duplicadas: a curva começa e termina nelas. Conversão de Barry–Goldman
// para Bezier (Yuksel et al., 2011).
export function splineSegments(points) {
  const last = points.length - 1;
  const segs = [];
  const knot = (a, b) => Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y));
  const EPS = 1e-9;
  for (let i = 0; i < last; i++) {
    const p0 = points[i - 1] || points[0];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || points[last];
    const d1 = knot(p0, p1), d2 = knot(p1, p2), d3 = knot(p2, p3);
    let c1, c2;
    if (d1 < EPS || d2 < EPS) c1 = { x: p1.x + (p2.x - p1.x) / 3, y: p1.y + (p2.y - p1.y) / 3 };
    else {
      const k = 3 * d1 * (d1 + d2), a = d1 * d1, b = d2 * d2, m = 2 * a + 3 * d1 * d2 + b;
      c1 = { x: (a * p2.x - b * p0.x + m * p1.x) / k, y: (a * p2.y - b * p0.y + m * p1.y) / k };
    }
    if (d3 < EPS || d2 < EPS) c2 = { x: p2.x + (p1.x - p2.x) / 3, y: p2.y + (p1.y - p2.y) / 3 };
    else {
      const k = 3 * d3 * (d3 + d2), a = d3 * d3, b = d2 * d2, m = 2 * a + 3 * d3 * d2 + b;
      c2 = { x: (a * p1.x - b * p3.x + m * p2.x) / k, y: (a * p1.y - b * p3.y + m * p2.y) / k };
    }
    segs.push([c1, c2, p2]);
  }
  return segs;
}

function splineD(points) {
  if (!points || points.length < 3) {
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) d += ` L ${points[i].x} ${points[i].y}`;
    return d;
  }
  let d = `M ${points[0].x} ${points[0].y}`;
  for (const [c1, c2, e] of splineSegments(points)) d += ` C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${e.x} ${e.y}`;
  return d;
}
