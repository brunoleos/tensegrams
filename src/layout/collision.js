// Collision resolver for routing, derived from the GraphIR
// (docs/ESPECIFICACAO.md, S1–S5).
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
// Edges × edges: unchanged — `edgeLayers` (weighted map) declare which
// edges keep apart; two edges sharing an endpoint never collide.

import { buildAncestors, endpointAllowedSet } from '../dsl/ancestry.js';


// Average weight of `spec` (Map<label,weight>) over the given labels.
function avgWeight(spec, labels) {
  if (!labels.length) return 0;
  let sum = 0;
  for (const l of labels) sum += spec.get(l) || 0;
  return sum / labels.length;
}

// Split a colliding pair into displacement fractions {a, b} summing 1.
// Linear-difference model: equal weights → 50/50 regardless of magnitude;
// the gap between weights skews the split so the heavier side cedes less.
// Since each weight is clamped to [0,1] by the DSL, the diff is in [-1,1]
// and the resulting fractions land in [0,1] without further clamping.
// Partial weights let both sides yield, which prevents the multi-body
// trap where a low-weight node gets squeezed between two heavy anchors
// whose equal opposite impulses cancel.
export function computeSplit(specA, specB, shared) {
  const wa = avgWeight(specA, shared);
  const wb = avgWeight(specB, shared);
  const diff = wa - wb;
  return { a: 0.5 - diff / 2, b: 0.5 + diff / 2 };
}

// Split of a node pair from the two weights (ADR-0021): {a, b}, a + b = 1.
export function weightSplit(wa, wb) {
  const diff = wa - wb;
  return { a: 0.5 - diff / 2, b: 0.5 + diff / 2 };
}

// Do two overlap-layer sets share a layer? (null/empty → no.)
export function shareOverlap(a, b) {
  if (!a || !b || !a.size || !b.size) return false;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const l of small) if (big.has(l)) return true;
  return false;
}

export const DEFAULT_WEIGHT = 0.5;

// Labels present in BOTH specs (iterating the smaller one).
function sharedLabels(specA, specB) {
  if (!specA || !specB || specA.size === 0 || specB.size === 0) return [];
  const [small, big] = specA.size <= specB.size ? [specA, specB] : [specB, specA];
  const out = [];
  for (const l of small.keys()) if (big.has(l)) out.push(l);
  return out;
}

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
    if (avoidAllNodes || (e.edgeCollision && e.edgeCollision.size)) {
      edgesWithObstacles.add(e.id);
    }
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

  function edgeEdgePair(edgeA, edgeB) {
    const a = typeof edgeA === 'string' ? edgeById.get(edgeA) : edgeA;
    const b = typeof edgeB === 'string' ? edgeById.get(edgeB) : edgeB;
    if (!a || !b || a.id === b.id) return null;
    // Edges sharing an endpoint are excluded — the common point jitters.
    if (a.source === b.source || a.source === b.target ||
        a.target === b.source || a.target === b.target) return null;
    const shared = sharedLabels(a.edgeCollision, b.edgeCollision);
    if (!shared.length) return null;
    return { shared, frac: computeSplit(a.edgeCollision, b.edgeCollision, shared) };
  }

  // Like edgeEdgePair, but WITHOUT the shared-endpoint exclusion. Used by
  // the physics perpendicular-repulsion (Fase 3c): two edges leaving a
  // common node still shouldn't cross each other ELSEWHERE. Gating is
  // purely the user's rule: intersecting edgeLayers ⇒ avoid crossing.
  // `sharedNodes` lists the endpoint nodes the two edges have in common;
  // callers use it to spare crossings NEAR the shared node (where the
  // edges legitimately converge on a pinned anchor and pushing jitters).
  function edgeLayerPair(edgeA, edgeB) {
    const a = typeof edgeA === 'string' ? edgeById.get(edgeA) : edgeA;
    const b = typeof edgeB === 'string' ? edgeById.get(edgeB) : edgeB;
    if (!a || !b || a.id === b.id) return null;
    const shared = sharedLabels(a.edgeCollision, b.edgeCollision);
    if (!shared.length) return null;
    const sharedNodes = [];
    for (const n of [a.source, a.target]) {
      if (n === b.source || n === b.target) sharedNodes.push(n);
    }
    return { shared, frac: computeSplit(a.edgeCollision, b.edgeCollision, shared), sharedNodes };
  }

  return {
    ancestors,
    edgeAllowed,
    edgesWithObstacles,
    nodeNodePair,
    edgeNodePair,
    edgeEdgePair,
    edgeLayerPair,
  };
}
