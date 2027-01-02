// Escala aninhada (spec containers): um container com filhos é um
// SUBDIAGRAMA com escala própria.
//
//   - Cada nível (a raiz e cada container com filhos) é resolvido pelo motor
//     (compile-world.js) num mundo só dele, onde seus filhos diretos são
//     corpos simples. Um filho que é container entra como um corpo.
//   - A dimensão que o container não declara sai do conteúdo, em tamanho
//     natural, com cabeçalho e folga (autor, 2026-12-24). No primeiro desenho a
//     caixa acompanha o conteúdo, e o nível de cima só esfria depois que o de
//     dentro assenta. Numa edição ou num arrasto a caixa fica como está e se
//     ajusta quando o conteúdo assenta: só então o que está fora pode andar.
//   - Só `size` declarado reduz o conteúdo, por um fator f ≤ 1, para caber no
//     interior (contorno menos cabeçalho e folga), centrado. Escalas compõem: um
//     nó a dois níveis de profundidade está na escala f1·f2.
//
// Para o resto do app a sessão é a mesma de sempre (layout/adapter.js), com
// posições já na escala da raiz, mais:
//
//   scales    Map<id, escala do nível em que o nó vive> (1 na raiz)
//   seeds     Map<id, rect LOCAL> — o que o pipeline devolve em
//             `live.seedPositions` na próxima sessão (warm start por nível)
//   labels    Map<id da aresta, caixa do texto> dos que têm um corpo; textSeeds, o centro
//             LOCAL; room(pedidos) abre espaço para textos e pontas (room.js)
//   gaps      o vão que as pontas já pediram: [{ edge, a, b, gap, side }] (volta em `live.gaps`)
//   frames    Map<container, [x, y]>: o ponto LOCAL do conteúdo no centro da
//             caixa automática (volta em `live.frames` numa edição)
//   userPins  Map<id, {x, y} LOCAL>; sceneCenter  Map<nível, [x, y]>
//
// `drag` chega em coordenadas da raiz e é convertido para o nível do nó.
// Enquanto um nó é arrastado, o enquadramento do nível dele fica congelado
// (senão o conteúdo se reescalaria debaixo do cursor).

import { startLayoutV2 } from './compile-world.js';
import { containerTitleSize } from '../dsl/text-metrics.js';
import { textOf } from './edge-texts.js';
import { withDefaults } from '../dsl/config.js';
import { NEAR, THIN } from '../rounding.js';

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

const pointToRoot = ([x, y], t) => [t.ox + (x - t.cx) * t.s, t.oy + (y - t.cy) * t.s];
const regionToRoot = (r, t) => ({ ...r, zone: zoneToRoot(r.zone, t), anchor: pointToRoot(r.anchor, t), reach: r.reach * t.s, scale: t.s });

export function startNested(ir, opts = {}) {
  const config = withDefaults(opts), cfg = config.live, { seen } = config.view;
  const HEADER = config.container.header, paddingOf = (n) => n.padding ?? config.container.padding;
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

  const seedsIn = cfg.seedPositions instanceof Map ? cfg.seedPositions : null;
  // Containers em que ao menos uma dimensão sai do conteúdo.
  const grows = (key) => { const n = byId.get(key); return !!n && levelSet.has(key) && !!n.fromContent && (n.fromContent.width || n.fromContent.height); };

  // Ancestral-ou-o-próprio de `id` que é filho direto do nível `key`.
  function unitAt(id, key) {
    let n = byId.get(id);
    while (n) {
      if (levelOf(n) === key) return n.id;
      n = n.parent ? byId.get(n.parent) : null;
    }
    return null;
  }

  // ---- regiões: cada uma vive no subdiagrama do seu container ----
  // (a IR já conferiu membros e âncoras: são desse container)
  const regions = ir.regions ? [...ir.regions.values()] : [];
  const levelOfRegion = (r) => (r.parent && byId.has(r.parent) ? r.parent : ROOT);

  // O texto vive onde a aresta vive: no nível em que as duas pontas são corpos
  // diferentes. Entre um container e o que está nele, é o de dentro: o texto fica
  // ao lado do nó (`beside`), no caminho até a parede.
  const textLevel = new Map();      // id da aresta → nível em que o texto dela vive
  const textsAt = new Map(levels.map((key) => {
    const texts = [];
    for (const e of ir.edges) {
      if (!e.label) continue;
      const loop = e.source === e.target;
      const a = unitAt(e.source, key), b = unitAt(e.target, key), wall = e.source === key ? b : e.target === key ? a : null;
      if (wall && !loop) {
        // `room`: o que a ponta da parede ocupa além da folga de dentro
        const t = textOf(e, wall, wall, byId, config), [own, far] = e.source === key ? [...t.ends].reverse() : t.ends;
        texts.push({ ...t, ends: [own, far], beside: true, room: Math.max(0, far - paddingOf(byId.get(key))) });
        continue;
      }
      if (!a || !b || (loop ? a !== e.source : a === b)) continue;
      texts.push(textOf(e, a, b, byId, config));
    }
    for (const t of texts) textLevel.set(t.id, key);
    return [key, texts];
  }));

  function levelIR(key, sizes = seedsIn) {
    // A caixa automática começa do tamanho que tinha; do zero, o conteúdo dá o
    // tamanho antes do primeiro quadro (settleBoxes).
    const nodes = (childrenOf.get(key) || []).map((n) => {
      const was = grows(n.id) && sizes?.get(n.id);
      return { ...n, parent: null, hasChildren: false, width: Math.max(n.width, grownOf(n, 'width')), height: Math.max(n.height, grownOf(n, 'height')), ...(was ? { width: was.width, height: was.height } : {}) };
    });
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
      if (levelOfRegion(r) !== key) continue;
      let anchor = r.anchor;
      // O próprio container, visto de dentro: o subdiagrama é ele.
      if (anchor.node && anchor.node === key) anchor = { container: true };
      regs.set(r.name, anchor === r.anchor ? r : { ...r, anchor });
    }
    return { ...ir, nodes, edges, texts: textsAt.get(key).map((t) => ({ ...t })), regions: regs };
  }

  // ---- o lugar das pontas (room.js) ----
  // Por par, o maior vão pedido. Quem editou a descrição continua com o espaço aberto,
  // enquanto a aresta que o pediu existir.
  const gaps = new Map(), freed = new Set(), edgeIds = new Set(ir.edges.map((e) => e.id));
  // `a` e `b` são nós, ou o texto de uma aresta, pelo id dela.
  const levelOfBody = (id) => (byId.has(id) ? levelOf(byId.get(id)) : textLevel.get(id)), levelOfGap = ({ a, b, side }) => (side ? b : levelOfBody(a));
  // O tamanho de um nó, que cresce para as suas pontas caberem. Um tamanho declarado não muda.
  const grownOf = (n, size) => gaps.get([n.id, size].join('\u0000'))?.gap || 0;
  function keepGap(ask) {
    const { a, b, side, size, axis, gap } = ask, key = (axis ? [a, b, axis] : size ? [a, size] : side ? [a, b, side] : [a, b].sort()).join('\u0000');
    if (levelOfBody(a) === undefined || (size ? !byId.get(a).auto?.[size] : levelOfBody(b) === undefined) || !edgeIds.has(ask.edge) || !levelSet.has(levelOfGap(ask))) return false;
    // um vão que não é positivo desligaria a separação de quem está perto
    if (gap <= (gaps.get(key)?.gap ?? 0) + config.rules.tolerance) return false;
    gaps.set(key, ask);
    return true;
  }
  // O corredor por onde não passa mais ninguém, ou passa menos gente, devolve o que sobra. Uma vez
  // só cada um: as linhas mudam de caminho com os nós, e ele abriria e fecharia sem fim.
  function release(used, asked) {
    const now = new Map(used.map((u) => [[u.a, u.b, u.axis].join('\u0000'), u.gap]));
    for (const [key, g] of gaps) {
      const need = g.axis && !asked.has(g) ? now.get(key) ?? 0 : g.gap;
      if (need > g.gap - config.rules.tolerance || freed.has(key)) continue;
      freed.add(key);
      if (need > 0) gaps.set(key, { ...g, gap: need }); else gaps.delete(key);
    }
  }
  for (const g of cfg.gaps || []) keepGap(g);
  // Os de um nível, como o motor os lê: o da parede sem o que já há entre ela e o conteúdo.
  const gapsAt = (key) => [...gaps.values()].filter((g) => !g.size && levelOfGap(g) === key).map(({ a, b, side, axis, within, gap }) =>
    (side ? { a, side, gap: Math.max(0, gap - paddingOf(byId.get(key)) - (side === 'top' ? HEADER : 0)) } : { a, b, gap, axis, within }));

  // ---- uma sessão do motor por nível ----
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
          if (d > NEAR) {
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
      live: { ...cfg, manual: true, seedPositions: seedsIn, userPins: pinsIn, sceneCenter: center, seedToward: towardOf(key), gaps: gapsAt(key) },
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

  // ---- caixa automática: do conteúdo para fora ----
  const boxes = new Map();          // container → { cx, cy }: o ponto do conteúdo no centro da caixa
  const fresh = new Set();          // containers no primeiro desenho: a caixa acompanha o conteúdo
  // Níveis que partem do zero: só esfriam depois que os containers deles assentam.
  const cold = new Set(levels.filter((key) => !(childrenOf.get(key) || []).some((n) => seedsIn?.has(n.id))));
  const framesIn = cfg.frames instanceof Map ? cfg.frames : null;
  for (const key of levels) {
    if (!grows(key)) continue;
    const known = seedsIn?.has(key) && !cold.has(key);
    const b = subs.get(key).bounds, at = known && framesIn?.get(key);
    boxes.set(key, at ? { cx: at[0], cy: at[1] } : { cx: b.x + b.width / 2, cy: b.y + b.height / 2 });
    if (!known) fresh.add(key);
  }
  // Quanto o conteúdo é reduzido: só pelas dimensões declaradas.
  function shrinkOf(key, width, height) {
    const n = byId.get(key), b = subs.get(key).bounds, pad = paddingOf(n), free = n.fromContent || {};
    const iw = Math.max(NEAR, width - 2 * pad), ih = Math.max(NEAR, height - 2 * pad - HEADER);
    return Math.min(1, !free.width && b.width > 0 ? iw / b.width : 1, !free.height && b.height > 0 ? ih / b.height : 1);
  }
  // De dentro para fora: cada caixa pega o tamanho do conteúdo, no primeiro
  // desenho a cada passo, e depois só quando ele assenta.
  function settleBoxes() {
    for (let i = levels.length - 1; i > 0; i--) {
      const key = levels[i];
      if (!grows(key) || dragging.has(key)) continue;
      const sub = subs.get(key), first = fresh.has(key);
      if (!first && !sub.settled) continue;
      const n = byId.get(key), up = levelOf(n), r = localRect(up, key), at = boxes.get(key), b = sub.bounds;
      const pad = paddingOf(n), f = shrinkOf(key, r.width, r.height);
      const width = n.fromContent.width ? Math.max(b.width * f + 2 * pad, containerTitleSize(n.label, config).width, grownOf(n, 'width')) : r.width;
      const height = n.fromContent.height ? Math.max(b.height * f + 2 * pad + HEADER, grownOf(n, 'height')) : r.height;
      const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
      if (first && sub.settled) fresh.delete(key);
      const moved = Math.max(Math.abs(width - r.width), Math.abs(height - r.height), Math.abs(cx - at.cx), Math.abs(cy - at.cy));
      if (moved > (first ? THIN : seen)) {
        // o centro da caixa anda com o do conteúdo: quem está dentro não pula
        subs.get(up).update({ resize: [{ id: key, width, height, dx: first ? 0 : (cx - at.cx) * f, dy: first ? 0 : (cy - at.cy) * f }], heat: first && cold.has(up) ? 1 : cfg.reflowKick });
        at.cx = cx; at.cy = cy;
      } else if (first && cold.has(up)) subs.get(up).update({ resize: [], heat: 1 });
    }
  }

  function fit(key, g, node, parentScale) {
    const pad = paddingOf(node) * parentScale;
    const head = HEADER * parentScale;
    const ih = Math.max(NEAR, g.height - 2 * pad - head);
    let fr = frozen.get(key);
    if (!fr) {
      const b = subs.get(key).bounds, at = boxes.get(key);
      fr = { f: shrinkOf(key, g.width / parentScale, g.height / parentScale), cx: at ? at.cx : b.x + b.width / 2, cy: at ? at.cy : b.y + b.height / 2 };
    }
    return { s: parentScale * fr.f, ox: g.x + g.width / 2, oy: g.y + head + pad + ih / 2, cx: fr.cx, cy: fr.cy, f: fr.f };
  }

  function commit() {
    const positions = new Map(), containers = new Map(), scales = new Map(), labels = new Map();
    T.clear();
    T.set(ROOT, { s: 1, ox: 0, oy: 0, cx: 0, cy: 0, f: 1 });
    for (const key of levels) {
      const t = T.get(key);
      if (!t) continue;
      for (const [id, r] of subs.get(key).labels) {
        labels.set(id, { x: t.ox + (r.x - t.cx) * t.s, y: t.oy + (r.y - t.cy) * t.s, width: r.width * t.s, height: r.height * t.s });
      }
      for (const n of childrenOf.get(key) || []) {
        const r = localRect(key, n.id);
        if (!r) continue;
        const g = {
          x: t.ox + (r.x - t.cx) * t.s, y: t.oy + (r.y - t.cy) * t.s,
          width: r.width * t.s, height: r.height * t.s,
        };
        scales.set(n.id, t.s);
        if (n.hasChildren) containers.set(n.id, { ...g, padding: paddingOf(n) * t.s });
        else positions.set(n.id, g);
        if (levelSet.has(n.id)) T.set(n.id, fit(n.id, g, n, t.s));
      }
    }
    session.positions = positions;
    session.containers = containers;
    session.scales = scales;
    session.labels = labels;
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
    settleBoxes();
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
    positions: new Map(), containers: new Map(), scales: new Map(), labels: new Map(),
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
    // Abre espaço para estes pedidos (room.js): o nível de cada um segue de onde está, com um
    // corpo ou um vão a mais. → algum foi aberto? (Com um nó na mão da pessoa, não.)
    room(asks) {
      const byLevel = new Map(), at = (key) => byLevel.get(key) || byLevel.set(key, []).get(key);
      if (dragging.size) return false;
      const before = new Set(gaps.values());
      for (const ask of asks) if (ask.gap && !ask.size && !ask.used && keepGap(ask)) at(levelOfGap(ask));
      if (byLevel.size) release(asks.filter((ask) => ask.used), new Set([...gaps.values()].filter((g) => !before.has(g))));
      // um nó só cresce, e um texto só ganha lugar, quando os outros já têm o seu: as pontas
      // mudam de lado e as linhas mudam de caminho
      if (!byLevel.size) for (const ask of asks) if (ask.size && keepGap(ask)) at(levelOfGap(ask));
      if (!byLevel.size) for (const ask of asks) if (!ask.gap) {
        const key = textLevel.get(ask.text);
        if (key !== undefined && !subs.get(key).textSeeds.has(ask.text)) at(key).push(ask.text);
      }
      for (const [key, list] of byLevel) {
        const sub = subs.get(key), seeds = new Map([...sub.containers, ...sub.positions]);
        sub.stop();
        // o conteúdo volta a andar, e a caixa o acompanha até ele parar
        if (grows(key)) fresh.add(key);
        subs.set(key, startLayoutV2(levelIR(key, seeds), {
          ...opts,
          live: { ...cfg, manual: true, seedPositions: seeds, seedAlpha: cfg.alphaMin + cfg.roomKick, userPins: sub.userPins, sceneCenter: sub.sceneCenter, gaps: gapsAt(key), textSeeds: new Map([...sub.textSeeds, ...list.map((id) => [id, null])]) },
        }));
      }
      if (byLevel.size) { commit(); endEmitted = false; ensureRunning(); }
      return byLevel.size > 0;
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
    get frames() { return new Map([...boxes].map(([key, b]) => [key, [b.cx, b.cy]])); },
    get textSeeds() { return merged((s) => s.textSeeds); },
    get gaps() { return [...gaps.values()]; },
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
        for (const r of subs.get(key).regions) out.push(regionToRoot(r, t));
      }
      return out;
    },
    // O que o motor de cada nível sabe (spec depuracao), nas coordenadas da raiz.
    inspect() {
      const out = { regions: [], centers: [], forces: [], pins: new Set() };
      for (const key of levels) {
        const t = T.get(key);
        if (!t) continue;
        const { regions, center, forces, pins } = subs.get(key).inspect();
        out.regions.push(...regions.map((r) => regionToRoot(r, t)));
        out.centers.push({ at: pointToRoot(center.at, t), reach: center.reach * t.s, scale: t.s, level: key });
        out.forces.push(...forces.map((f) => ({ ...f, at: pointToRoot(f.at, t), scale: t.s })));
        for (const id of pins) out.pins.add(id);
      }
      return out;
    },
    // Enquadramento de um nível (para testes e ferramentas).
    frameOf(key = ROOT) { const t = T.get(key); return t ? { ...t } : null; },
  };

  settleBoxes();
  commit();
  if (allSettled()) {
    queueMicrotask(() => { if (stopped) return; emit('tick'); endEmitted = true; emit('end'); });
  } else if (typeof requestAnimationFrame !== 'undefined') ensureRunning();
  else queueMicrotask(() => { if (!stopped) emit('tick'); });

  return session;
}
