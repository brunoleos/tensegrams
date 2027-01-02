// Compilador de LAYOUT: IR → World físico (motor unificado src/physics/).
//
// Traduz o GraphIR num World de corpos + contributors + constraints e expõe o
// MESMO contrato de sessão de src/layout/adapter.js (positions/containers/
// bounds/on/tick/update/stop/alpha). É o motor do adapter `live`, o único.
//
// Modelo físico:
//   - corpos = TODOS os nós da IR e o texto de cada aresta (edge-texts.js). O motor resolve UM nível: quem compõe a
//     hierarquia é src/layout/nested.js (escala aninhada, spec containers),
//     que chama este módulo uma vez por container, com os filhos diretos
//     como corpos simples.
//   - sobreposição (spec sobreposicao): todo par de nós colide,
//     salvo os que compartilham camada de sobreposição (`node.overlap`, que
//     vira `layers` do corpo).
//   - peso do nó (`node.weight`, padrão `collision.weight` da config, 0,5):
//     split POR PAR na colisão (weightSplit, ADR-0021); não vira massa.
//     Massa = 1, ou infinita (invMass 0) para nó arrastado ou fixado na
//     sessão (Shift + arrasto).
//   - forças: regiões (declaradas + a interna: o atrator central) + colisão
//     P + o cabo de cada aresta, que puxa os dois nós (`live.tension`).
//   - constraints: regiões rígidas e ordem.
//   - SEM COORDENADA ABSOLUTA (P7, spec premissas): nada no motor se apoia num
//     ponto do mundo. O atrator central puxa para o centro da própria cena e
//     toda região tem âncora. Deslocar a cena inteira desloca o resultado
//     por igual (tests/layout/translation-invariance.test.js).
//
// Calibração (massa/Kp/substeps) é deliberadamente provisória. Paridade é
// por invariante + equivalência visual, não byte-a-byte.

import { weightSplit as splitByWeight } from './collision.js';
import { stressSeed, orientSeeds } from './stress-seed.js';
import {
  createWorld, addBody, clearForces, STRIDE, X, Y, VX, VY, FX, FY, INV_MASS, HALF_W, HALF_H, SHAPE, DOF,
} from '../physics/world.js';
import { createSolver } from '../physics/solver.js';
import { createCables } from '../physics/contributors/cable.js';
import { createCollision } from '../physics/collision.js';
import {
  createRegionForces, createRigidRegion, createOrderConstraint,
  anchorOfSlot, anchorOfSlots, anchorOffset, zoneInWorld,
} from './region-engine.js';
import { zoneRef } from '../dsl/regions-ir.js';
import { createSeparation } from './separation.js';
import { createCorridor } from './corridor.js';
import { findConflicts } from './conflicts.js';
import { textsOf, createTextBeside, createTextBetween, createTextOnLoop } from './edge-texts.js';
import { withDefaults } from '../dsl/config.js';
import { THIN } from '../rounding.js';

// Todo número vem da config (dsl/config-default.js, com os motivos dos valores):
//   - o atrator central é uma região interna: um ponto no CENTRO DA CENA (média
//     dos corpos no início da sessão, não a origem do mundo: P7) que atrai todo
//     corpo, no perfil linear limitado (spec regioes);
//   - repouso cinético (R04): 'end' quando nenhum corpo móvel anda mais que
//     `live.restSpeed` por passo por `live.restTicks` passos seguidos. Alpha vira só teto.
//     Com 0, só o cronograma de alpha termina.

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
function circleSeeds(ids, neighbors, { radius, ring, rings }) {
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
    const r = radius + ring * (i % rings);
    out.set(id, [Math.cos(a) * r, Math.sin(a) * r]);
  });
  return out;
}

// Semente de cold start: stress (padrão) ou o círculo por BFS (`seed:
// 'circle'`, mantido para comparação na bancada). Calculada sobre todos os
// nós da IR. `seed`: o bloco da config.
function coldSeed(ir, neighbors, seed, kind) {
  const ids = ir.nodes.map((n) => n.id);
  const circle = circleSeeds(ids, neighbors, seed);
  if (kind === 'circle') return circle;
  const links = ir.edges.map((e) => [e.source, e.target]);
  return stressSeed(ids, links, { initial: circle, ...seed });
}

export function startLayoutV2(ir, opts = {}) {
  const config = withDefaults(opts), cfg = config.live, { nodePad, weight: defaultWeight } = config.collision;

  // Todo nó é um corpo (um nível só; a hierarquia é de layout/nested.js).
  const bodyNodes = ir.nodes;

  const world = createWorld(Math.max(1, bodyNodes.length));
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
  const sizeOf = (n) => [n.width, n.height];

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
  const pad = nodePad;
  const bodyById = new Map(bodyNodes.map((m) => [m.id, m]));
  const freeSpot = (n, cx0, cy0) => {
    const [w, h] = sizeOf(n);
    const fits = (x, y) => {
      for (const m of bodyNodes) {
        const c = center.get(m.id);
        if (!c || m === n) continue;
        const [mw, mh] = sizeOf(m);
        if (Math.abs(x - c[0]) < (w + mw) / 2 + 2 * pad && Math.abs(y - c[1]) < (h + mh) / 2 + 2 * pad) return false;
      }
      return true;
    };
    const a0 = (hashId(n.id) / 2 ** 32) * Math.PI * 2;
    const R = Math.hypot(w, h) / 2 + 2 * pad;
    const { turns, step } = config.seed;
    for (let k = 1; ; k += step) {
      for (let i = 0; i < turns; i++) {
        const a = a0 + (i / turns) * Math.PI * 2;
        const x = cx0 + Math.cos(a) * R * k, y = cy0 + Math.sin(a) * R * k;
        if (fits(x, y)) return [x, y];
      }
    }
  };
  // Semente: stress no cold start; num warm restart (edição), o nó novo sem
  // vizinho posicionado usa o círculo barato — o stress do grafo inteiro
  // não casa com o layout já existente e custaria caro a cada edição.
  let coldSeeds = null;
  const seedOf = (id) => {
    if (!coldSeeds) {
      coldSeeds = coldSeed(ir, neighbors, config.seed, warmRestart ? 'circle' : cfg.seed);
      // `live.seedToward` (layout/nested.js): vira o conteúdo de um container
      // para os vizinhos de fora. Só no cold start: numa edição o layout que
      // já existe manda.
      if (!warmRestart && cfg.seedToward instanceof Map) coldSeeds = orientSeeds(coldSeeds, cfg.seedToward);
    }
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

  // ---- regiões (spec regioes): membros por região ----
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

  // ---- textos das arestas (spec arestas): um corpo para o de cada laço e para os que pediram
  // espaço, que são as chaves de `textSeeds` ----
  const textSeeds = cfg.textSeeds instanceof Map ? cfg.textSeeds : null;
  const texts = (ir.texts || textsOf(ir, config)).filter((t) => idToSlot.has(t.a) && idToSlot.has(t.b) && ((t.a === t.b && !t.beside) || textSeeds?.has(t.id)));
  const textPad = nodePad * cfg.textGap;
  const textSlots = new Map();      // slot → texto
  {
    const pairs = new Map();        // textos do mesmo par nascem lado a lado
    const pairOf = (t) => (t.a < t.b ? `${t.a}\u0000${t.b}` : `${t.b}\u0000${t.a}`);
    for (const t of texts) { const k = pairOf(t); if (!pairs.has(k)) pairs.set(k, []); pairs.get(k).push(t); }
    for (const t of texts) {
      const [ax, ay] = center.get(t.a), [bx, by] = center.get(t.b), mates = pairs.get(pairOf(t));
      const side = (mates.indexOf(t) - (mates.length - 1) / 2) * (t.width + 2 * textPad);
      const [x, y] = (warmRestart && textSeeds?.get(t.id)) || [(ax + bx) / 2 + side, (ay + by) / 2];
      t.slot = addBody(world, { x, y, invMass: 1, halfW: t.width / 2, halfH: t.height / 2, kind: SHAPE.RECT, dof: DOF.FREE2 });
      textSlots.set(t.slot, t);
      slotToNode.set(t.slot, { id: `texto «${t.label}»`, text: t });
      originalInvMass.set(t.slot, 1);
    }
  }
  const isText = (slot) => textSlots.has(slot);
  const padOf = (slot) => (isText(slot) ? textPad : nodePad);
  // O vão que as pontas pediram entre dois nós, ou entre um nó e a parede (room.js). `live.gaps`:
  // [{ a, b, gap }], nós ou textos de arestas; com `axis`, é um corredor (corridor.js); ou
  // { a, side, gap } para a parede, já sem a folga de dentro do container.
  const rooms = new Map(), walls = [];
  const corridors = [];
  const slotOf = (id) => idToSlot.get(id) ?? texts.find((t) => t.id === id)?.slot;
  for (const { a, b, side, axis, within, gap } of cfg.gaps || []) {
    const A = slotOf(a), B = slotOf(b);
    if (side) walls.push({ a, side, gap });
    else if (axis) { if (A !== undefined && B !== undefined) corridors.push({ a: A, b: B, axis, gap, within }); }
    else if (A !== undefined && B !== undefined) for (const [p, q] of [[A, B], [B, A]]) { if (!rooms.has(p)) rooms.set(p, new Map()); rooms.get(p).set(q, gap); }
  }
  const roomOf = (a, b) => rooms.get(a)?.get(b) || 0, pairPad = (a, b) => Math.max(padOf(a) + padOf(b), roomOf(a, b));

  // Split por par dos pesos dos nós (ADR-0021), memoizado por par de ids
  // (pesos são estáticos na sessão). Com um lado imóvel (fixado ou arrasto),
  // força igual e oposta: a massa infinita já decide quem cede.
  const EVEN = [1 / 2, 1 / 2];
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
  function weightOf(id) { return bodyById.get(id)?.weight ?? defaultWeight; }
  function pairSplit(a, b) {
    const d = world.data;
    if (d[a * STRIDE + INV_MASS] === 0 || d[b * STRIDE + INV_MASS] === 0) return EVEN;
    return weightSplit(slotToNode.get(a).id, slotToNode.get(b).id);
  }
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
    for (const n of nodes) if (idToSlot.has(n.id)) out.push(idToSlot.get(n.id));
    return out;
  };
  // Âncora de cada região: sempre um elemento (P7). Sem elemento para se
  // apoiar aqui (membros que não existem, camada vazia, nó escondido ou
  // recolhido), a região não vale neste desenho: não há um "lugar do plano"
  // para onde cair.
  const anchors = new Map();
  const anchorFor = (r) => {
    if (anchors.has(r.name)) return anchors.get(r.name);
    let fn = null;
    const a = r.anchor;
    if (a.container) {
      // Âncora no próprio container, dentro dele (o motor aninhado traduz):
      // o referencial deste nível é o container, e o centro dele é o centro
      // da cena deste nível como nasceu (parado, como o do atrator central).
      fn = () => sceneCenter0;
    } else if (a.members) {
      const slots = slotsOfNodes(membersOf.get(r.name));
      if (!slots.length) warn(`região "${r.name}": anchor members sem membros; a região não vale`);
      else fn = anchorOfSlots(slots);
    } else if (a.node) {
      const slots = slotsOfNodes([{ id: a.node }]);
      if (slots.length) fn = slots.length === 1 ? anchorOfSlot(slots[0]) : anchorOfSlots(slots);
    } else if (a.region) {
      // Apoia-se no ponto de referência da outra região (a IR já tirou ciclos).
      const other = ir.regions.get(a.region);
      const base = anchorFor(other);
      if (base) { const [rx, ry] = zoneRef(other.zone); fn = anchorOffset(base, rx, ry); }
    } else if (a.layer) {
      const slots = bodyNodes.filter((n) => (n.layers || []).includes(a.layer)).map((n) => idToSlot.get(n.id));
      if (!slots.length) warn(`região "${r.name}": a camada "${a.layer}" não tem nós; a região não vale`);
      else fn = anchorOfSlots(slots);
    }
    // Região que atrai todos os nós em que se apoia: um deslocamento mandaria cada
    // um ficar longe do centro de todos eles, e a cena corria atrás de si mesma
    // para sempre. Vale o centro deles.
    if (fn?.slots && r.effect === 'attract') {
      const mine = new Set(slotsOfNodes(membersOf.get(r.name))), [rx, ry] = zoneRef(r.zone);
      if (fn.slots.every((s) => mine.has(s))) fn = anchorOffset(fn, -rx, -ry);
    }
    anchors.set(r.name, fn);
    return fn;
  };
  for (const r of regionList) anchorFor(r);
  for (const list of [regionList, ordered]) {
    for (let i = list.length - 1; i >= 0; i--) if (!anchors.get(list[i].name)) list.splice(i, 1);
  }

  // Forças de região: as declaradas (k numérico) + a interna (atrator
  // central), todas no perfil linear limitado.
  const forceEntries = [{
    name: 'centro', zone: { type: 'point', x: 0, y: 0 }, effect: 'attract',
    k: cfg.center * cfg.centerReach, reach: cfg.centerReach, anchor: () => sceneCenter0,
    bodies: allSlots, groups: [],
  }];
  for (const r of regionList) {
    if (r.k === 'rigid') continue;
    const bodies = slotsOfNodes(membersOf.get(r.name));
    if (bodies.length) {
      forceEntries.push({ name: r.name, zone: r.zone, effect: r.effect, k: r.k, reach: r.reach, anchor: anchors.get(r.name), bodies, groups: [] });
    }
  }

  const contributors = [createRegionForces({ entries: forceEntries })];
  // `live.collision: false` desliga a separação (nós podem se sobrepor).
  // O texto não colide com os nós da própria aresta: quem cuida desse vão é a
  // regra que o mantém entre eles. Dois textos no mesmo tipo de vão se separam
  // ao longo dele, e não empurrando os nós para longe.
  const holds = new Map();          // slot do texto → regra que o prende
  let contact = null, pull = null;
  if (cfg.collision !== false) {
    contributors.push(contact = createCollision({
      Kp: cfg.collisionK, pad: textSlots.size ? padOf : nodePad, split: pairSplit,
      ...(rooms.size ? { pairPad, widest: Math.max(...[...rooms.values()].flatMap((m) => [...m.values()])) / 2 } : {}),
      pairFilter: textSlots.size ? (w, a, b) => !ownText(a, b) && !ownText(b, a) && !sameLoops(a, b) : null,
      axisOf: textSlots.size ? (a, b) => {
        // dois textos: um deles, no laço, não anda (axis null)
        if (!holds.has(a) || !holds.has(b)) return null;
        const p = holds.get(a).axis ?? holds.get(b).axis, q = holds.get(b).axis ?? p;
        return p === null || p !== q ? null : (p === X ? Y : X);
      } : null,
    }));
  }
  // Os textos dos laços de um nó já nascem em cantos e anéis diferentes.
  function sameLoops(a, b) { const x = textSlots.get(a), y = textSlots.get(b); return !!x && !!y && x.a === x.b && y.a === y.b && x.a === y.a; }
  function ownText(t, n) { const x = textSlots.get(t); return !!x && (idToSlot.get(x.a) === n || idToSlot.get(x.b) === n); }

  // O cabo de cada aresta do nível. A mão vence por ser massa infinita; a
  // sobreposição e as regiões rígidas, por virem depois das forças.
  if (cfg.tension > 0) {
    const cables = ir.edges.map((e) => ({ a: idToSlot.get(e.source), b: idToSlot.get(e.target) }))
      .filter(({ a, b }) => a !== undefined && b !== undefined && a !== b);
    if (cables.length) contributors.push(pull = createCables({ cables, tension: cfg.tension, slack: cfg.slack, split: cfg.collision !== false ? pairSplit : null, touching: (w, a, b) => {
      const d = w.data, A = a * STRIDE, B = b * STRIDE, pad = pairPad(a, b);
      return Math.abs(d[A + X] - d[B + X]) < d[A + HALF_W] + d[B + HALF_W] + pad && Math.abs(d[A + Y] - d[B + Y]) < d[A + HALF_H] + d[B + HALF_H] + pad;
    } }));
  }

  // Regras rígidas (k: rigid) por corpo e ordem por região ordenável.
  const constraints = [];
  const wary = new Map();           // quem uma regra pôs em cima de alguém (separation.js)
  const drift = [0, 0];             // quanto as regras deslocaram o conjunto (idem)
  // Para o aviso de conflito (conflicts()): cada regra rígida por nó e cada
  // região ordenável, na ordem em que o motor as aplica.
  const rigidRules = [];
  const orderRules = [];
  for (const r of regionList) {
    if (r.k !== 'rigid') continue;
    for (const n of membersOf.get(r.name)) {
      if (!idToSlot.has(n.id)) continue;
      // Reação na âncora (region-engine.js): com âncora de um nó só, a
      // parte dela segue os pesos dos dois (ADR-0021), como na colisão.
      const anchor = anchors.get(r.name);
      const one = anchor.slots && anchor.slots.length === 1 ? slotToNode.get(anchor.slots[0]) : null;
      const rule = createRigidRegion({
        slot: idToSlot.get(n.id), zone: r.zone, effect: r.effect, reach: r.reach, anchor,
        share: one ? weightSplit(n.id, one.id)[1] : 1 / 2, wary, creep: config.rules.creep, drift,
      });
      constraints.push(rule);
      rigidRules.push({ node: n.id, slot: idToSlot.get(n.id), region: r.name, rule });
    }
  }
  for (const r of ordered) {
    const groups = orderGroups(r).map((g) => g.map((n) => idToSlot.get(n.id)));
    if (groups.length > 1) {
      const rule = createOrderConstraint({ axis: r.order, groups, gapOf: pairPad, passes: config.rules.sweeps });
      constraints.push(rule);
      orderRules.push({ region: r.name, axis: r.order, groups, rule });
    }
  }

  // O texto fica entre os seus dois nós, ou no canto do laço.
  {
    const orderOf = new Map();      // slot → [{ rule, group }]
    for (const r of orderRules) r.groups.forEach((g, i) => g.forEach((s) => {
      if (!orderOf.has(s)) orderOf.set(s, []);
      orderOf.get(s).push({ axis: r.axis, region: r.region, group: i });
    }));
    const orderedAxis = (a, b) => {
      for (const p of orderOf.get(a) || []) for (const q of orderOf.get(b) || []) if (p.region === q.region && p.group !== q.group) return p.axis;
      return null;
    };
    const taken = new Map();        // nó → os textos em cada lugar em volta dele
    for (const t of texts) {
      const a = idToSlot.get(t.a), b = idToSlot.get(t.b), gaps = [a, b].map((n, i) => Math.max(Math.max(nodePad, t.ends[i]) + textPad, roomOf(n, t.slot)));
      let hold;
      if (a === b) {
        if (!taken.has(a)) taken.set(a, new Map());
        hold = (t.beside ? createTextBeside : createTextOnLoop)({ a, t: t.slot, gap: gaps[0], taken: taken.get(a), pad: Math.max(nodePad, ...t.folds), loop: config.loop, busy: (x, y, hw, hh) => {
          const d = world.data;
          for (const s of slotToNode.keys()) {
            if (s === a || s === t.slot) continue;
            const o = s * STRIDE;
            if (Math.abs(d[o + X] - x) < d[o + HALF_W] + hw && Math.abs(d[o + Y] - y) < d[o + HALF_H] + hh) return true;
          }
          return false;
        } });
      } else {
        hold = createTextBetween({ a, b, t: t.slot, gaps, axis: orderedAxis(a, b), share: moveShare, push: cfg.collision !== false, live: cfg });
      }
      holds.set(t.slot, hold);
      constraints.push(hold);
    }
    if (holds.size) contributors.push({ apply(w, ctx) { for (const h of holds.values()) h.pull(w, ctx?.alpha ?? 1); } });
  }
  const lanes = cfg.collision !== false ? corridors.map((c) => ({ ...c, rule: createCorridor({ ...c, share: moveShare }) })) : [];
  for (const { rule } of lanes) constraints.push(rule);
  // Por último em cada passo: ninguém cobre ninguém (separation.js).
  if (cfg.collision !== false && (constraints.length || rooms.size)) {
    const bound = new Map();        // slot → quanto falta para cada regra dele
    const bind = (slot, f) => { if (!bound.has(slot)) bound.set(slot, []); bound.get(slot).push(f); };
    for (const r of rigidRules) bind(r.slot, (w) => r.rule.residual(w));
    const rigid = new Map([...bound].map(([slot, list]) => [slot, [...list]]));
    for (const r of orderRules) for (const g of r.groups) for (const s of g) bind(s, r.rule.residualOf(s));
    for (const [slot, h] of holds) {
      const t = textSlots.get(slot), f = (w) => h.residual(w);
      bind(slot, f);
      for (const id of new Set([t.a, t.b])) bind(idToSlot.get(id), f);
    }
    for (const { a, b, rule } of lanes) { bind(a, rule.residual); bind(b, rule.residual); }
    // quem se afasta por uma ponta também não pode parar em cima de um terceiro
    for (const slot of rooms.keys()) if (!bound.has(slot)) bound.set(slot, []);
    constraints.push(createSeparation({
      slots: [...slotToNode.keys()], bound, rigid, padOf, roomOf, share: moveShare, tight: config.collision.tight, rules: config.rules, wary, drift,
      between: texts.filter((t) => t.a !== t.b).map((t) => ({ a: idToSlot.get(t.a), b: idToSlot.get(t.b), squeezed: holds.get(t.slot).squeezed })),
      skip: (a, b) => ownText(a, b) || ownText(b, a) || sameLoops(a, b),
      reach: cfg.velocityCap / cfg.substeps,
    }));
  }
  // Quem anda quando dois corpos têm de se afastar: só os que podem.
  function moveShare(a, b) {
    const d = world.data, ma = d[a * STRIDE + INV_MASS] !== 0, mb = d[b * STRIDE + INV_MASS] !== 0;
    if (ma && mb) return pairSplit(a, b);
    return [ma ? 1 : 0, mb ? 1 : 0];
  }

  const solver = createSolver(
    { contributors, constraints },
    {
      integrator: {
        damping: cfg.damping, dampingOrder: 'after',
        velocityCap: cfg.velocityCap,
      },
      substeps: cfg.substeps,
      // Regras rígidas repartem a correção com a âncora (ação e reação):
      // com mais de uma por âncora, ou encadeadas, um passe não fecha.
      constraintPasses: constraints.length > 1 ? config.rules.passes : 1,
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
  function commit() {
    // Cada corpo pelo AABB do seu slot. Nó marcado como container (vazio ou
    // recolhido) sai em `containers`; os outros, em `positions`.
    const positions = new Map();
    const containers = new Map();
    const d = world.data;
    for (const n of bodyNodes) {
      const o = idToSlot.get(n.id) * STRIDE;
      const hw = d[o + HALF_W], hh = d[o + HALF_H];
      const r = { x: d[o + X] - hw, y: d[o + Y] - hh, width: 2 * hw, height: 2 * hh };
      if (n.hasChildren) containers.set(n.id, { ...r, padding: n.padding ?? config.container.padding });
      else positions.set(n.id, r);
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const merge = (x, y, w, h) => {
      if (x < minX) minX = x; if (y < minY) minY = y;
      if (x + w > maxX) maxX = x + w; if (y + h > maxY) maxY = y + h;
    };
    for (const p of positions.values()) merge(p.x, p.y, p.width, p.height);
    for (const c of containers.values()) merge(c.x, c.y, c.width, c.height);
    // o lugar de uma ponta entre o nó e a parede
    for (const { a, side, gap } of walls) {
      const r = positions.get(a) || containers.get(a), { x = 0, y = 0 } = { left: { x: -gap }, right: { x: gap }, top: { y: -gap }, bottom: { y: gap } }[side];
      if (r) merge(r.x + x, r.y + y, r.width, r.height);
    }
    const labels = new Map();
    for (const [slot, t] of textSlots) {
      const o = slot * STRIDE;
      const r = { x: d[o + X] - d[o + HALF_W], y: d[o + Y] - d[o + HALF_H], width: t.width, height: t.height };
      labels.set(t.id, r);
      // entre ele e a parede do próprio container ainda cabe a ponta que chega a ela
      const room = t.beside ? t.room : 0;
      merge(r.x - room, r.y - room, r.width + 2 * room, r.height + 2 * room);
    }
    const bounds = Number.isFinite(minX)
      ? { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
      : { x: 0, y: 0, width: 0, height: 0 };
    session.positions = positions;
    session.containers = containers;
    session.labels = labels;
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
      ke += v2 / im / 2;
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
    // `live.manual`: quem compõe sessões (layout/nested.js) dá os passos.
    if (cfg.manual || stopped || rafHandle != null) return;
    if (typeof requestAnimationFrame !== 'undefined') rafHandle = requestAnimationFrame(loop);
  }
  function cancelLoop() {
    if (rafHandle != null && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(rafHandle);
    rafHandle = null;
  }

  const regionsNow = () => regionList.map((r) => {
    const [ox, oy] = anchors.get(r.name)(world);
    return {
      name: r.name, label: r.label ?? r.name, effect: r.effect, k: r.k, reach: r.reach, order: r.order, draw: r.draw,
      zone: zoneInWorld(r.zone, ox, oy), anchor: [ox, oy], members: [...membersOf.get(r.name)].filter((n) => idToSlot.has(n.id)).map((n) => n.id),
    };
  });
  // As mesmas forças do motor, uma por causa.
  const causes = forceEntries.map((e) => ({ cause: e.name, ...createRegionForces({ entries: [e] }) }));
  for (const [cause, c] of [['contato', contact], ['cabo', pull]]) if (c) causes.push({ cause, ...c });

  const session = {
    // Regras que não valem agora (spec precedencia). Lido com o
    // motor parado: com o motor andando, quase toda regra está "a caminho".
    conflicts() { return findConflicts(world, { rigidRules, orderRules, slotToNode, collision: cfg.collision !== false, tolerance: config.rules.tolerance }); },
    // Regiões com `draw: true`, na posição atual (âncora aplicada).
    get regions() { return regionsNow().filter((r) => r.draw); },
    // O que o motor sabe e o desenho não mostra (spec depuracao): toda região, com
    // âncora e alvos; o centro da cena; e a força de cada causa em cada corpo, com o
    // motor quente.
    inspect() {
      const forces = [];
      for (const { cause, apply } of causes) {
        clearForces(world);
        apply(world, { alpha: 1 });
        for (const [slot, n] of slotToNode) {
          const o = slot * STRIDE, d = world.data;
          if (Math.hypot(d[o + FX], d[o + FY]) > THIN) forces.push({ cause, id: n.id, at: [d[o + X], d[o + Y]], force: [d[o + FX], d[o + FY]] });
        }
      }
      clearForces(world);
      return { regions: regionsNow(), center: { at: sceneCenter0, reach: cfg.centerReach }, forces, pins: [...userPinned].map((slot) => slotToNode.get(slot).id) };
    },
    positions: new Map(),
    containers: new Map(),
    // Lugar guardado para o texto de cada aresta (id da aresta → rect).
    labels: new Map(),
    bounds: { x: 0, y: 0, width: 0, height: 0 },
    on(ev, cb) { listeners[ev].add(cb); return () => listeners[ev].delete(cb); },
    update(patch) {
      if (!patch) return;
      const d = world.data;
      // Caixas que mudaram de tamanho (container automático, layout/nested.js):
      // [{ id, width, height, dx, dy }], com o quanto o centro anda. `heat` é o
      // calor para os vizinhos se rearranjarem.
      if (patch.resize) {
        for (const r of patch.resize) {
          const slot = idToSlot.get(r.id);
          if (slot === undefined) continue;
          const o = slot * STRIDE;
          d[o + HALF_W] = r.width / 2; d[o + HALF_H] = r.height / 2;
          if (d[o + INV_MASS] !== 0) { d[o + X] += r.dx || 0; d[o + Y] += r.dy || 0; }
        }
        kick(patch.heat ?? cfg.warmKick);
        endEmitted = false;
        commit();
      }
      if (patch.drag) {
        const drags = Array.isArray(patch.drag) ? patch.drag : [patch.drag];
        const active = new Set();
        for (const dd of drags) {
          const slot = idToSlot.get(dd.id);
          if (slot === undefined) continue;
          const o = slot * STRIDE;
          d[o + X] = dd.x + d[o + HALF_W]; d[o + Y] = dd.y + d[o + HALF_H];
          d[o + VX] = 0; d[o + VY] = 0;
          d[o + INV_MASS] = 0; // fixo no cursor durante o drag
          active.add(slot);
        }
        if (!active.size) return;
        if (cfg.interactionMode === 'frozen') {
          // congela todos os outros móveis no lugar
          for (const slot of originalInvMass.keys()) {
            // o texto acompanha a sua aresta também durante o arrasto
            if (active.has(slot) || isText(slot)) continue;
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
    get settled() { return settled(); },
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
    // Centro do texto de cada aresta, para a próxima sessão numa edição.
    get textSeeds() {
      const out = new Map();
      for (const [slot, t] of textSlots) out.set(t.id, [world.data[slot * STRIDE + X], world.data[slot * STRIDE + Y]]);
      return out;
    },
    // Observáveis de movimento do último tick (px/tick e ½·Σ m·v²).
    get maxSpeed() { return maxSpeed; },
    get kineticEnergy() { return kineticEnergy; },
  };

  commit(); // commit inicial para subscribers verem algo

  if (cfg.manual) return session;

  if (solver.alpha <= cfg.alphaMin) {
    queueMicrotask(() => { if (stopped) return; emit('tick'); endEmitted = true; emit('end'); });
  } else if (typeof requestAnimationFrame !== 'undefined') {
    ensureRunning();
  } else {
    queueMicrotask(() => { if (!stopped) emit('tick'); });
  }

  return session;
}
