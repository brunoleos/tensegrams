// Edge Router contract. Plugin layer independent from layout.
//
// @typedef {Object} EdgeRouter
// @property {string} id
// @property {string} label
// @property {EdgeRouterCapabilities} caps
// @property {() => Promise<void>} load
// @property {(ir: GraphIR, positions: Map, opts?: RoutingOptions) => Map<string, RoutedEdge>} route
//
// @typedef {Object} RoutedEdge
// @property {Array<{x:number,y:number}>} points
// @property {{x:number,y:number}} sourceAnchor
// @property {{x:number,y:number}} targetAnchor

// Common util: clip a line from a node's center towards (tx, ty) to the
// intersection with the node's bounding rect.
export function clipToRect(rect, tx, ty) {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const dx = tx - cx;
  const dy = ty - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const hx = rect.width / 2;
  const hy = rect.height / 2;
  const scale = Math.min(
    hx / Math.abs(dx || 1e-9),
    hy / Math.abs(dy || 1e-9),
  );
  return { x: cx + dx * scale, y: cy + dy * scale };
}

export function centerOf(rect) {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

// A aresta sai pela lateral (true) ou por cima e por baixo? Decide o vão entre
// as caixas, e não a distância dos centros: dois nós desencontrados, um acima
// do outro, têm centros longe na horizontal e nenhum vão nela, e a aresta que
// saía de lado passava por trás dos dois, com a seta escondida.
export function facesSideways(s, t) {
  const a = centerOf(s), b = centerOf(t);
  return Math.abs(b.x - a.x) - (s.width + t.width) / 2 >= Math.abs(b.y - a.y) - (s.height + t.height) / 2;
}
