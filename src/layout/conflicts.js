// Regras que não puderam valer juntas (spec precedencia).
//
// O motor nunca trava numa regra impossível: aplica as regras na ordem de
// precedência e a de cima vence. Este módulo lê o mundo depois que o motor
// assentou e diz quais regras ficaram de fora, para o aviso na tela. Não
// mexe em nada.
//
// Três casos:
//   - rigid: um nó fora de uma região rígida sua. Com duas ou mais regiões
//     rígidas, elas não têm ponto em comum (spec precedencia); vale a aplicada por último,
//     que é a declarada por último no bloco `regions:`. Com o nó fixado na
//     sessão, fixar vence. Com um só: valê-la cobriria um nó ou um texto, ou
//     contrariaria a ordem.
//   - order: dois nós de uma região ordenável fora da ordem declarada.
//   - overlap: dois nós, ou um nó e um texto, sobrepostos sem poder: só a mão
//     da pessoa vence a não sobreposição (dois nós fixados no mesmo lugar).

import { STRIDE, X, Y, INV_MASS, HALF_W, HALF_H } from '../physics/world.js';
import { layersIntersect } from '../physics/collision.js';
import { LINE } from '../dsl/text-metrics.js';

// Folga do que conta como "não vale": o motor assenta perto, não exatamente,
// do alvo. Na unidade do mundo (1 = borda mais fina).
export const TOLERANCE = LINE / 8;

export function findConflicts(world, { rigidRules = [], orderRules = [], slotToNode, collision = true }) {
  const d = world.data, alive = world.alive;
  const idOf = (slot) => slotToNode.get(slot)?.id;
  const out = [];

  // Regras rígidas que ficaram de fora, agrupadas por nó.
  const byNode = new Map();
  for (const r of rigidRules) {
    if (!byNode.has(r.node)) byNode.set(r.node, { slot: r.slot, regions: [], broken: [] });
    const g = byNode.get(r.node);
    g.regions.push(r.region);
    if (r.rule.residual(world) > TOLERANCE) g.broken.push(r.region);
  }
  for (const [node, g] of byNode) {
    if (!g.broken.length || !alive[g.slot]) continue;
    const pinned = d[g.slot * STRIDE + INV_MASS] === 0;
    out.push({ kind: 'rigid', node, regions: g.regions, broken: g.broken, pinned });
  }

  // Ordem invertida: o centro de um nó de um grupo posterior ficou antes do
  // centro de um nó do grupo anterior.
  for (const r of orderRules) {
    const P = r.axis === 'x' ? X : Y;
    let found = null;
    for (let i = 0; i + 1 < r.groups.length && !found; i++) {
      for (const a of r.groups[i]) {
        if (found || !alive[a]) continue;
        for (const b of r.groups[i + 1]) {
          if (!alive[b]) continue;
          if (d[a * STRIDE + P] - d[b * STRIDE + P] > TOLERANCE) { found = [idOf(a), idOf(b)]; break; }
        }
      }
    }
    if (found) out.push({ kind: 'order', region: r.region, nodes: found });
  }

  // Sobreposição entre nós que não compartilham camada de sobreposição.
  if (collision) {
    const slots = [];
    for (const slot of slotToNode.keys()) if (alive[slot]) slots.push(slot);
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i], b = slots[j];
        if (layersIntersect(world.layers[a], world.layers[b])) continue;
        const oa = a * STRIDE, ob = b * STRIDE;
        const ox = d[oa + HALF_W] + d[ob + HALF_W] - Math.abs(d[ob + X] - d[oa + X]);
        const oy = d[oa + HALF_H] + d[ob + HALF_H] - Math.abs(d[ob + Y] - d[oa + Y]);
        if (ox > TOLERANCE && oy > TOLERANCE) out.push({ kind: 'overlap', nodes: [idOf(a), idOf(b)] });
      }
    }
  }
  return out;
}

// Texto do aviso, no formato dos avisos da descrição.
export function conflictMessage(c) {
  if (c.kind === 'rigid') {
    if (c.pinned) {
      return `"${c.node}": fixado fora da região rígida ${list(c.broken)}; fixar na sessão vence a região`;
    }
    const last = c.regions[c.regions.length - 1];
    if (c.regions.length > 1 && !c.broken.includes(last)) {
      return `"${c.node}": as regiões rígidas ${list(c.regions)} não têm ponto em comum; vale a declarada por último (${last})`;
    }
    return `"${c.node}": a região rígida ${list(c.broken)} não pôde valer; uma regra de maior precedência (não cobrir nó nem texto, ordem) venceu`;
  }
  if (c.kind === 'order') {
    return `região ${c.region}: "${c.nodes[1]}" ficou antes de "${c.nodes[0]}", contra a ordem declarada; uma regra de maior precedência (fixar, não cobrir nó nem texto) venceu`;
  }
  const [a, b] = c.nodes.map((n) => (n.startsWith('texto «') ? n : `"${n}"`));
  return `${a} e ${b} ficaram sobrepostos: não houve lugar para separá-los`;
}

function list(names) { return names.join(', '); }
