// Compilador de LAYOUT: IR → World físico (motor unificado src/physics/).
//
// Traduz o GraphIR num World de corpos + contributors + constraints e expõe o
// MESMO contrato de sessão de src/layout/adapter.js (positions/containers/
// bounds/on/tick/update/stop/alpha). É o motor do adapter `live`, o único.
//
// Modelo físico:
//   - corpos = leaves + containers vazios. Container com filhos é CORPO
//     COMPOSTO (src/layout/container-bodies.js): rect derivado dos
//     descendentes, colide com peers e hospeda um atrator-região (ADR-0010).
//   - sobreposição (docs/ESPECIFICACAO.md, S1–S5): todo par de nós colide,
//     salvo os que compartilham camada de sobreposição (`node.overlap`, que
//     vira `layers` do corpo). Exclusão ancestral (nó × container ancestral)
//     via `pairFilter` (a física é agnóstica).
//   - peso do nó (`node.weight`, padrão `collision.weight` da config, 0,5):
//     split POR PAR na colisão (weightSplit, ADR-0021); não vira massa.
//     Massa = 1, ou infinita (invMass 0) para nó arrastado ou fixado na
//     sessão (Shift + arrasto).
//   - forças: regiões (declaradas + as internas: atrator central e coesão de
//     container) + colisão P; mola de conectividade opt-in.
//   - constraints: regiões rígidas e ordem.
//   - SEM COORDENADA ABSOLUTA (ESPECIFICACAO P7): nada no motor se apoia num
//     ponto do mundo. O atrator central puxa para o centro da própria cena e
//     toda região tem âncora. Deslocar a cena inteira desloca o resultado
//     por igual (tests/layout/translation-invariance.test.js).
//
// Calibração (massa/Kp/substeps) é deliberadamente provisória. Paridade é
// por invariante + equivalência visual, não byte-a-byte.

import { buildAncestors } from '../dsl/ancestry.js';
import { weightSplit as splitByWeight, DEFAULT_WEIGHT } from './collision.js';
import { stressSeed } from './stress-seed.js';
import {
  createHierarchy, createCoverage, createContainerSet, computeRects,
  createCompositeCollision, HEADER, DEFAULT_PADDING,
} from './container-bodies.js';
import {
  createWorld, addBody, STRIDE, X, Y, VX, VY, INV_MASS, SHAPE, DOF,
} from '../physics/world.js';
import { createSolver } from '../physics/solver.js';
import { createConnectivitySpring } from '../physics/contributors/connectivity-spring.js';
import { createCollision } from '../physics/collision.js';
import {
  createRegionForces, createRigidRegion, createOrderConstraint,
  anchorOfSlot, anchorOfSlots, anchorOffset, zoneInWorld,
} from './region-engine.js';
import { zoneRef } from '../dsl/regions-ir.js';

const DEFAULTS = {
  // Atrator central = região interna: ponto no CENTRO DA CENA (média dos
  // corpos no início da sessão, não a origem do mundo: P7) que atrai todo
  // corpo, no perfil
  // linear limitado (ESPECIFICACAO R1). `center` é a inclinação
  // (força por px) dentro do alcance `centerReach`; além dele, satura em
  // center·centerReach. Até 2000 px é o mesmo atrator de antes (k·d). Com
  // 600 px a cena de 100 nós (raio > 600) ficava frouxa: inserir um nó
  // deslocava a cena 166 px em vez de 31 px (bancada, syn:100, addNode).
  center: 0.012,
  centerReach: 2000,
  damping: 0.82,
  // Contato P puro (ADR-0011): f = Kp·pen. O termo integral (Ki 0,04) mantinha
  // ciclo-limite e dobrava o tempo de assentamento; saiu do motor. Kp 0,9 com
  // 2 sub-passos recupera a folga que o integral fechava (penetração padded
  // máxima média de 0,7 px, contra 0,16 com Ki) e assenta limpo; Kp 0,9 com 1
  // sub-passo vibra. Medição: bench/layout, ex:+syn:30+syn:100 × 5 seeds (R04).
  collisionK: 0.9,        // Kp do contato de colisão
  collisionPadding: 12,
  alphaDecay: 0.012,
  alphaMin: 0.003,
  alphaKick: 0.5,   // reaquecimento de drag/release
  // Alpha mínimo de um warm restart (edição da DSL). 0,01: com a semente por
  // stress, 0,05 deslocava o syn:100 em até 35 px ao reabrir a mesma cena
  // (forças que escalam com alpha mudam o equilíbrio); 0,01 → 5,7 px, sem
  // mudar cruzamentos nem sobreposição (bancada, 3 seeds).
  warmKick: 0.01,
  substeps: 2,
  // Containers compostos (R10): Kp da colisão container×peer (null = o mesmo
  // collisionK). Coesão de container = região interna (ponto no centróide dos
  // descendentes, atrai): inclinação regionK até regionReach, depois satura.
  compositeK: null,
  regionK: 0.02,
  regionReach: 300,
  // Repouso cinético (R04): 'end' quando nenhum corpo móvel anda mais que
  // restSpeed px/tick por restTicks ticks seguidos. Alpha vira só teto.
  // restSpeed 0 desliga o critério (só o cronograma de alpha termina).
  restSpeed: 0.1,
  restTicks: 20,
  // Limite de velocidade por eixo (px/tick). null = 8 com a mola de
  // conectividade, 32 sem (o mesmo 32 do v1). Sem limite o pico chegava a
  // 368 px/tick com nós empilhados.
  velocityCap: null,
  interactionMode: 'frozen',
  // Mola de conectividade (#opt-in, Fase 3): arestas puxam seus endpoints.
  // Default OFF preserva o modelo atrator-central. Knobs de baixo nível
  // (ADR-0007) na config; chaves desconhecidas são forward-compat.
  seed: 'stress',   // semente de cold start: 'stress' | 'circle'
  connectivitySpring: false,
  edgeSpring: 0.05,
  edgeRestLength: 120,
};

// Hash FNV-1a (32 bits) do id: direção inicial da busca de lugar livre de um
// nó novo, dependente só do id (não da ordem dos blocos no YAML).
function hashId(id) {
  let h = 0x811c9dc5;
  const str = String(id);
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Semente de cold start: posições num círculo em ordem de BFS sobre as
// arestas, partindo do menor id e visitando vizinhos em ordem de id. Vizinhos
// nascem lado a lado (a semente domina os cruzamentos finais) e a ordem dos
// blocos no YAML não muda nada.
function circleSeeds(ids, neighbors) {
  const sorted = [...ids].sort();
  const idSet = new Set(ids);
  const order = [], seen = new Set();
  for (const root of sorted) {
    if (seen.has(root)) continue;
    seen.add(root);
    const queue = [root];
    while (queue.length) {
      const id = queue.shift();
      order.push(id);
      const next = (neighbors.get(id) || []).filter((m) => idSet.has(m) && !seen.has(m)).sort();
      for (const m of next) { seen.add(m); queue.push(m); }
    }
  }
  const out = new Map();
  order.forEach((id, i) => {
    const a = (i / Math.max(1, order.length)) * Math.PI * 2;
    const r = 180 + 35 * (i % 4);
    out.set(id, [Math.cos(a) * r, Math.sin(a) * r]);
  });
  return out;
}

// Semente de cold start: stress (padrão) ou o círculo por BFS (`seed:
// 'circle'`, mantido para comparação na bancada). Calculada sobre todos os
// nós da IR, com a hierarquia como aresta filho→pai.
function coldSeed(ir, neighbors, kind = 'stress') {
  const ids = ir.nodes.map((n) => n.id);
  const circle = circleSeeds(ids, neighbors);
  if (kind === 'circle') return circle;
  const links = ir.edges.map((e) => [e.source, e.target]);
  for (const n of ir.nodes) if (n.parent) links.push([n.id, n.parent]);
  return stressSeed(ids, links, { initial: circle });
}

export function startLayoutV2(ir, opts = {}) {
  const cfg = { ...DEFAULTS, ...(opts.live || {}) };
  if (opts.collision?.nodePad != null) cfg.collisionPadding = opts.collision.nodePad;
  const defaultWeight = Number.isFinite(opts.collision?.weight)
    ? Math.min(1, Math.max(0, opts.collision.weight)) : DEFAULT_WEIGHT;

  const ancestors = buildAncestors(ir);

  // Seleção de corpos: leaves + containers vazios (sem filho sobrevivente).
  const childIdSet = new Set(ir.nodes.filter((n) => n.parent).map((n) => n.parent));
  const bodyNodes = ir.nodes.filter((n) => !n.hasChildren || !childIdSet.has(n.id));

  const world = createWorld(Math.max(8, bodyNodes.length));
  const idToSlot = new Map();
  const slotToNode = new Map();
  const originalInvMass = new Map();
  const userPinned = new Set(); // slots fixados pelo usuário (fixar ao soltar)
  // Massa inversa "em repouso" do slot: 0 se pinado (DSL ou usuário).
  const restInvMass = (slot) => (userPinned.has(slot) ? 0 : originalInvMass.get(slot));
  const warn = (msg) => { if (Array.isArray(ir.warnings)) ir.warnings.push({ line: 0, msg }); };

  // Warm start (R04): o pipeline passa o último frame em seedPositions
  // (rects top-left) a cada edição. Corpos com semente nascem onde estavam;
  // corpo novo nasce no primeiro lugar livre perto dos vizinhos semeados
  // (arestas da IR); sem vizinho semeado, na semente de cold start (BFS).
  const seeds = cfg.seedPositions instanceof Map ? cfg.seedPositions : null;
  // Pins do usuário (fixar ao soltar): id -> {x, y} top-left. Vêm da sessão
  // anterior pelo pipeline, para sobreviver a edições da DSL. São estado de
  // sessão: a descrição não tem como fixar um nó numa posição do mundo.
  const userPinsIn = cfg.userPins instanceof Map ? cfg.userPins : null;
  const seedCenter = (id) => {
    const r = seeds && seeds.get(id);
    return r ? [r.x + (r.width || 0) / 2, r.y + (r.height || 0) / 2] : null;
  };
  const neighbors = new Map();
  for (const e of ir.edges) {
    if (!neighbors.has(e.source)) neighbors.set(e.source, []);
    if (!neighbors.has(e.target)) neighbors.set(e.target, []);
    neighbors.get(e.source).push(e.target);
    neighbors.get(e.target).push(e.source);
  }
  const warmRestart = !!seeds && bodyNodes.some((n) => seeds.has(n.id));
  const sizeOf = (n) => [n.hasChildren ? Math.max(120, n.width) : n.width, n.hasChildren ? Math.max(60, n.height) : n.height];

  // 1ª passada: corpos com posição conhecida (fixado na sessão ou semente).
  const center = new Map();
  for (const n of bodyNodes) {
    const [w, h] = sizeOf(n);
    const up = userPinsIn && userPinsIn.get(n.id);
    if (up) center.set(n.id, [up.x + w / 2, up.y + h / 2]);
    else { const c = seedCenter(n.id); if (c) center.set(n.id, c); }
  }
  // Corpo novo num warm restart: primeiro lugar livre (contrato padded) numa
  // espiral em volta do centróide dos vizinhos já posicionados, começando no
  // ângulo do hash do id. Nascer em cima de um vizinho empurraria a cena toda.
  // "Livre" inclui o contorno dos containers que não são ancestrais do nó: o
  // vão entre folhas pode estar dentro de um container alheio, e nascer ali o
  // faria empurrar o container inteiro (S1).
  const pad = cfg.collisionPadding;
  const parentOfId = new Map(ir.nodes.map((m) => [m.id, m.parent || null]));
  const ancestorsOfId = (id) => { const out = []; let p = parentOfId.get(id); while (p) { out.push(p); p = parentOfId.get(p); } return out; };
  const containerIds = [...new Set(bodyNodes.flatMap((m) => ancestorsOfId(m.id)))];
  const paddingOf = new Map(ir.nodes.map((m) => [m.id, m.padding ?? DEFAULT_PADDING]));
  // Contorno atual de um container, pelos centros já definidos (mesma regra
  // de computeRects, bottom-up: envoltório dos filhos — folhas e contornos dos
  // containers filhos — + padding, + header no topo).
  const childrenOfId = new Map();
  for (const m of ir.nodes) {
    if (!m.parent) continue;
    if (!childrenOfId.has(m.parent)) childrenOfId.set(m.parent, []);
    childrenOfId.get(m.parent).push(m.id);
  }
  const bodyById = new Map(bodyNodes.map((m) => [m.id, m]));
  const containerBox = (cid) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const kid of childrenOfId.get(cid) || []) {
      let r = null;
      const body = bodyById.get(kid);
      if (body) {
        const c = center.get(kid);
        if (c) { const [mw, mh] = sizeOf(body); r = { x0: c[0] - mw / 2, y0: c[1] - mh / 2, x1: c[0] + mw / 2, y1: c[1] + mh / 2 }; }
      } else r = containerBox(kid);
      if (!r) continue;
      x0 = Math.min(x0, r.x0); y0 = Math.min(y0, r.y0); x1 = Math.max(x1, r.x1); y1 = Math.max(y1, r.y1);
    }
    if (x0 === Infinity) return null;
    const p = paddingOf.get(cid);
    return { x0: x0 - p, y0: y0 - p - HEADER, x1: x1 + p, y1: y1 + p };
  };
  const freeSpot = (n, cx0, cy0) => {
    const [w, h] = sizeOf(n);
    const own = new Set(ancestorsOfId(n.id));
    const boxes = containerIds.filter((cid) => !own.has(cid)).map(containerBox).filter(Boolean);
    const fits = (x, y) => {
      for (const m of bodyNodes) {
        const c = center.get(m.id);
        if (!c || m === n) continue;
        const [mw, mh] = sizeOf(m);
        if (Math.abs(x - c[0]) < (w + mw) / 2 + 2 * pad && Math.abs(y - c[1]) < (h + mh) / 2 + 2 * pad) return false;
      }
      for (const b of boxes) {
        if (x + w / 2 + pad > b.x0 - pad && x - w / 2 - pad < b.x1 + pad &&
            y + h / 2 + pad > b.y0 - pad && y - h / 2 - pad < b.y1 + pad) return false;
      }
      return true;
    };
    const a0 = (hashId(n.id) / 4294967296) * Math.PI * 2;
    const R = Math.hypot(w, h) / 2 + 2 * pad;
    for (const k of [1, 1.5, 2, 3, 4]) {
      for (let i = 0; i < 16; i++) {
        const a = a0 + (i / 16) * Math.PI * 2;
        const x = cx0 + Math.cos(a) * R * k, y = cy0 + Math.sin(a) * R * k;
        if (fits(x, y)) return [x, y];
      }
    }
    return [cx0 + Math.cos(a0) * R * 5, cy0 + Math.sin(a0) * R * 5];
  };
  // Semente: stress no cold start; num warm restart (edição), o nó novo sem
  // vizinho posicionado usa o círculo barato — o stress do grafo inteiro
  // não casa com o layout já existente e custaria caro a cada edição.
  let coldSeeds = null;
  const seedOf = (id) => {
    if (!coldSeeds) coldSeeds = coldSeed(ir, neighbors, warmRestart ? 'circle' : cfg.seed);
    return coldSeeds.get(id);
  };
  for (const n of bodyNodes) {
    if (center.has(n.id)) continue;
    const around = (neighbors.get(n.id) || []).map((id) => center.get(id)).filter(Boolean);
    if (warmRestart && around.length) {
      const cx0 = around.reduce((acc, p) => acc + p[0], 0) / around.length;
      const cy0 = around.reduce((acc, p) => acc + p[1], 0) / around.length;
      center.set(n.id, freeSpot(n, cx0, cy0));
    } else {
      const [sx, sy] = seedOf(n.id);
      // Num warm restart, mesmo sem vizinho semeado, não nasce em cima de ninguém.
      center.set(n.id, warmRestart ? freeSpot(n, sx, sy) : [sx, sy]);
    }
  }

  // ---- regiões (ESPECIFICACAO 6): membros por região ----
  const regionList = ir.regions ? [...ir.regions.values()] : [];
  const membersOf = new Map(regionList.map((r) => [r.name, new Set()]));
  for (const n of ir.nodes) for (const name of n.regions || []) membersOf.get(name)?.add(n);
  for (const r of regionList) {
    if (r.targets === 'all') for (const n of bodyNodes) membersOf.get(r.name).add(n);
    else if (r.targets && r.targets.layers) {
      const want = new Set(r.targets.layers);
      for (const n of ir.nodes) if ((n.layers || []).some((l) => want.has(l))) membersOf.get(r.name).add(n);
    }
    // A âncora não age sobre si mesma.
    if (r.anchor && r.anchor.node) for (const n of membersOf.get(r.name)) if (n.id === r.anchor.node) membersOf.get(r.name).delete(n);
  }
  const ordered = regionList.filter((r) => r.order);
  const orderGroups = (r) => {
    const byOrder = new Map();
    for (const n of membersOf.get(r.name)) {
      if (n.order == null || !bodyById.has(n.id)) continue;
      if (!byOrder.has(n.order)) byOrder.set(n.order, []);
      byOrder.get(n.order).push(n);
    }
    return [...byOrder.keys()].sort((a, b) => a - b).map((k) => byOrder.get(k).sort((a, b) => (a.id < b.id ? -1 : 1)));
  };
  // Cold start: os nós de cada região ordenável nascem já na ordem (as
  // coordenadas do eixo são redistribuídas entre eles, na ordem declarada).
  if (!warmRestart) {
    for (const r of ordered) {
      const seq = orderGroups(r).flat().filter((n) => !(userPinsIn && userPinsIn.has(n.id)));
      const ax = r.order === 'x' ? 0 : 1;
      const vals = seq.map((n) => center.get(n.id)[ax]).sort((a, b) => a - b);
      seq.forEach((n, i) => { const c = center.get(n.id); c[ax] = vals[i]; });
    }
  }

  bodyNodes.forEach((n) => {
    const [w, h] = sizeOf(n);
    const [cx, cy] = center.get(n.id);
    const invMass = 1;
    const slot = addBody(world, {
      x: cx, y: cy, invMass,
      halfW: w / 2, halfH: h / 2,
      kind: SHAPE.RECT, dof: DOF.FREE2,
      layers: n.overlap && n.overlap.size ? n.overlap : null,
    });
    idToSlot.set(n.id, slot);
    slotToNode.set(slot, n);
    originalInvMass.set(slot, invMass);
    if (userPinsIn && userPinsIn.has(n.id)) userPinned.add(slot);
  });
  for (const slot of userPinned) world.data[slot * STRIDE + INV_MASS] = 0;

  // Hierarquia + regra de cobertura (container-bodies.js): um par não colide
  // diretamente quando suas unidades sob o ancestral comum já colidem.
  const H = createHierarchy(ir);
  const layerSets = new Map(ir.nodes.map((n) => [n.id, n.overlap && n.overlap.size ? n.overlap : null]));
  const layersOf = (id) => layerSets.get(id) || null;
  const covered = createCoverage(H, layersOf);
  const containerSet = createContainerSet(ir, H, idToSlot);

  // Exclusão de domínio: nó não colide com seu container ancestral, nem com
  // quem já está separado pela colisão das unidades (cobertura).
  function pairFilter(_world, a, b) {
    const na = slotToNode.get(a), nb = slotToNode.get(b);
    if (!na || !nb) return true;
    if (ancestors.get(na.id)?.has(nb.id)) return false;
    if (ancestors.get(nb.id)?.has(na.id)) return false;
    if (covered(na.id, nb.id)) return false;
    return true;
  }

  // Split por par dos pesos dos nós (ADR-0021), memoizado por par de ids
  // (pesos são estáticos na sessão). Com um lado imóvel (fixado ou arrasto),
  // força igual e oposta: a massa infinita já decide quem cede.
  const EVEN = [0.5, 0.5];
  const splitMemo = new Map();
  const weightSplit = (idA, idB) => {
    const key = `${idA}\u0000${idB}`;
    let v = splitMemo.get(key);
    if (v) return v;
    const sp = splitByWeight(weightOf(idA), weightOf(idB));
    v = [sp.a, sp.b];
    splitMemo.set(key, v);
    return v;
  };
  function weightOf(id) { return H.byId.get(id)?.weight ?? defaultWeight; }
  function pairSplit(a, b) {
    const d = world.data;
    if (d[a * STRIDE + INV_MASS] === 0 || d[b * STRIDE + INV_MASS] === 0) return EVEN;
    return weightSplit(slotToNode.get(a).id, slotToNode.get(b).id);
  }
  // Container é imóvel se todos os descendentes são; corpo, pelo próprio slot.
  function immovable(id) {
    const d = world.data;
    const slots = containerSet.descSlots.get(id);
    if (!slots) return d[idToSlot.get(id) * STRIDE + INV_MASS] === 0;
    for (const s of slots) if (d[s * STRIDE + INV_MASS] !== 0) return false;
    return true;
  }
  const compositeSplit = (idA, idB) => (immovable(idA) || immovable(idB) ? EVEN : weightSplit(idA, idB));

  // Âncora de uma região como função do World (sempre relativa: P7).
  const allSlots = bodyNodes.map((n) => idToSlot.get(n.id));
  const sceneAnchor = anchorOfSlots(allSlots);
  // Alvo do atrator central: o centro da cena COMO ELA NASCEU nesta sessão
  // (média dos corpos no início), parado até a próxima edição. Não é um ponto
  // do mundo (desloca-se com a cena: P7), e por ficar parado segura a cena:
  // forças sem reação (peso desigual na colisão, regra rígida presa a uma
  // âncora) não a fazem deslizar. Um centro que acompanhasse os corpos a
  // cada passo deixaria a cena inteira à deriva.
  // Numa edição (warm restart) o centro vem da sessão anterior
  // (`live.sceneCenter`, estado de sessão como as sementes): recalculá-lo a
  // cada edição deslocava a cena — o centróide em repouso não coincide com o
  // alvo quando há força sem reação, e a diferença virava deriva por edição
  // (bancada, syn:100, inserir nó: 53 px contra 10 px).
  const carried = warmRestart && Array.isArray(cfg.sceneCenter) && cfg.sceneCenter.every(Number.isFinite)
    ? [cfg.sceneCenter[0], cfg.sceneCenter[1]] : null;
  const sceneCenter0 = carried || (allSlots.length ? sceneAnchor(world) : [0, 0]);
  const slotsOfNodes = (nodes) => {
    const out = [];
    for (const n of nodes) {
      if (idToSlot.has(n.id)) out.push(idToSlot.get(n.id));
      else if (containerSet.descSlots.has(n.id)) out.push(...containerSet.descSlots.get(n.id));
    }
    return out;
  };
  const anchors = new Map();
  const anchorFor = (r) => {
    if (anchors.has(r.name)) return anchors.get(r.name);
    let fn;
    const a = r.anchor;
    if (a.scene) fn = sceneAnchor;
    else if (a.members) {
      const slots = slotsOfNodes(membersOf.get(r.name));
      if (!slots.length) warn(`região "${r.name}": anchor members sem membros; usa o centro da cena`);
      fn = slots.length ? anchorOfSlots(slots) : sceneAnchor;
    } else if (a.node) {
      const slots = slotsOfNodes([{ id: a.node }]);
      fn = slots.length === 1 ? anchorOfSlot(slots[0]) : (slots.length ? anchorOfSlots(slots) : sceneAnchor);
    } else if (a.region) {
      // Apoia-se no ponto de referência da outra região (a IR já tirou ciclos).
      const other = ir.regions.get(a.region);
      const [rx, ry] = zoneRef(other.zone);
      fn = anchorOffset(anchorFor(other), rx, ry);
    } else {
      const slots = bodyNodes.filter((n) => (n.layers || []).includes(a.layer)).map((n) => idToSlot.get(n.id));
      if (!slots.length) warn(`região "${r.name}": a camada "${a.layer}" não tem nós; usa o centro da cena`);
      fn = slots.length ? anchorOfSlots(slots) : sceneAnchor;
    }
    anchors.set(r.name, fn);
    return fn;
  };
  for (const r of regionList) anchorFor(r);

  // Forças de região: as declaradas (k numérico) + as internas (atrator
  // central e coesão de container), todas no perfil linear limitado.
  const forceEntries = [{
    zone: { type: 'point', x: 0, y: 0 }, effect: 'attract',
    k: cfg.center * cfg.centerReach, reach: cfg.centerReach, anchor: () => sceneCenter0,
    bodies: allSlots, groups: [],
  }];
  for (const c of containerSet.conts) {
    const slots = containerSet.descSlots.get(c.id);
    if (slots.length < 2) continue;
    forceEntries.push({
      zone: { type: 'point', x: 0, y: 0 }, effect: 'attract',
      k: cfg.regionK * cfg.regionReach, reach: cfg.regionReach, anchor: anchorOfSlots(slots),
      bodies: slots, groups: [],
    });
  }
  for (const r of regionList) {
    if (r.k === 'rigid') continue;
    const bodies = [], groups = [];
    for (const n of membersOf.get(r.name)) {
      if (idToSlot.has(n.id)) bodies.push(idToSlot.get(n.id));
      else if (containerSet.descSlots.has(n.id)) groups.push(containerSet.descSlots.get(n.id));
    }
    if (bodies.length || groups.length) {
      forceEntries.push({ zone: r.zone, effect: r.effect, k: r.k, reach: r.reach, anchor: anchors.get(r.name), bodies, groups });
    }
  }

  const contributors = [createRegionForces({ entries: forceEntries })];
  // `live.collision: false` desliga a separação (nós podem se sobrepor).
  if (cfg.collision !== false) {
    contributors.push(
      createCollision({ Kp: cfg.collisionK, pad: cfg.collisionPadding, pairFilter, split: pairSplit }),
      createCompositeCollision({
        set: containerSet, H, idToSlot, layersOf, covered, split: compositeSplit,
        Kp: cfg.compositeK ?? cfg.collisionK, pad: cfg.collisionPadding,
      }),
    );
  }

  // Campo opt-in: mola de conectividade (Fase 3). Conecta endpoints que são
  // corpos (leaves / containers vazios); arestas tocando container com filhos
  // (posição derivada, sem corpo) são puladas.
  if (cfg.connectivitySpring) {
    const edges = [];
    for (const e of ir.edges) {
      const a = idToSlot.get(e.source), b = idToSlot.get(e.target);
      if (a === undefined || b === undefined) continue;
      const edge = { a, b, rest: cfg.edgeRestLength };
      // Ponta dentro de um container que não contém a outra: a força vai para
      // o grupo inteiro (a unidade sob o LCA), como na colisão composta.
      const [ua, ub] = H.unitsUnderLca(e.source, e.target);
      if (ua !== e.source && containerSet.descSlots.has(ua)) edge.ga = containerSet.descSlots.get(ua);
      if (ub !== e.target && containerSet.descSlots.has(ub)) edge.gb = containerSet.descSlots.get(ub);
      edges.push(edge);
    }
    if (edges.length) contributors.push(createConnectivitySpring({ k: cfg.edgeSpring, edges }));
  }

  // Regras rígidas (k: rigid) por corpo e ordem por região ordenável.
  // Container com filhos não recebe regra rígida (a IR avisa).
  const constraints = [];
  for (const r of regionList) {
    if (r.k !== 'rigid') continue;
    for (const n of membersOf.get(r.name)) {
      if (!idToSlot.has(n.id)) continue;
      constraints.push(createRigidRegion({
        slot: idToSlot.get(n.id), zone: r.zone, effect: r.effect, reach: r.reach, anchor: anchors.get(r.name),
      }));
    }
  }
  for (const r of ordered) {
    const groups = orderGroups(r).map((g) => g.map((n) => idToSlot.get(n.id)));
    if (groups.length > 1) constraints.push(createOrderConstraint({ axis: r.order, groups, pad: cfg.collisionPadding }));
  }

  const solver = createSolver(
    { contributors, constraints },
    {
      integrator: {
        damping: cfg.damping, dampingOrder: 'after',
        velocityCap: cfg.velocityCap ?? (cfg.connectivitySpring ? 8 : 32),
      },
      substeps: cfg.substeps,
      // Warm restart parte do alpha anterior (no mínimo warmKick), não de 1:
      // a cena reajusta em vez de re-explodir.
      alpha0: anyMovable() ? (warmRestart ? Math.max(cfg.seedAlpha || 0, cfg.warmKick) : 1) : 0,
      alphaDecay: cfg.alphaDecay,
      alphaMin: cfg.alphaMin,
    },
  );

  function anyMovable() {
    for (const slot of originalInvMass.keys()) if (restInvMass(slot) > 0) return true;
    return false;
  }

  // ---- mapeamento World → modelo visual ----
  const rectBuf = new Map();
  function commit() {
    // Geometria única (container-bodies.computeRects), a mesma da colisão
    // composta: corpos pelo AABB do slot, containers bottom-up.
    const rects = computeRects(world, containerSet, idToSlot, rectBuf);
    const positions = new Map();
    const containers = new Map();
    for (const n of bodyNodes) {
      const r = rects.get(n.id);
      if (n.hasChildren) containers.set(n.id, { ...r, padding: n.padding || 24 });
      else positions.set(n.id, { x: r.x, y: r.y, width: r.width, height: r.height });
    }
    for (const c of containerSet.conts) {
      const r = rects.get(c.id);
      if (r) containers.set(c.id, { ...r });
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const merge = (x, y, w, h) => {
      if (x < minX) minX = x; if (y < minY) minY = y;
      if (x + w > maxX) maxX = x + w; if (y + h > maxY) maxY = y + h;
    };
    for (const p of positions.values()) merge(p.x, p.y, p.width, p.height);
    for (const c of containers.values()) merge(c.x, c.y, c.width, c.height);
    const bounds = Number.isFinite(minX)
      ? { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
      : { x: 0, y: 0, width: 0, height: 0 };
    session.positions = positions;
    session.containers = containers;
    session.bounds = bounds;
  }

  // ---- sessão (contrato do adapter) ----
  const listeners = { tick: new Set(), end: new Set() };
  let stopped = false, endEmitted = false, rafHandle = null;

  function emit(ev) { for (const cb of listeners[ev]) cb(session); }

  // Termina quando os corpos param (critério cinético) ou, no máximo, quando
  // alpha chega ao piso: o solver o prende EXATAMENTE em alphaMin
  // (solver.js: max(alphaMin, …)), então o teto é alpha <= alphaMin.
  let stillTicks = 0, maxSpeed = 0, kineticEnergy = 0;

  function measureMotion() {
    const d = world.data;
    let vmax2 = 0, ke = 0;
    for (const slot of originalInvMass.keys()) {
      const o = slot * STRIDE;
      const im = d[o + INV_MASS];
      if (im === 0) continue; // pinado ou congelado no drag
      const v2 = d[o + VX] * d[o + VX] + d[o + VY] * d[o + VY];
      if (v2 > vmax2) vmax2 = v2;
      ke += 0.5 * v2 / im;
    }
    maxSpeed = Math.sqrt(vmax2);
    kineticEnergy = ke;
    if (cfg.restSpeed > 0 && maxSpeed < cfg.restSpeed) stillTicks++;
    else stillTicks = 0;
  }

  const settled = () => solver.alpha <= cfg.alphaMin
    || (cfg.restSpeed > 0 && stillTicks >= cfg.restTicks);

  // Reaquecimento (drag, release, warm restart): zera o contador de repouso.
  function kick(a) { solver.kick(a); stillTicks = 0; }

  function stepOnce() {
    if (stopped) return;
    solver.tick(world);
    measureMotion();
    commit();
    emit('tick');
    if (settled()) {
      if (!endEmitted) { endEmitted = true; emit('end'); }
      cancelLoop();
    } else {
      endEmitted = false;
    }
  }

  function loop() { rafHandle = null; if (stopped) return; stepOnce(); if (!settled()) ensureRunning(); }
  function ensureRunning() {
    if (stopped || rafHandle != null) return;
    if (typeof requestAnimationFrame !== 'undefined') rafHandle = requestAnimationFrame(loop);
  }
  function cancelLoop() {
    if (rafHandle != null && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(rafHandle);
    rafHandle = null;
  }

  const session = {
    // Regiões com `draw: true`, na posição atual (âncora aplicada).
    get regions() {
      return regionList.filter((r) => r.draw).map((r) => {
        const [ox, oy] = anchors.get(r.name)(world);
        return { name: r.name, label: r.label ?? r.name, effect: r.effect, zone: zoneInWorld(r.zone, ox, oy) };
      });
    },
    positions: new Map(),
    containers: new Map(),
    bounds: { x: 0, y: 0, width: 0, height: 0 },
    on(ev, cb) { listeners[ev].add(cb); return () => listeners[ev].delete(cb); },
    update(patch) {
      if (!patch) return;
      const d = world.data;
      if (patch.drag) {
        const drags = Array.isArray(patch.drag) ? patch.drag : [patch.drag];
        const active = new Set();
        for (const dd of drags) {
          const slot = idToSlot.get(dd.id);
          if (slot === undefined) continue;
          const o = slot * STRIDE;
          const n = slotToNode.get(slot);
          const w = n.hasChildren ? Math.max(120, n.width) : n.width;
          const h = n.hasChildren ? Math.max(60, n.height) : n.height;
          d[o + X] = dd.x + w / 2; d[o + Y] = dd.y + h / 2;
          d[o + VX] = 0; d[o + VY] = 0;
          d[o + INV_MASS] = 0; // fixo no cursor durante o drag
          active.add(slot);
        }
        if (!active.size) return;
        if (cfg.interactionMode === 'frozen') {
          // congela todos os outros móveis no lugar
          for (const slot of originalInvMass.keys()) {
            if (active.has(slot)) continue;
            world.data[slot * STRIDE + INV_MASS] = 0;
          }
        }
        kick(cfg.alphaKick);
        ensureRunning();
      }
      if (patch.release) {
        // Soltar devolve o nó às forças; com `pin: true` (Shift + arrasto ou
        // toque longo) ele fica fixo onde caiu, até o fim da sessão.
        const rels = Array.isArray(patch.release) ? patch.release : [patch.release];
        for (const id of rels) {
          const slot = idToSlot.get(id);
          if (slot === undefined) continue;
          const o = slot * STRIDE;
          if (patch.pin) {
            userPinned.add(slot);
            d[o + VX] = 0; d[o + VY] = 0;
          } else {
            userPinned.delete(slot);
          }
          d[o + INV_MASS] = restInvMass(slot);
        }
        if (cfg.interactionMode === 'frozen') {
          for (const slot of originalInvMass.keys()) world.data[slot * STRIDE + INV_MASS] = restInvMass(slot);
        }
        kick(cfg.alphaKick);
        ensureRunning();
      }
    },
    tick() { stepOnce(); },
    stop() { stopped = true; cancelLoop(); },
    get alpha() { return solver.alpha; },
    // Centro da cena desta sessão (alvo do atrator central), para o pipeline
    // repassar à próxima sessão numa edição.
    get sceneCenter() { return [sceneCenter0[0], sceneCenter0[1]]; },
    // Pins do usuário (id -> {x, y} top-left), para o pipeline repassar à
    // próxima sessão numa edição da DSL.
    get userPins() {
      const out = new Map();
      for (const slot of userPinned) {
        const id = slotToNode.get(slot).id;
        const r = session.positions.get(id) || session.containers.get(id);
        if (r) out.set(id, { x: r.x, y: r.y });
      }
      return out;
    },
    // Observáveis de movimento do último tick (px/tick e ½·Σ m·v²).
    get maxSpeed() { return maxSpeed; },
    get kineticEnergy() { return kineticEnergy; },
  };

  commit(); // commit inicial para subscribers verem algo

  if (solver.alpha <= cfg.alphaMin) {
    queueMicrotask(() => { if (stopped) return; emit('tick'); endEmitted = true; emit('end'); });
  } else if (typeof requestAnimationFrame !== 'undefined') {
    ensureRunning();
  } else {
    queueMicrotask(() => { if (!stopped) emit('tick'); });
  }

  return session;
}
