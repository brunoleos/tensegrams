// Escala aninhada (ESPECIFICACAO P10): um container com filhos é um
// SUBDIAGRAMA com escala própria.
//
//   - Cada nível (a raiz e cada container com filhos) é resolvido pelo motor
//     (compile-world.js) num mundo só dele, onde seus filhos diretos são
//     corpos simples. Um filho que é container entra como um corpo do tamanho
//     que o nível decide (o `size` dele, ou o automático).
//   - O conteúdo de um container é desenhado dentro dele, reduzido por um
//     fator f ≤ 1 para caber no interior (contorno menos cabeçalho e folga) e
//     centrado. Escalas compõem: um nó a dois níveis de profundidade está na
//     escala f1·f2.
//   - Editar ou arrastar dentro de um container não move nada fora dele: o
//     tamanho do container no nível de cima não depende do conteúdo.
//
// Para o resto do app a sessão é a mesma de sempre (layout/adapter.js), com
// posições já na escala da raiz, mais:
//
//   scales    Map<id, escala do nível em que o nó vive> (1 na raiz)
//   seeds     Map<id, rect LOCAL> — o que o pipeline devolve em
//             `live.seedPositions` na próxima sessão (warm start por nível)
//   userPins  Map<id, {x, y} LOCAL>; sceneCenter  Map<nível, [x, y]>
//
// `drag` chega em coordenadas da raiz e é convertido para o nível do nó.
// Enquanto um nó é arrastado, o enquadramento do nível dele fica congelado
// (senão o conteúdo se reescalaria debaixo do cursor).

import { startLayoutV2 } from './compile-world.js';
import { CONTAINER_HEADER, CONTAINER_PADDING } from '../dsl/text-metrics.js';

export const HEADER = CONTAINER_HEADER; // altura do cabeçalho do container (unidades do nível dele)
export const DEFAULT_PADDING = CONTAINER_PADDING;
const ROOT = '';

// Zona (já no mundo local do nível) → coordenadas da raiz.
function zoneToRoot(z, t) {
  const X = (x) => t.ox + (x - t.cx) * t.s, Y = (y) => t.oy + (y - t.cy) * t.s, S = (v) => v * t.s;
  switch (z.type) {
    case 'point': return { ...z, x: X(z.x), y: Y(z.y) };
    case 'line': case 'segment': return { ...z, ax: X(z.ax), ay: Y(z.ay), bx: X(z.bx), by: Y(z.by) };
    case 'circle': return { ...z, x: X(z.x), y: Y(z.y), r: S(z.r) };
    case 'ring': return { ...z, x: X(z.x), y: Y(z.y), r0: S(z.r0), r1: S(z.r1) };
    case 'polygon': return { ...z, points: z.points.map(([x, y]) => [X(x), Y(y)]) };
    default: return { ...z, x: X(z.x), y: Y(z.y), w: S(z.w), h: S(z.h), ...(z.band != null ? { band: S(z.band) } : {}) };
  }
}

export function startNested(ir, opts = {}) {
  const cfg = opts.live || {};
  const byId = new Map(ir.nodes.map((n) => [n.id, n]));
  const levelOf = (n) => (n.parent && byId.has(n.parent) ? n.parent : ROOT);
  const childrenOf = new Map([[ROOT, []]]);
  for (const n of ir.nodes) {
    const k = levelOf(n);
    if (!childrenOf.has(k)) childrenOf.set(k, []);
    childrenOf.get(k).push(n);
  }
  // Níveis de cima para baixo (a raiz primeiro): o enquadramento de um nível
  // depende do retângulo do container no nível de cima.
  const levels = [];
  (function walk(key) {
    levels.push(key);
    for (const n of childrenOf.get(key) || []) if (childrenOf.has(n.id)) walk(n.id);
  })(ROOT);
  const levelSet = new Set(levels);

  // Ancestral-ou-o-próprio de `id` que é filho direto do nível `key`.
  function unitAt(id, key) {
    let n = byId.get(id);
    while (n) {
      if (levelOf(n) === key) return n.id;
      n = n.parent ? byId.get(n.parent) : null;
    }
    return null;
  }

  // ---- regiões: em que níveis cada uma existe ----
  const regions = ir.regions ? [...ir.regions.values()] : [];
  const regionLevels = new Map(); // nome → Set<nível>
  for (const r of regions) {
    const set = new Set();
    for (const n of ir.nodes) if ((n.regions || []).includes(r.name)) set.add(levelOf(n));
    if (r.targets) set.add(r.anchor.node && byId.has(r.anchor.node) ? levelOf(byId.get(r.anchor.node)) : ROOT);
    regionLevels.set(r.name, set);
  }
  const warned = new Set();
  const warn = (msg) => {
    if (warned.has(msg) || !Array.isArray(ir.warnings)) return;
    warned.add(msg);
    ir.warnings.push({ line: 0, msg });
  };

  function levelIR(key) {
    const nodes = (childrenOf.get(key) || []).map((n) => ({ ...n, parent: null, hasChildren: false }));
    const seen = new Set();
    const edges = [];
    for (const e of ir.edges) {
      const a = unitAt(e.source, key), b = unitAt(e.target, key);
      if (!a || !b || a === b) continue;
      const k = a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
      if (seen.has(k)) continue;
      seen.add(k);
      edges.push({ ...e, source: a, target: b });
    }
    const regs = new Map();
    for (const r of regions) {
      if (!regionLevels.get(r.name).has(key)) continue;
      let anchor = r.anchor;
      if (anchor.node && anchor.node === key) {
        // O próprio container, visto de dentro: o subdiagrama é ele.
        anchor = { container: true };
      } else if (anchor.node) {
        const u = unitAt(anchor.node, key);
        if (u) anchor = { node: u };
        else {
          warn(`região "${r.name}": a âncora "${anchor.node}" está em outro subdiagrama; aqui a região flutua com os membros`);
          anchor = { members: true };
        }
      } else if (anchor.region && !regionLevels.get(anchor.region)?.has(key)) {
        warn(`região "${r.name}": a região-âncora "${anchor.region}" está em outro subdiagrama; aqui a região flutua com os membros`);
        anchor = { members: true };
      }
      regs.set(r.name, anchor === r.anchor ? r : { ...r, anchor });
    }
    return { ...ir, nodes, edges, regions: regs };
  }

  // ---- uma sessão do motor por nível ----
  const seedsIn = cfg.seedPositions instanceof Map ? cfg.seedPositions : null;
  const pinsIn = cfg.userPins instanceof Map ? cfg.userPins : null;
  const centerIn = cfg.sceneCenter;
  const subs = new Map();
  const centerIn_ = (sub, id) => {
    const r = sub.positions.get(id) || sub.containers.get(id);
    return r ? [r.x + r.width / 2, r.y + r.height / 2] : null;
  };
  // Para onde cada filho do nível `key` deve ficar virado: a soma das
  // direções (unitárias) dos vizinhos que ele tem FORA do container, medidas
  // no nível mais próximo que enxerga os dois lados. Os níveis de cima já
  // foram criados (a ordem é de cima para baixo). Só orienta a semente do
  // cold start (compile-world.js); depois disso dentro e fora não se falam.
  function towardOf(key) {
    if (key === ROOT) return null;
    const out = new Map();
    for (const e of ir.edges) {
      const a = unitAt(e.source, key), b = unitAt(e.target, key);
      if (!!a === !!b) continue; // as duas dentro, ou as duas fora
      const inner = a || b, outer = a ? e.target : e.source;
      for (let box = key; box !== ROOT;) {
        const L = levelOf(byId.get(box));
        const uo = unitAt(outer, L);
        if (uo && uo !== box) {
          const p = centerIn_(subs.get(L), box), q = centerIn_(subs.get(L), uo);
          const d = p && q ? Math.hypot(q[0] - p[0], q[1] - p[1]) : 0;
          if (d > 1e-6) {
            const v = out.get(inner) || [0, 0];
            v[0] += (q[0] - p[0]) / d; v[1] += (q[1] - p[1]) / d;
            out.set(inner, v);
          }
          break;
        }
        box = L;
      }
    }
    return out.size ? out : null;
  }
  for (const key of levels) {
    const center = centerIn instanceof Map ? centerIn.get(key) : (key === ROOT && Array.isArray(centerIn) ? centerIn : undefined);
    subs.set(key, startLayoutV2(levelIR(key), {
      ...opts,
      live: { ...cfg, manual: true, seedPositions: seedsIn, userPins: pinsIn, sceneCenter: center, seedToward: towardOf(key) },
    }));
  }

  // ---- enquadramento: local do nível → raiz ----
  // raiz = o + (local − c)·s. Na raiz é a identidade.
  const T = new Map();
  const frozen = new Map(); // nível → { f, cx, cy } enquanto há arrasto nele
  const dragging = new Map(); // nível → Set<id> em arrasto
  const localRect = (key, id) => {
    const sub = subs.get(key);
    return sub.positions.get(id) || sub.containers.get(id);
  };

  function fit(key, g, node, parentScale) {
    const pad = (node.padding ?? DEFAULT_PADDING) * parentScale;
    const head = HEADER * parentScale;
    const iw = Math.max(1e-6, g.width - 2 * pad), ih = Math.max(1e-6, g.height - 2 * pad - head);
    let fr = frozen.get(key);
    if (!fr) {
      const b = subs.get(key).bounds;
      const f = Math.min(1, b.width > 0 ? iw / b.width : 1, b.height > 0 ? ih / b.height : 1);
      fr = { f, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
    }
    return { s: parentScale * fr.f, ox: g.x + g.width / 2, oy: g.y + head + pad + ih / 2, cx: fr.cx, cy: fr.cy, f: fr.f };
  }

  function commit() {
    const positions = new Map(), containers = new Map(), scales = new Map();
    T.clear();
    T.set(ROOT, { s: 1, ox: 0, oy: 0, cx: 0, cy: 0, f: 1 });
    for (const key of levels) {
      const t = T.get(key);
      if (!t) continue;
      for (const n of childrenOf.get(key) || []) {
        const r = localRect(key, n.id);
        if (!r) continue;
        const g = {
          x: t.ox + (r.x - t.cx) * t.s, y: t.oy + (r.y - t.cy) * t.s,
          width: r.width * t.s, height: r.height * t.s,
        };
        scales.set(n.id, t.s);
        if (n.hasChildren) containers.set(n.id, { ...g, padding: (n.padding ?? DEFAULT_PADDING) * t.s });
        else positions.set(n.id, g);
        if (levelSet.has(n.id)) T.set(n.id, fit(n.id, g, n, t.s));
      }
    }
    session.positions = positions;
    session.containers = containers;
    session.scales = scales;
    session.bounds = subs.get(ROOT).bounds;
  }

  // ---- laço e eventos ----
  const listeners = { tick: new Set(), end: new Set() };
  let stopped = false, endEmitted = false, raf = null;
  const emit = (ev) => { for (const cb of listeners[ev]) cb(session); };
  const allSettled = () => { for (const s of subs.values()) if (!s.settled) return false; return true; };

  function stepOnce() {
    if (stopped) return;
    for (const s of subs.values()) if (!s.settled) s.tick();
    commit();
    emit('tick');
    if (allSettled()) {
      if (!endEmitted) { endEmitted = true; emit('end'); }
      cancelLoop();
    } else endEmitted = false;
  }
  function loop() { raf = null; if (stopped) return; stepOnce(); if (!allSettled()) ensureRunning(); }
  function ensureRunning() {
    if (stopped || raf != null) return;
    if (typeof requestAnimationFrame !== 'undefined') raf = requestAnimationFrame(loop);
  }
  function cancelLoop() {
    if (raf != null && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(raf);
    raf = null;
  }

  const levelOfId = (id) => { const n = byId.get(id); return n ? levelOf(n) : null; };
  const merged = (pick) => {
    const out = new Map();
    for (const s of subs.values()) for (const [id, v] of pick(s)) out.set(id, v);
    return out;
  };

  const session = {
    positions: new Map(), containers: new Map(), scales: new Map(),
    bounds: { x: 0, y: 0, width: 0, height: 0 },
    on(ev, cb) { listeners[ev].add(cb); return () => listeners[ev].delete(cb); },
    update(patch) {
      if (!patch) return;
      if (patch.drag) {
        const drags = Array.isArray(patch.drag) ? patch.drag : [patch.drag];
        const byLevel = new Map();
        for (const d of drags) {
          const key = levelOfId(d.id);
          const t = key == null ? null : T.get(key);
          if (!t) continue;
          // Congela o enquadramento do nível no primeiro quadro do arrasto.
          if (key !== ROOT && !frozen.has(key)) frozen.set(key, { f: t.f, cx: t.cx, cy: t.cy });
          if (!dragging.has(key)) dragging.set(key, new Set());
          dragging.get(key).add(d.id);
          if (!byLevel.has(key)) byLevel.set(key, []);
          byLevel.get(key).push({ id: d.id, x: t.cx + (d.x - t.ox) / t.s, y: t.cy + (d.y - t.oy) / t.s });
        }
        for (const [key, list] of byLevel) subs.get(key).update({ drag: list });
        if (byLevel.size) { endEmitted = false; ensureRunning(); }
      }
      if (patch.release) {
        const rels = Array.isArray(patch.release) ? patch.release : [patch.release];
        const byLevel = new Map();
        for (const id of rels) {
          const key = levelOfId(id);
          if (key == null || !subs.has(key)) continue;
          if (!byLevel.has(key)) byLevel.set(key, []);
          byLevel.get(key).push(id);
        }
        for (const [key, ids] of byLevel) {
          subs.get(key).update({ release: ids, pin: patch.pin });
          const set = dragging.get(key);
          if (set) { for (const id of ids) set.delete(id); if (!set.size) { dragging.delete(key); frozen.delete(key); } }
        }
        if (byLevel.size) { endEmitted = false; ensureRunning(); }
      }
    },
    tick() { stepOnce(); },
    stop() { stopped = true; cancelLoop(); for (const s of subs.values()) s.stop(); },
    get settled() { return allSettled(); },
    get alpha() { let a = 0; for (const s of subs.values()) a = Math.max(a, s.alpha); return a; },
    get maxSpeed() { let v = 0; for (const s of subs.values()) v = Math.max(v, s.maxSpeed); return v; },
    get kineticEnergy() { let e = 0; for (const s of subs.values()) e += s.kineticEnergy; return e; },
    // Estado de sessão para a próxima (edição da DSL): tudo em coordenadas
    // LOCAIS do nível de cada nó.
    get seeds() { return merged((s) => [...s.positions, ...s.containers]); },
    get userPins() { return merged((s) => s.userPins); },
    get sceneCenter() { return new Map([...subs].map(([key, s]) => [key, s.sceneCenter])); },
    // Regras que não valem agora, de todos os níveis (layout/conflicts.js).
    conflicts() {
      const out = [];
      for (const key of levels) { const s = subs.get(key); if (s && s.conflicts) out.push(...s.conflicts()); }
      return out;
    },
    // Regiões com draw: true de todos os níveis, na escala da raiz.
    get regions() {
      const out = [];
      for (const key of levels) {
        const t = T.get(key);
        if (!t) continue;
        for (const r of subs.get(key).regions) out.push({ ...r, zone: zoneToRoot(r.zone, t), scale: t.s });
      }
      return out;
    },
    // Enquadramento de um nível (para testes e ferramentas).
    frameOf(key = ROOT) { const t = T.get(key); return t ? { ...t } : null; },
  };

  commit();
  if (allSettled()) {
    queueMicrotask(() => { if (stopped) return; emit('tick'); endEmitted = true; emit('end'); });
  } else if (typeof requestAnimationFrame !== 'undefined') ensureRunning();
  else queueMicrotask(() => { if (!stopped) emit('tick'); });

  return session;
}
