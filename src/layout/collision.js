// Collision resolver for routing, derived from the GraphIR
// (spec sobreposicao).
//
// Nodes: by default no two nodes overlap. Two nodes that share an overlap
// layer (`overlap: [camada]` in the DSL → `node.overlap`) may overlap.
// Who cedes in a separation comes from each node's `weight` in [0, 1]
// (null → the config default), by the linear difference (ADR-0021):
//   fracX = 0.5 - (wX - wY)/2 ;  fracY = 0.5 + (wX - wY)/2
// Equal weights → 50/50; (1, 0) → the weight-0 side absorbs everything.
//
// Edges × nodes: an edge avoids every node that is not one of its
// endpoints nor their ancestors (geometric necessity: an edge must leave
// its own container), unless the edge shares an overlap layer with the
// node. `avoidAllNodes: false` (config `collision.avoidNodes`) turns node
// avoidance off.
//
// Edges × edges: no rule — edges may cross each other.

import { buildAncestors, endpointAllowedSet } from '../dsl/ancestry.js';
import { DEFAULT_CONFIG } from '../dsl/config.js';


// Split of a node pair from the two weights (ADR-0021): {a, b}, a + b = 1.
export function weightSplit(wa, wb) {
  const diff = wa - wb;
  return { a: (1 - diff) / 2, b: (1 + diff) / 2 };
}

// Do two overlap-layer sets share a layer? (null/empty → no.)
export function shareOverlap(a, b) {
  if (!a || !b || !a.size || !b.size) return false;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const l of small) if (big.has(l)) return true;
  return false;
}

export const DEFAULT_WEIGHT = DEFAULT_CONFIG.collision.weight;

// `avoidAllNodes` (config `collision.avoidNodes`, on by default in the app).
// `defaultWeight`: weight of nodes that declare none (config
// `collision.weight`).
export function buildCollisionResolver(ir, { avoidAllNodes = false, defaultWeight = DEFAULT_WEIGHT } = {}) {
  const ancestors = buildAncestors(ir);
  const nodeById = new Map(ir.nodes.map(n => [n.id, n]));
  const edgeById = new Map(ir.edges.map(e => [e.id, e]));
  const weightOf = (id) => nodeById.get(id)?.weight ?? defaultWeight;

  // Per-edge allowed-id set (endpoints + their ancestors) — precomputed
  // so the hot edge-node loop never re-allocates.
  const edgeAllowed = new Map();
  for (const e of ir.edges) {
    edgeAllowed.set(e.id, endpointAllowedSet(e.source, e.target, ancestors));
  }

  // Edges that may need obstacle routing; every other edge short-circuits
  // the whole pathfinding step.
  const edgesWithObstacles = new Set();
  for (const e of ir.edges) {
    if (avoidAllNodes) edgesWithObstacles.add(e.id);
  }

  function nodeNodePair(idA, idB) {
    if (idA === idB) return null;
    if (ancestors.get(idA)?.has(idB)) return null;
    if (ancestors.get(idB)?.has(idA)) return null;
    const na = nodeById.get(idA), nb = nodeById.get(idB);
    if (!na || !nb) return null;
    if (shareOverlap(na.overlap, nb.overlap)) return null;
    return { shared: [], frac: weightSplit(weightOf(idA), weightOf(idB)) };
  }

  function edgeNodePair(edge, nodeId) {
    const e = typeof edge === 'string' ? edgeById.get(edge) : edge;
    if (!e) return null;
    if (!avoidAllNodes) return null;
    if (edgeAllowed.get(e.id)?.has(nodeId)) return null;
    const n = nodeById.get(nodeId);
    if (!n) return null;
    if (shareOverlap(e.overlap, n.overlap)) return null;
    return { shared: [], frac: { edge: 1, node: 0 } };
  }

  return {
    ancestors,
    edgeAllowed,
    edgesWithObstacles,
    nodeNodePair,
    edgeNodePair,
  };
}
