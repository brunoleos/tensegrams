import { ensureEl, createSvgEl, setStrokeWidth } from './ensure-el.js';
import { markerUrl } from './edge-end-styles.js';
import { midPoint } from '../routing/geometry.js';
import { edgeTextSize } from '../dsl/text-metrics.js';
import { DEFAULT_THICKNESS } from '../dsl/attr-set.js';

const LABEL_FONT = 11;         // o mesmo de `.edge-label`
const BASELINE = 0.35 * LABEL_FONT; // do centro do texto à linha de base
const PAD_X = 4, PAD_Y = 1;    // entre o texto e o recorte da linha
const FAR_EDGE_LABEL = 0.4;    // abaixo disso na tela (zoom × escala), o texto some

// `routedEdges`: a rota de cada aresta (routing/route-all.js), com o raio de cada
// vértice ou a curva já decididos, e o desenho das duas pontas.
// `opts.labels`: a caixa do texto de cada aresta, posta pelo motor.
export function renderEdges(group, ir, routedEdges, opts = {}) {
  // Escala do subdiagrama em que cada aresta vive (spec containers) e zoom da câmera.
  const scaleOf = typeof opts.scaleOf === 'function' ? opts.scaleOf : null;
  const zoom = Number.isFinite(opts.zoom) ? opts.zoom : 1;
  const alive = new Set();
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
    path.setAttribute('d', edgeD(re));
    // Espessura declarada (`thickness`, em unidades); sem ela vale o tema
    // (1,5). Num subdiagrama, na escala dele.
    setStrokeWidth(path, k === 1 ? e.thickness : (e.thickness ?? DEFAULT_THICKNESS) * k);
    const far = zoom * k < FAR_EDGE_LABEL;
    el.classList.toggle('lod-far', far);
    setMarker(path, 'marker-start', markerUrl(re.styles?.start));
    setMarker(path, 'marker-end',   markerUrl(re.styles?.end));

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
      // O texto é um corpo do motor, e a linha passa pelo centro dele. Sem corpo
      // (entre um container e um membro dele), fica no meio da linha.
      const box = opts.labels?.get(e.id) || boxAt(midPoint(re.points), e.label, k);
      label.setAttribute('x', box.x + box.width / 2);
      label.setAttribute('y', box.y + box.height / 2 + BASELINE * k);
      if (label.style) label.style.fontSize = k === 1 ? '' : `${LABEL_FONT * k}px`;
      if (label.textContent !== e.label) label.textContent = e.label;
      label.style.display = '';
      // O texto perfura a aresta por baixo dele: o rect preto da <mask>.
      occlusion.style.display = '';
      occlusion.setAttribute('x', box.x - PAD_X * k);
      occlusion.setAttribute('y', box.y - PAD_Y * k);
      occlusion.setAttribute('width', box.width + 2 * PAD_X * k);
      occlusion.setAttribute('height', box.height + 2 * PAD_Y * k);
    } else {
      label.style.display = 'none';
      // Sem label → occlusion oculto; mask é pass-through (só o
      // rect branco cobrindo o bbox dimensionado acima).
      occlusion.style.display = 'none';
    }
  }
  for (const child of Array.from(group.children)) {
    if (!alive.has(child.dataset.id)) child.remove();
  }
}

function boxAt(p, text, k) {
  const { width, height } = edgeTextSize(text);
  return { x: p.x - (width * k) / 2, y: p.y - (height * k) / 2, width: width * k, height: height * k };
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

function edgeD(re) {
  const p = re.points, at = (q) => `${q.x} ${q.y}`;
  if (re.curve) return `M ${at(p[0])}${re.curve.map(([a, b, c]) => ` C ${at(a)}, ${at(b)}, ${at(c)}`).join('')}`;
  return roundedD(p, re.radii || []);
}

// Linha com os vértices arredondados: cada vértice interno vira um arco do seu
// raio (`radii[i]`; 0 ou ausente = canto vivo), tangente aos dois trechos.
export function roundedD(p, radii) {
  let d = `M ${p[0].x} ${p[0].y}`;
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1], r = radii[i - 1] || 0;
    const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const u = { x: (b.x - a.x) / l1, y: (b.y - a.y) / l1 }, v = { x: (c.x - b.x) / l2, y: (c.y - b.y) / l2 };
    const turn = Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y), t = r * Math.tan(Math.abs(turn) / 2);
    if (!(t > 1e-3)) { d += ` L ${b.x} ${b.y}`; continue; }
    d += ` L ${b.x - u.x * t} ${b.y - u.y * t} A ${r} ${r} 0 0 ${turn > 0 ? 1 : 0} ${b.x + v.x * t} ${b.y + v.y * t}`;
  }
  const z = p[p.length - 1];
  return d + ` L ${z.x} ${z.y}`;
}

// Pontos que contêm a geometria desenhada: uma Bezier cúbica fica sempre dentro
// do envoltório dos seus pontos de controle, e um arco, dentro do canto dele.
export function geometryPoints(re) {
  return re.curve ? [re.points[0], ...re.curve.flat()] : re.points || [];
}
