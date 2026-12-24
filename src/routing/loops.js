// Laço: aresta de um nó para ele mesmo (spec arestas).
//
// O laço sai por uma face do nó e volta pela face vizinha, contornando um
// canto do nó por fora — nunca cruza o próprio nó. Vários laços no mesmo nó
// se espalham: cada um vai para um canto, primeiro os cantos onde o laço não
// encosta em outro nó e, entre eles, os sem vizinhos (sem outras arestas
// naquela direção); a partir do quinto, os laços crescem em anéis em volta
// dos anteriores.
//
// Os roteadores comuns não veem laços (não há direção entre um nó e ele
// mesmo); o pipeline os roteia aqui, depois do desvio de obstáculos. As
// medidas são frações do próprio nó, então o laço acompanha a escala do
// subdiagrama (spec containers) sem precisar dela.

// Cantos em ordem fixa de desempate: (sx, sy) = direção do canto a partir
// do centro do nó (y cresce para baixo).
export const LOOP_CORNERS = [
  { id: 'ne', sx: 1, sy: -1 },
  { id: 'se', sx: 1, sy: 1 },
  { id: 'sw', sx: -1, sy: 1 },
  { id: 'nw', sx: -1, sy: -1 },
];

const FOOT = 0.35;  // distância do pé do laço ao canto, em fração do menor lado
const REACH = 0.6;  // quanto o laço se afasta do nó, idem
const RING = 0.6;   // crescimento por anel (a cada 4 laços no mesmo nó)

// Distância do nó ao trecho de fora do laço, para um nó de lados w e h.
export const loopReach = (w, h) => Math.min(w, h) * REACH;

export function isLoop(e) {
  return e.source === e.target;
}

// → Map<id da aresta, RoutedEdge> com os laços de `ir.edges` cujo nó tem
// retângulo em `rects`. `orthogonal`: polilinha de cantos retos (sem
// `kind`, como as do roteador ortogonal; o renderer arredonda os cantos com
// `router.cornerRadius`); senão, spline suave pelos mesmos pontos.
// O laço com texto usa o canto onde o motor pôs o texto (`labels`).
export function routeLoops(ir, rects, { orthogonal = false, labels = new Map() } = {}) {
  const out = new Map();
  const loopsOf = new Map(); // nó → arestas-laço, na ordem de declaração
  for (const e of ir.edges) {
    if (!isLoop(e) || !rects.has(e.source)) continue;
    if (!loopsOf.has(e.source)) loopsOf.set(e.source, []);
    loopsOf.get(e.source).push(e);
  }
  if (!loopsOf.size) return out;

  for (const [id, loops] of loopsOf) {
    const r = rects.get(id);
    const cornerOfText = (e) => {
      const l = labels.get(e.id);
      if (!l) return null;
      const right = l.x + l.width / 2 >= r.x + r.width / 2, below = l.y + l.height / 2 >= r.y + r.height / 2;
      return LOOP_CORNERS.find((c) => (c.sx > 0) === right && (c.sy > 0) === below);
    };
    const taken = new Set(loops.map(cornerOfText).filter(Boolean));
    const corners = cornersByFreedom(id, r, ir, rects).sort((a, b) => taken.has(a) - taken.has(b));
    let next = 0;
    loops.forEach((e) => {
      const own = cornerOfText(e), k = own ? 0 : next++;
      const c = own || corners[k % corners.length];
      const ring = Math.floor(k / corners.length);
      out.set(e.id, loopRoute(r, c, ring, orthogonal));
    });
  }
  return out;
}

// Cantos ordenados do mais livre para o mais ocupado: primeiro os cantos
// onde o laço não encosta em outro nó (os que contêm o nó, seus containers,
// não contam); depois, menos arestas do nó cujo outro extremo fica para o
// lado daquele canto.
function cornersByFreedom(id, r, ir, rects) {
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const used = new Map(LOOP_CORNERS.map((c) => [c.id, 0]));
  for (const e of ir.edges) {
    if (isLoop(e)) continue;
    const other = e.source === id ? e.target : e.target === id ? e.source : null;
    const o = other != null ? rects.get(other) : null;
    if (!o) continue;
    const dx = o.x + o.width / 2 - cx, dy = o.y + o.height / 2 - cy;
    for (const c of LOOP_CORNERS) {
      // o vizinho "ocupa" os cantos do lado dele (meio-plano), mais o do
      // quadrante exato
      if (dx * c.sx > 0) used.set(c.id, used.get(c.id) + 1);
      if (dy * c.sy > 0) used.set(c.id, used.get(c.id) + 1);
    }
  }
  const blocked = (c) => {
    const box = loopBox(r, c, 0);
    for (const [oid, o] of rects) {
      if (oid === id || contains(o, r)) continue;
      if (box.x0 < o.x + o.width && box.x1 > o.x && box.y0 < o.y + o.height && box.y1 > o.y) return 1;
    }
    return 0;
  };
  return LOOP_CORNERS
    .map((c, i) => ({ c, i, b: blocked(c), n: used.get(c.id) }))
    .sort((a, b) => a.b - b.b || a.n - b.n || a.i - b.i)
    .map((x) => x.c);
}

function contains(o, r) {
  return o.x <= r.x && o.y <= r.y && o.x + o.width >= r.x + r.width && o.y + o.height >= r.y + r.height;
}

// Caixa que o laço ocupa fora do nó (para ver se encosta em outro nó).
function loopBox(r, c, ring) {
  const pts = loopRoute(r, c, ring, true).points;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

function loopRoute(r, { sx, sy }, ring, orthogonal) {
  const s = Math.min(r.width, r.height);
  const grow = 1 + RING * ring;
  const foot = Math.min(s * FOOT * grow, s / 2);
  const reach = s * REACH * grow;
  const kx = r.x + (sx > 0 ? r.width : 0), ky = r.y + (sy > 0 ? r.height : 0); // o canto
  // sai pela face horizontal (de cima ou de baixo) e volta pela vertical
  const start = { x: kx - sx * foot, y: ky };
  const end = { x: kx, y: ky - sy * foot };
  const points = [
    start,
    { x: start.x, y: ky + sy * reach },
    { x: kx + sx * reach, y: ky + sy * reach },
    { x: kx + sx * reach, y: end.y },
    end,
  ];
  return {
    points,
    sourceAnchor: start,
    targetAnchor: end,
    ...(orthogonal ? {} : { kind: 'spline' }),
    loop: true,
  };
}
