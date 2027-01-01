import { renderNodes } from './nodes.js';
import { renderEdges } from './edges.js';
import { renderRegions } from './regions.js';
import { edgeScaleFn } from '../layout/scale-of.js';
import { DEFAULT_CONFIG } from '../dsl/config.js';
import { NEAR } from '../rounding.js';
import { ensureMarkers } from './edge-end-styles.js';
import { renderDebug } from './debug.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Os tamanhos que o tema (style.css) lê da config: a fonte de cada texto e a borda do nó.
const THEME = {
  '--font-node': ({ text }) => `${text.node}px`,
  '--font-edge': ({ text }) => `${text.edge}px`,
  '--font-title': ({ text }) => `${text.title}px`,
  '--title-spacing': ({ text }) => `${text.titleSpacing}em`,
  '--node-border': ({ node }) => String(node.border),
};

export function createRenderer(svg) {
  ensureMarkers(svg, DEFAULT_CONFIG.edge.arrow);
  const viewport = ensureGroup(svg, 'vp');
  const regionsGroup = ensureGroup(viewport, 'regions');
  const containersGroup = ensureGroup(viewport, 'containers');
  const edgesGroup = ensureGroup(viewport, 'edges');
  const nodesGroup = ensureGroup(viewport, 'nodes');

  return {
    /**
     * @param {object} ir
     * @param {{positions:Map, containers:Map, routedEdges:Map, bounds?:object}} layout
     * @param {{x:number,y:number,zoom:number}} vp
     * @param {{selectedId?:string|null, collapsedIds?:Set<string>, debugLayers?:Set<string>|null, mergedOpts?:object, session?:object}} [view]
     *        View-state read by the renderer: selection outline and
     *        per-container collapse styling. Keeping this explicit
     *        avoids the renderer reaching into the IR for view flags.
     */
    render(ir, layout, vp, view = {}) {
      viewport.setAttribute('transform', `translate(${vp.x} ${vp.y}) scale(${vp.zoom})`);
      const config = view.mergedOpts || DEFAULT_CONFIG;
      ensureMarkers(svg, config.edge.arrow);
      for (const [name, of] of Object.entries(THEME)) viewport.style.setProperty(name, of(config));

      // Selective load: cull elements outside the visible viewport.
      const visibleWorld = computeVisibleWorldRect(svg, vp, config.view);
      const culled = cullIR(ir, layout, visibleWorld);

      // Level-of-detail flags.
      const lod = lodLevel(vp.zoom, config.view);
      svg.classList.toggle('lod-no-labels', lod === 'no-labels' || lod === 'simple');
      svg.classList.toggle('lod-simple', lod === 'simple');

      // Escala aninhada (spec containers): cada nó é desenhado na escala do subdiagrama
      // em que vive; o detalhe (texto) aparece conforme o tamanho na TELA
      // (zoom × escala), não conforme o zoom sozinho (spec navegacao).
      const nodeView = { ...view, config, scales: layout.scales || null, zoom: vp.zoom };
      renderRegions(regionsGroup, layout.regions, visibleWorld, config);
      renderNodes(
        containersGroup,
        { nodes: culled.containerNodes, edges: [] },
        new Map(),
        culled.containers,
        nodeView,
      );
      renderNodes(
        nodesGroup,
        { nodes: culled.leafNodes, edges: [] },
        culled.positions,
        new Map(),
        nodeView,
      );
      renderEdges(edgesGroup, { edges: culled.edges }, culled.routedEdges, {
        scaleOf: edgeScaleFn(ir, layout.scales),
        zoom: vp.zoom,
        config,
      });

      // Depuração (spec depuracao): dentro do grupo que a câmera move, para andar
      // com os elementos.
      renderDebug(viewport, view.debugLayers, { ir, layout, opts: config, session: view.session, visible: visibleWorld, selectedId: view.selectedId }, vp.zoom);
    },

    setLayerVisibility(visible) {
      const all = Array.from(svg.querySelectorAll('[data-layers]'));
      for (const el of all) {
        const tags = (el.getAttribute('data-layers') || '').split(/\s+/).filter(Boolean);
        if (!tags.length) { el.style.display = ''; continue; }
        const anyVisible = tags.some(t => visible.has(t));
        el.style.display = anyVisible ? '' : 'none';
      }
    },
  };
}

export function lodLevel(zoom, { titleFrom, textFrom }) {
  if (zoom < titleFrom) return 'simple';
  if (zoom < textFrom) return 'no-labels';
  return 'full';
}

// `around`: quanto se desenha além da tela, no tamanho dela.
export function computeVisibleWorldRect(svg, vp, { around }) {
  const rect = svg.getBoundingClientRect(), margin = around / Math.max(vp.zoom, NEAR);
  return {
    x: (-vp.x) / vp.zoom - margin,
    y: (-vp.y) / vp.zoom - margin,
    width: rect.width / vp.zoom + margin * 2,
    height: rect.height / vp.zoom + margin * 2,
  };
}

// Intersection test: rect A vs rect B.
export function rectsIntersect(a, b) {
  return !(a.x + a.width < b.x || b.x + b.width < a.x ||
           a.y + a.height < b.y || b.y + b.height < a.y);
}

export function cullIR(ir, layout, visible) {
  const visibleNodeIds = new Set();
  const leafNodes = [];
  const containerNodes = [];
  const positions = new Map();
  const containers = new Map();

  for (const n of ir.nodes) {
    if (n.hasChildren) {
      const c = layout.containers.get(n.id);
      if (!c) continue;
      if (rectsIntersect(c, visible)) {
        containerNodes.push(n);
        containers.set(n.id, c);
        visibleNodeIds.add(n.id);
      }
    } else {
      const p = layout.positions.get(n.id);
      if (!p) continue;
      if (rectsIntersect(p, visible)) {
        leafNodes.push(n);
        positions.set(n.id, p);
        visibleNodeIds.add(n.id);
      }
    }
  }

  const edges = [];
  const routedEdges = new Map();
  for (const e of ir.edges) {
    if (!visibleNodeIds.has(e.source) || !visibleNodeIds.has(e.target)) continue;
    const re = layout.routedEdges.get(e.id);
    if (!re) continue;
    edges.push(e);
    routedEdges.set(e.id, re);
  }

  return { leafNodes, containerNodes, positions, containers, edges, routedEdges };
}

function ensureGroup(parent, cls) {
  let g = parent.querySelector(`:scope > g.${cls}`);
  if (g) return g;
  g = document.createElementNS(SVG_NS, 'g');
  g.classList.add(cls);
  parent.appendChild(g);
  return g;
}

