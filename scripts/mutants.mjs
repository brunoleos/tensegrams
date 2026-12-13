// Mutantes de scripts/mutate.mjs. Cada um: { id, file, find, replace, note }
// e, opcionalmente, `equivalent` (o argumento de que não muda comportamento
// observável), `tests` (arquivos de teste no lugar da suíte unit inteira) e
// `e2e` (specs do Playwright, rodados só com --e2e e só se o mutante
// sobreviveu aos unit).
//
// Config do Playwright para E2E (fora do repo; WT = caminho do worktree):
//   import base from 'WT/playwright.config.js';
//   const launchOptions = { executablePath: '/opt/pw-browsers/chromium' };
//   export default { ...base, testDir: 'WT/e2e', outputDir: '/tmp/pw-mutation',
//     use: { ...base.use, launchOptions, baseURL: 'http://127.0.0.1:5199' },
//     projects: base.projects.map((p) => ({ ...p, use: { ...p.use, launchOptions } })),
//     webServer: { ...base.webServer, cwd: 'WT', url: 'http://127.0.0.1:5199',
//       command: 'python3 -m http.server 5199 --bind 127.0.0.1' } };
//   PW_CONFIG=/caminho/pw.mutation.config.mjs node scripts/mutate.mjs --filter '^(PL|GE)' --e2e

const M = (id, file, find, replace, note, extra = {}) => ({ id, file, find, replace, note, ...extra });

const CW = 'src/layout/compile-world.js';
const NS = 'src/layout/nested.js';
const SS = 'src/layout/stress-seed.js';
const LC = 'src/layout/collision.js';
const PC = 'src/physics/collision.js';
const IN = 'src/physics/integrator.js';
const SO = 'src/physics/solver.js';
const OR = 'src/routing/obstacle-route.js';
const RO = 'src/routing/routers/orthogonal.js';
const RC = 'src/routing/routers/curved.js';
const RS = 'src/routing/routers/straight.js';
const ED = 'src/renderer/edges.js';
const IR = 'src/dsl/ir.js';
const PA = 'src/dsl/parser.js';
const ST = 'src/store.js';
const PL = 'src/app/pipeline.js';
const GE = 'src/app/gestures.js';

export const MUTANTS = [
  // ---------------- laço (routing/loops.js) ----------------
  M('LP-01', 'src/routing/loops.js', '  const start = { x: kx - sx * foot, y: ky };', '  const start = { x: kx + sx * foot, y: ky };', 'pé do laço fora do contorno do nó'),
  M('LP-02', 'src/routing/loops.js', '    { x: start.x, y: ky + sy * reach },', '    { x: start.x, y: ky - sy * reach },', 'laço passa por dentro do nó'),
  M('LP-03', 'src/routing/loops.js', '      const c = corners[k % corners.length];', '      const c = corners[0];', 'todos os laços no mesmo canto'),
  M('LP-04', 'src/routing/loops.js', '    .sort((a, b) => a.b - b.b || a.n - b.n || a.i - b.i)', '    .sort((a, b) => a.n - b.n || a.i - b.i)', 'canto escolhido ignora nós encostados'),
  M('LP-05', 'src/routing/loops.js', '    .sort((a, b) => a.b - b.b || a.n - b.n || a.i - b.i)', '    .sort((a, b) => a.b - b.b || a.i - b.i)', 'canto escolhido ignora vizinhos por aresta'),
  M('LP-06', 'src/routing/loops.js', '  const grow = 1 + RING * ring;', '  const grow = 1;', 'laços além do quarto não crescem (se sobrepõem)'),
  M('LP-07', 'src/routing/loops.js', "    ...(orthogonal ? {} : { kind: 'spline' }),", "    kind: 'spline',", 'laço curvo no roteador ortogonal'),
  M('PL-20', 'src/app/pipeline.js', '        for (const [id, re] of loops) routed.set(id, re);', '        for (const [id, re] of loops) void re;', 'pipeline não desenha os laços', { e2e: ['e2e/27-loop.spec.js'] }),
  // ---------------- compile-world ----------------
  M('CW-03', CW, 'Math.max(cfg.seedAlpha || 0, cfg.warmKick) : 1', '1 : 1', 'warm restart re-explode (alpha0 = 1)'),
  M('CW-04', CW, "if (cfg.interactionMode === 'frozen') {\n          // congela", "if (cfg.interactionMode !== 'frozen') {\n          // congela", 'frozen/flow invertidos no drag'),
  M('CW-05', CW, '          if (patch.pin) {\n            userPinned.add(slot);', '          if (!patch.pin) {\n            userPinned.add(slot);', 'release: pin invertido'),
  M('CW-06', CW, '          userPinned.delete(slot);\n', '', 'arrastar sem gesto não solta o pin do usuário'),
  M('CW-07', CW, 'maxSpeed < cfg.restSpeed) stillTicks++;', 'maxSpeed < cfg.restSpeed) stillTicks += 0;', 'critério cinético de repouso nunca dispara'),
  M('CW-08', CW, 'const settled = () => solver.alpha <= cfg.alphaMin', 'const settled = () => solver.alpha < cfg.alphaMin', 'teto por alpha nunca dispara (solver prende em alphaMin)'),
  M('CW-09', CW, 'if (cfg.collision !== false) {', 'if (cfg.collision === false) {', 'colisão desligada por padrão'),
  M('CW-12', CW, '    if (d[a * STRIDE + INV_MASS] === 0 || d[b * STRIDE + INV_MASS] === 0) return EVEN;\n', '', 'split por peso mesmo com lado imóvel'),
  M('CW-13', CW, 'v = [sp.a, sp.b];', 'v = [sp.b, sp.a];', 'split por peso invertido'),
  M('CW-14', CW, 'if (d[a * STRIDE + INV_MASS] === 0 || d[b * STRIDE + INV_MASS] === 0) return EVEN;', 'if (d[a * STRIDE + INV_MASS] === 0 && d[b * STRIDE + INV_MASS] === 0) return EVEN;', 'split com um lado imóvel: || → &&'),
  M('CW-15', CW, 'const sizeOf = (n) => [n.hasChildren ? Math.max(120, n.width) : n.width,', 'const sizeOf = (n) => [n.width,', 'container vazio sem largura mínima 120'),
  M('CW-16', CW, '< (w + mw) / 2 + 2 * pad && Math.abs', '< (w + mw) / 2 + 2 * pad || Math.abs', 'freeSpot: && → ||'),
  M('CW-17', CW, 'if (fits(x, y)) return [x, y];', 'if (!fits(x, y)) return [x, y];', 'freeSpot devolve lugar ocupado'),
  M('CW-18', CW, 'const warmRestart = !!seeds && bodyNodes.some((n) => seeds.has(n.id));', 'const warmRestart = false;', 'nunca warm restart'),
  M('CW-19', CW, 'if (warmRestart && around.length) {', 'if (around.length) {', 'cold start usa freeSpot perto de vizinho pinado'),
  M('CW-20', CW, 'center.set(n.id, warmRestart ? freeSpot(n, sx, sy) : [sx, sy]);', 'center.set(n.id, [sx, sy]);', 'nó novo sem vizinho nasce em cima de outro'),
  M('CW-21', CW, "if (kind === 'circle') return circle;", "if (kind !== 'circle') return circle;", 'stress nunca usado no cold start'),
  M('CW-23', CW, 'd[o + INV_MASS] = 0; // fixo no cursor', 'd[o + INV_MASS] = 1; // fixo no cursor', 'nó arrastado não fica fixo no cursor'),
  M('CW-24', CW, 'd[o + X] = dd.x + w / 2; d[o + Y] = dd.y + h / 2;', 'd[o + X] = dd.x; d[o + Y] = dd.y;', 'drag: posição top-left tratada como centro'),
  M('CW-26', CW, '        kick(cfg.alphaKick);\n        ensureRunning();\n      }\n      if (patch.release) {', '        ensureRunning();\n      }\n      if (patch.release) {', 'drag não reaquece'),
  M('CW-27', CW, 'if (r) out.set(id, { x: r.x, y: r.y });', 'if (r) out.set(id, { x: r.x + 1, y: r.y });', 'userPins fora da posição'),
  M('CW-28', CW, 'if (userPinsIn && userPinsIn.has(n.id)) userPinned.add(slot);', ';', 'pin do usuário não sobrevive à edição'),
  M('CW-29', CW, "velocityCap: cfg.velocityCap ?? (cfg.connectivitySpring ? 8 : 32),", "velocityCap: cfg.velocityCap ?? (cfg.connectivitySpring ? 8 : 3200),", 'cap de velocidade 32 → 3200'),
  M('CW-30', CW, 'if (x + w > maxX) maxX = x + w;', 'if (x + w > maxX) maxX = x;', 'bounds ignora largura'),
  M('CW-31', CW, 'if (n.hasChildren) containers.set(n.id, { ...r, padding: n.padding || 24 });\n      else positions.set', 'if (!n.hasChildren) containers.set(n.id, { ...r, padding: n.padding || 24 });\n      else positions.set', 'leaves viram containers no commit'),
  M('CW-32', CW, '  if (opts.collision?.nodePad != null) cfg.collisionPadding = opts.collision.nodePad;\n', '', 'collision.nodePad ignorado'),
  M('CW-34', CW, '      if (im === 0) continue; // pinado ou congelado no drag\n', '', 'energia cinética conta corpos pinados'),
  M('CW-35', CW, 'const r = 180 + 35 * (i % 4);', 'const r = 180;', 'círculo da semente sem alternância de raio',
    { equivalent: 'o círculo só é o ponto de partida do SMACOF (stress), que converge para o mesmo layout até a escala/rotação; a diferença é absorvida pela física (seed: circle só na bancada)' }),

  // ---------------- nested (escala aninhada) ----------------
  M('NS-01', NS, 'const f = Math.min(1, b.width > 0', 'const f = Math.min(Infinity, b.width > 0', 'conteúdo ampliado para encher o container'),
  M('NS-02', NS, 'ih = Math.max(1e-6, g.height - 2 * pad - head);', 'ih = Math.max(1e-6, g.height - 2 * pad);', 'interior ignora o cabeçalho'),
  M('NS-03', NS, 'return { s: parentScale * fr.f,', 'return { s: fr.f,', 'escalas não compõem'),
  M('NS-04', NS, 'oy: g.y + head + pad + ih / 2,', 'oy: g.y + g.height / 2,', 'conteúdo centrado no contorno, não no interior'),
  M('NS-05', NS, 'const pad = (node.padding ?? DEFAULT_PADDING) * parentScale;', 'const pad = DEFAULT_PADDING * parentScale;', 'padding do container ignorado'),
  M('NS-06', NS, "          if (key !== ROOT && !frozen.has(key)) frozen.set(key, { f: t.f, cx: t.cx, cy: t.cy });\n", '', 'enquadramento não congela no arrasto'),
  M('NS-07', NS, 'byLevel.get(key).push({ id: d.id, x: t.cx + (d.x - t.ox) / t.s, y: t.cy + (d.y - t.oy) / t.s });', 'byLevel.get(key).push({ id: d.id, x: d.x, y: d.y });', 'arrasto sem conversão para o nível'),
  M('NS-08', NS, 'if (!set.size) { dragging.delete(key); frozen.delete(key); }', 'if (!set.size) { dragging.delete(key); }', 'enquadramento fica congelado depois de soltar'),
  M('NS-09', NS, 'if (!a || !b || a === b) continue;', 'if (!a || !b) continue;', 'aresta interna vira laço no nível de cima',
    { equivalent: 'um laço não entra na semente por stress (i === j é ignorado) e na mola opt-in dá força igual e oposta no mesmo corpo; o filtro só poupa trabalho' }),
  M('NS-10', NS, 'const nodes = (childrenOf.get(key) || []).map((n) => ({ ...n, parent: null, hasChildren: false }));', 'const nodes = ir.nodes.map((n) => ({ ...n, parent: null, hasChildren: false }));', 'nível recebe todos os nós'),
  M('NS-11', NS, 'width: r.width * t.s, height: r.height * t.s,', 'width: r.width, height: r.height,', 'tamanho desenhado sem a escala do nível'),
  M('NS-12', NS, "subs.get(key).update({ release: ids, pin: patch.pin });", "subs.get(key).update({ release: ids });", 'fixar ao soltar não chega ao nível'),
  M('NS-13', NS, "for (const n of ir.nodes) if ((n.regions || []).includes(r.name)) set.add(levelOf(n));", "for (const n of ir.nodes) if ((n.regions || []).includes(r.name)) set.add(ROOT);", 'região de membros internos instanciada na raiz'),
  M('NS-14', NS, "out.push({ ...r, zone: zoneToRoot(r.zone, t), scale: t.s });", "out.push({ ...r, scale: t.s });", 'região desenhada em coordenadas locais'),
  M('NS-16', NS, 'seedToward: towardOf(key) },', 'seedToward: null },', 'conteúdo não é virado para os vizinhos de fora'),
  M('NS-17', NS, 'v[0] += (q[0] - p[0]) / d; v[1] += (q[1] - p[1]) / d;', 'v[0] -= (q[0] - p[0]) / d; v[1] -= (q[1] - p[1]) / d;', 'conteúdo virado de costas para os vizinhos'),
  M('NS-15', NS, "get seeds() { return merged((s) => [...s.positions, ...s.containers]); },", "get seeds() { return session.positions; },", 'sementes em coordenadas da raiz'),

  // ---------------- stress-seed ----------------
  M('SS-20', SS, 'const mirror = flipped.v > plain.v * (1 + 1e-9);', 'const mirror = false;', 'orientSeeds nunca espelha'),
  M('SS-21', SS, 'const th = Math.atan2(B, A), c = Math.cos(th)', 'const th = Math.atan2(-B, A), c = Math.cos(th)', 'orientSeeds gira para o lado errado'),
  M('SS-22', SS, 'cx /= seeds.size; cy /= seeds.size;', 'cx = 0; cy = 0;', 'orientSeeds gira em torno da origem, não do centroide'),
  M('SS-01', SS, 'const w = 1 / (dij * dij);', 'const w = 1;', 'pesos do stress uniformes'),
  M('SS-02', SS, 'if (d[i] === Infinity) d[i] = maxd + 1;', 'if (d[i] === Infinity) d[i] = 1;', 'desconexos ficam a distância 1'),
  M('SS-03', SS, 'sx += w * (X[j][0] + (dij * dx) / dist);', 'sx += w * (X[j][0] - (dij * dx) / dist);', 'SMACOF com sinal trocado (x)'),
  M('SS-04', SS, 'N <= 400 ? 60', 'N <= 400 ? 0', 'sem iterações (devolve o círculo)'),
  M('SS-05', SS, 'if (i === undefined || j === undefined || i === j) continue;', 'if (i === undefined || j === undefined) continue;', 'aceita laço próprio',
    { equivalent: 'um laço i→i só põe i em adj[i]; o BFS já tem d[i] = 0 e não o revisita, então as distâncias não mudam' }),
  M('SS-06', SS, 'const order = [...ids].sort();', 'const order = [...ids];', 'depende da ordem do YAML'),
  M('SS-07', SS, 'if (p) return [p[0], p[1]];', 'if (false) return [p[0], p[1]];', 'ignora a semente inicial'),

  // ---------------- layout/collision ----------------
  M('LC-20', LC, 'export function weightSplit(wa, wb) {\n  const diff = wa - wb;', 'export function weightSplit(wa, wb) {\n  const diff = wb - wa;', 'weightSplit invertido'),
  M('LC-04', LC, '    if (shareOverlap(na.overlap, nb.overlap)) return null;\n', '', 'nó×nó ignora camada de sobreposição (roteamento)'),
  M('LC-06', LC, '    if (avoidAllNodes) edgesWithObstacles.add(e.id);', '    if (false) edgesWithObstacles.add(e.id);', 'avoidAllNodes não marca a aresta para roteamento'),
  M('LC-07', LC, '    if (edgeAllowed.get(e.id)?.has(nodeId)) return null;\n', '', 'aresta desvia das próprias pontas'),
  M('LC-08', LC, '    if (shareOverlap(e.overlap, n.overlap)) return null;\n', '', 'overlap da aresta ignorado'),
  M('LC-11', LC, '  const weightOf = (id) => nodeById.get(id)?.weight ?? defaultWeight;', '  const weightOf = (id) => nodeById.get(id)?.weight ?? DEFAULT_WEIGHT;', 'resolver ignora o peso padrão da config'),
  M('LC-09', LC, '    if (ancestors.get(idA)?.has(idB)) return null;\n', '', 'nodeNodePair: nó×ancestral'),

  // ---------------- physics/collision (contato P e split) ----------------
  M('PC-01', PC, 'const sx = data[oa + HALF_W] + data[ob + HALF_W] + 2 * pad;', 'const sx = data[oa + HALF_W] + data[ob + HALF_W] + pad;', 'padding de um lado só (x)'),
  M('PC-02', PC, 'if (ox <= 0 || oy <= 0) return; // separados', 'if (ox <= 0 && oy <= 0) return; // separados', 'separado: || → &&'),
  M('PC-03', PC, 'const axisX = ox < oy;', 'const axisX = ox > oy;', 'separa pelo eixo de maior penetração'),
  M('PC-04', PC, 'const f = Kp * (axisX ? ox : oy);', 'const f = Kp;', 'força independe da penetração'),
  M('PC-05', PC, 'fa = 2 * f * sp[0]; fb = 2 * f * sp[1];', 'fa = 2 * f * sp[1]; fb = 2 * f * sp[0];', 'split trocado'),
  M('PC-06', PC, 'const dir = dx >= 0 ? 1 : -1;          // direção a→b', 'const dir = dx >= 0 ? -1 : 1;          // direção a→b', 'empurra para dentro (x)'),
  M('PC-07', PC, 'data[oa + FX] -= fa * dir;', 'data[oa + FX] += fa * dir;', 'a vai junto com b (x)'),
  M('PC-08', PC, '      if (layersIntersect(layers[a], layers[b])) return; // mesma camada: pode sobrepor\n', '', 'sem gate de camada de sobreposição'),
  M('PC-09', PC, '      if (pairFilter && !pairFilter(world, a, b)) return;\n', '', 'pairFilter ignorado'),
  M('PC-10', PC, "if (!a || !b || a.size === 0 || b.size === 0) return false;", "if (!a || !b || a.size === 0 || b.size === 0) return true;", 'sem layer colide com tudo'),
  M('PC-11', PC, 'if (split) { const sp = split(a, b);', 'if (false) { const sp = split(a, b);', 'split por par ignorado'),
  M('PC-12', PC, 'data[ob + FY] += fb * dir;', 'data[ob + FY] -= fb * dir;', 'b empurrado para dentro (y)'),

  // ---------------- integrator ----------------
  M('IN-01', IN, 'vx = (vx + ax * dt) * q;', 'vx = (vx - ax * dt) * q;', 'aceleração com sinal trocado (x)'),
  M('IN-02', IN, '    if (vx > cap) vx = cap; else if (vx < -cap) vx = -cap;\n', '', 'sem cap de velocidade (x)'),
  M('IN-03', IN, 'if (im === 0 || dof[slot] === DOF.FIXED0) continue;', 'if (im === 0) continue;', 'DOF.FIXED0 não fixa'),
  M('IN-04', IN, 'data[o + X] += vx * dt * k;', 'data[o + X] += vx * dt;', 'sem correção k do sub-passo (x)'),
  M('IN-05', IN, 'return [q, (damping * (1 - q)) / (dt * q * (1 - damping))];', 'return [q, 1];', 'k = 1 sempre'),
  M('IN-06', IN, 'const ax = data[o + FX] * im;', 'const ax = data[o + FX];', 'massa ignorada (x)'),
  M('IN-07', IN, "const before = opts.dampingOrder === 'before';", "const before = opts.dampingOrder !== 'before';", 'ordem do damping invertida'),
  M('IN-08', IN, 'return [dt === 1 ? damping : Math.pow(damping, dt), 1];', 'return [damping, 1];', 'damping fora de (0,1) não vira potência', { equivalent: 'só muda para damping fora de [0, 1] (0 e 1 dão o mesmo valor); o schema da config limita damping a [0, 1]' }),
  M('IN-09', IN, '    if (!alive[slot]) continue;\n', '', 'integra slots mortos', { equivalent: 'o motor de layout nunca remove corpos; um slot morto não é lido por ninguém e addBody sobrescreve todo o estado ao reusá-lo' }),

  // ---------------- solver ----------------
  M('SO-01', SO, 'const dt = baseDt / substeps;', 'const dt = baseDt;', 'sub-passo com dt cheio'),
  M('SO-02', SO, 'alpha = Math.max(alphaMin, alpha * (1 - alphaDecay));', 'alpha = alpha * (1 - alphaDecay);', 'alpha sem piso'),
  M('SO-03', SO, 'kick(a) { alpha = Math.max(alpha, a); },', 'kick(a) { alpha = a; },', 'kick pode esfriar'),
  M('SO-04', SO, '      clearForces(world);\n', '', 'forças acumulam entre sub-passos'),
  M('SO-05', SO, '      for (let i = 0; i < constraints.length; i++) constraints[i].apply(world, ctx);\n', '', 'constraints ignoradas'),
  M('SO-06', SO, 'for (let s = 0; s < substeps; s++) {', 'for (let s = 0; s <= substeps; s++) {', 'um sub-passo a mais'),
  M('SO-07', SO, 'const ctx = { dt, alpha };', 'const ctx = { dt, alpha: 1 };', 'contributors não veem alpha'),

  // ---------------- obstacle-route (hananRoute / applyObstacleRouting) ----------------
  M('OR-01', OR, "    if (!resolver.edgesWithObstacles.has(edge.id)) { out.set(edge.id, re); continue; }\n", '', 'roteia arestas sem obstáculo declarado', { equivalent: 'para aresta fora de edgesWithObstacles o resolver não devolve obstáculo de nó nem de aresta, então path fica null e a rota original é mantida; a guarda é só um atalho' }),
  M('OR-02', OR, 'if (obstacles.some(o => segmentHitsRect(re.sourceAnchor, re.targetAnchor, o))) {', 'if (obstacles.length) {', 'desvia mesmo sem obstáculo no caminho'),
  M('OR-03', OR, 'if (obstacles.length <= LAZY_MIN) return hananRouteOver(S, T, obstacles);', 'if (true) return hananRouteOver(S, T, obstacles);', 'sem obstáculos sob demanda',
    { equivalent: 'o caminho lazy só aceita uma rota limpa contra TODOS os obstáculos (senão cai na grade completa); trocar pela grade completa dá rota livre igualmente válida — muda só custo' }),
  M('OR-04', OR, 'if (pathEntersRect(path, obstacles[i])) { used.add(i); added = true; }', 'if (pathEntersRect(path, obstacles[i])) { used.add(i); }', 'lazy aceita rota que atravessa obstáculo distante'),
  M('OR-05', OR, 'if (ys[y] <= oy0) continue;', 'if (ys[y] < oy0) continue;', 'borda de cima do obstáculo bloqueada'),
  M('OR-06', OR, 'for (let x = ix0; x < ix1; x++) hBlocked[y * nx + x] = 1;', 'for (let x = ix0; x < ix1 - 1; x++) hBlocked[y * nx + x] = 1;', 'último trecho horizontal dentro do obstáculo livre'),
  M('OR-07', OR, 'const turn = inDir !== -1 && inDir !== d ? TURN_PENALTY : 0;', 'const turn = 0;', 'sem penalidade de dobra'),
  M('OR-08', OR, 'const h = (u) => Math.abs(xs[u % nx] - T.x) + Math.abs(ys[(u / nx) | 0] - T.y);', 'const h = (u) => 0;', 'A* vira Dijkstra',
    { equivalent: 'heurística admissível e consistente: com h = 0 o custo ótimo encontrado é o mesmo; só empates podem trocar de rota' }),
  M('OR-09', OR, '  if (g[goal] === Infinity) return null;\n', '', 'sem rota devolve caminho degenerado'),
  M('OR-10', OR, '  if (xi < 0 || yi < 0 || xg < 0 || yg < 0) return null;\n', '', 'sem guarda de índice',
    { equivalent: 'S.x, S.y, T.x, T.y entram em xs/ys por construção; indexOf nunca dá -1' }),
  M('OR-11', OR, 'width: r.width + pad * 2, height: r.height + pad * 2 };', 'width: r.width + pad, height: r.height + pad };', 'expandRect assimétrico'),
  M('OR-12', OR, 'if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }', 'if (p[i] < 0) { if (t > t0) t0 = t; }', 'Liang–Barsky sem rejeição de entrada'),
  M('OR-13', OR, 'let t0 = 0, t1 = 1;', 'let t0 = 0, t1 = Infinity;', 'segmento vira raio'),
  M('OR-14', OR, '    if (!pts || pts.length < 3) return re;\n', '', 'curva sem desvio vira spline de 2 pontos'),
  M('OR-15', OR, '  if (!s1 || !t1 || blocked(s1) || blocked(t1)) return hananRoute(S, T, obstacles);', '  if (!s1 || !t1 || blocked(s1) || blocked(t1)) return null;', 'stub bloqueado: desiste do desvio'),
  M('OR-22', OR, '      path = orthogonal\n        ? routeFromStubs(', '      path = false\n        ? routeFromStubs(', 'ortogonal roteia de âncora a âncora (sem stubs): o desvio colapsa'),
  M('OR-16', OR, 'if (Math.abs(cross) > 1e-6) out.push(q);', 'out.push(q);', 'sem simplificação colinear'),
  M('OR-17', OR, '        if (r < v.length && k[r] < k[m]) m = r;\n', '', 'heap quebrado (filho direito)'),
  M('OR-18', OR, 'if (r) obs.push(expandRect(r, nodePad));', 'if (r) obs.push(expandRect(r, 0));', 'nodePad ignorado nos obstáculos'),
  M('OR-21', OR, 'const nodePad0 = opts.nodePad ?? 12;', 'const nodePad0 = opts.nodePad ?? 0;', 'nodePad padrão 0'),

  // ---------------- routers ----------------
  M('RO-01', RO, 'const horizontalFirst = Math.abs(dx) >= Math.abs(dy);', 'const horizontalFirst = Math.abs(dx) < Math.abs(dy);', 'eixo dominante invertido'),
  M('RO-02', RO, 'sourceAnchor = { x: dx >= 0 ? s.x + s.width : s.x, y: sC.y };', 'sourceAnchor = { x: dx >= 0 ? s.x : s.x + s.width, y: sC.y };', 'âncora na face de trás'),
  M('RO-03', RO, 'const midX = (sourceAnchor.x + targetAnchor.x) / 2;', 'const midX = (sC.x + tC.x) / 2;', 'midline pelos centros (U-turn em container largo)'),
  M('RO-04', RO, 'if (Math.abs(jog) < STRAIGHT_TOL) {', 'if (false) {', 'sem correção de degrau microscópico'),
  M('RO-05', RO, 'if (horizontalFirst) targetAnchor = { x: targetAnchor.x, y: sourceAnchor.y };', 'if (horizontalFirst) targetAnchor = { x: targetAnchor.x, y: targetAnchor.y };', 'degrau não alinha a âncora (h)'),
  M('RO-06', RO, 'const STRAIGHT_TOL = 0.5;', 'const STRAIGHT_TOL = 5;', 'tolerância de alinhamento 5 px'),
  M('RC-01', RC, 'const PULL = 0.5;', 'const PULL = 0;', 'curva sem alavanca (reta)'),
  M('RC-02', RC, 'c1 = { x: sourceAnchor.x + dir * pull, y: sourceAnchor.y };', 'c1 = { x: sourceAnchor.x - dir * pull, y: sourceAnchor.y };', 'c1 aponta para dentro do nó'),
  M('RC-03', RC, 'targetAnchor = { x: dir > 0 ? t.x : t.x + t.width, y: tC.y };', 'targetAnchor = { x: tC.x, y: tC.y };', 'âncora de destino no centro'),
  M('RC-04', RC, 'if (Math.abs(dx) >= Math.abs(dy)) {', 'if (Math.abs(dx) < Math.abs(dy)) {', 'face errada (eixo invertido)'),
  M('RC-05', RC, "        kind: 'curve',\n", '', 'curva perde o kind'),
  M('RC-06', RC, 'c2 = { x: targetAnchor.x, y: targetAnchor.y - dir * pull };', 'c2 = { x: targetAnchor.x, y: targetAnchor.y + dir * pull };', 'c2 vertical para dentro do nó'),
  M('RS-01', RS, 'const sourceAnchor = clipToRect(sRect, tC.x, tC.y);', 'const sourceAnchor = sC;', 'reta sai do centro'),
  M('RS-02', RS, 'const targetAnchor = clipToRect(tRect, sC.x, sC.y);', 'const targetAnchor = clipToRect(tRect, tC.x, tC.y);', 'reta clipa na direção errada'),

  // ---------------- renderer/edges ----------------
  M('ED-01', ED, 'const k = Math.min(r, l1 / 2, l2 / 2);', 'const k = Math.min(r, l1, l2);', 'raio não limitado à metade do trecho'),
  M('ED-02', ED, 'const inX = b.x + ((a.x - b.x) / l1) * k', 'const inX = b.x + ((b.x - a.x) / l1) * k', 'entrada do arco do lado errado'),
  M('ED-03', ED, 'if (cornerRadius > 0 && p.length > 2) return roundedD(p, cornerRadius);', 'if (cornerRadius > 0 && p.length > 3) return roundedD(p, cornerRadius);', 'L de uma dobra não arredonda'),
  M('ED-04', ED, 'const cornerRadius = Math.max(0, Number(opts.cornerRadius) || 0);', 'const cornerRadius = Number(opts.cornerRadius) || 0;', 'raio negativo não grampeado',
    { equivalent: 'edgeD só arredonda com cornerRadius > 0; negativo e 0 desenham igual' }),
  M('ED-05', ED, "if (re.kind === 'curve' && p.length === 4) {", "if (re.kind === 'curve') {", 'curve sem conferir 4 pontos',
    { equivalent: "o roteador curvo sempre emite 4 pontos; o reshape do desvio troca o kind para 'spline' (ou devolve o re original)" }),
  M('ED-06', ED, "    if (k <= 0) { d += ` L ${b.x} ${b.y}`; continue; }\n", '', 'ponto repetido gera NaN'),
  M('ED-07', 'src/renderer/edges.js', 'const knot = (a, b) => Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y));', 'const knot = (a, b) => (Math.hypot(b.x - a.x, b.y - a.y) > 0 ? 1 : 0);', 'spline volta à Catmull-Rom uniforme (gancho)'),
  M('ED-08', ED, 'const outX = b.x + ((c.x - b.x) / l2) * k', 'const outX = b.x + ((c.x - b.x) / l1) * k', 'saída do arco normalizada pelo trecho errado'),

  // ---------------- dsl/ir ----------------
  M('IR-20', IR, "    if (k === 'edgeLayers' || k === 'style' || k === 'endpoints') {", "    if (k === 'style' || k === 'endpoints') {", 'edgeLayers vira atributo desconhecido, sem o aviso de migração'),
  M('IR-21', IR, "    if (k === 'snap' || k === 'snapGroups') {", "    if (k === 'snapGroups') {", 'snap no nó vira atributo desconhecido, sem o aviso de migração'),
  M('IR-22', IR, "    if (k === 'routing') {", "    if (k === 'routingX') {", 'options.routing vira opção desconhecida, sem o aviso de migração'),
  M('CF-01', 'src/dsl/config.js', "  if ('routing' in parsed) {", "  if (false) {", 'routing da config segue nas opções, sem aviso'),
  M('CF-02', 'src/dsl/config.js', "&& 'edgePad' in col) {", "&& false) {", 'collision.edgePad segue nas opções, sem aviso'),
  M('CF-03', 'src/dsl/config.js', "    out.warnings.push({ msg: 'routing saiu", "    out.errors.push({ msg: 'routing saiu", 'chave que saiu da config vira erro, não aviso'),
  M('IR-06', IR, '      case \'overlap\':     node.overlap = new Set(parseLayerList(v, line, ir, node.id, \'overlap\')); break;\n', '', 'overlap do nó ignorado'),
  M('IR-10', IR, '      case \'weight\':      node.weight = parseWeight(v, line, ir, node.id); break;\n', '', 'weight do nó ignorado'),
  M('IR-11', IR, '  const w = Math.min(1, Math.max(0, num));', '  const w = num;', 'weight fora de [0,1] não grampeado'),
  M('IR-08', IR, '      case \'overlap\':     edge.overlap = new Set(parseLayerList(v, line, ir, edgeName(edge), \'overlap\')); break;\n', '', 'overlap da aresta ignorado'),
  M('CW-40', CW, '  function weightOf(id) { return bodyById.get(id)?.weight ?? defaultWeight; }', '  function weightOf(id) { return bodyById.get(id)?.weight ?? DEFAULT_WEIGHT; }', 'motor ignora o peso padrão da config'),

  // ---------------- dsl/parser ----------------
  M('PA-01', PA, 'fatal: errors.length > 0,', 'fatal: false,', 'nunca fatal'),
  M('PA-02', PA, "    errors.push({ line: 1, msg: 'documento precisa ser um mapa YAML (chave: valor)' });\n", '', 'raiz escalar não é erro'),
  M('PA-03', PA, '  if (errors.length) return emptyOk(errors, warnings);\n', '', 'segue lendo YAML com erro'),

  // ---------------- store ----------------
  M('ST-01', ST, 'const { layoutId: _dropped, options: _droppedOptions, ...rest } = loaded;', 'const { options: _droppedOptions, ...rest } = loaded;', 'layoutId antigo sobrevive'),
  M('ST-02', ST, 'ui:        { ...DEFAULT_PERSISTED.ui,        ...(loaded.ui        || {}) },', 'ui:        { ...(loaded.ui        || {}) },', 'ui salvo parcial perde defaults'),
  M('ST-03', ST, 'viewState: { ...DEFAULT_PERSISTED.viewState, ...(loaded.viewState || {}) },', 'viewState: { ...DEFAULT_PERSISTED.viewState },', 'viewState salvo ignorado'),
  M('ST-04', ST, "if (!parsed || typeof parsed.dsl !== 'string') return null;", 'if (!parsed) return null;', 'blob sem dsl aceito'),
  M('ST-05', ST, 'try { localStorage.removeItem(k); } catch', 'try { void k; } catch', 'blobs legados não são apagados'),
  M('ST-06', ST, '    ui:        { ...DEFAULT_PERSISTED.ui },\n  };\n}', '    ui:        DEFAULT_PERSISTED.ui,\n  };\n}', 'defaults de ui compartilhados entre stores'),
  M('ST-07', ST, 'const { layoutId: _dropped, options: _droppedOptions, ...rest } = loaded;', 'const { layoutId: _dropped, ...rest } = loaded;', 'options antigas sobrevivem'),

  // ---------------- app (E2E) ----------------
  M('PL-01', PL, 'if (read.fatal && currentSession) {', 'if (false) {', 'YAML inválido apaga a cena', { e2e: ['e2e/03-editor-and-tabs.spec.js'] }),
  M('RA-01', 'src/layout/restart-alpha.js', '  for (const id of prevIds) if (!nextIds.has(id)) return reflowKick;\n', '', 'nó que saiu não reaquece'),
  M('RA-02', 'src/layout/restart-alpha.js', '  if (!atRest) return prevAlpha;\n', '', 'sessão em movimento não passa o calor'),
  M('RA-03', 'src/layout/restart-alpha.js', '  return 0;\n}', '  return prevAlpha;\n}', 'parada herda o calor que sobrou'),
  M('RG-01', 'src/layout/regions.js', 'const m = reach <= 0 ? k : k * Math.min(q.d / reach, 1);', 'const m = reach <= 0 ? k : k * (q.d / reach);', 'atrair sem limite (perfil não satura)'),
  M('RG-02', 'src/layout/regions.js', 'const m = k * (1 - q.d / reach);', 'const m = k;', 'repelir sem rampa (degrau no alcance)'),
  M('RG-03', 'src/layout/regions.js', '  if (q.inside || q.d < EPS) return [0, 0];', '  if (q.d < EPS) return [0, 0];', 'atrair dentro de núcleo com área puxa para a borda',
    { equivalent: 'dentro do núcleo queryZone devolve d = 0, então o teste q.d < EPS já zera a força; q.inside é só clareza' }),
  M('RG-04', 'src/layout/regions.js', '    const w = Math.max(0, z.w - 2 * hw), h = Math.max(0, z.h - 2 * hh);', '    const w = z.w, h = z.h;', 'retângulo rígido não encolhe (nó sai pela borda)'),
  M('RG-05', 'src/layout/regions.js', '  if (rr < r0) return { inside: false, nx: cx + ux * r0, ny: cy + uy * r0, d: r0 - rr };', '  if (rr < r0) return { inside: true, nx: cx + ux * r0, ny: cy + uy * r0, d: 0 };', 'miolo do anel conta como dentro'),
  M('RG-06', 'src/layout/regions.js', '    return [q.nx + ((px - q.nx) / q.d) * r, q.ny + ((py - q.ny) / q.d) * r];', '    return null;', 'repelir rígido não empurra quem está na rampa'),
  M('RE-01', 'src/layout/region-engine.js', '          d[o + FX] += fx * alpha; d[o + FY] += fy * alpha;', '          d[o + FX] += fx; d[o + FY] += fy;', 'força de região não esfria com alpha'),
  M('RE-02', 'src/layout/region-engine.js', '              const need = d[oa + H] + d[ob + H] + 2 * pad;', '              const need = 0;', 'ordem sem separação no eixo'),
  M('RE-03', 'src/layout/region-engine.js', '              const sa = ma && mb ? 0.5 : (ma ? 1 : 0), sb = 1 - sa;', '              const sa = 0.5, sb = 0.5;', 'ordem move corpo imóvel'),
  M('RE-04', 'src/layout/region-engine.js', '          for (const s of g) { d[s * STRIDE + FX] += fx * alpha; d[s * STRIDE + FY] += fy * alpha; }', '          for (const s of g) { d[s * STRIDE + FX] += fx * alpha / g.length; d[s * STRIDE + FY] += fy * alpha / g.length; }', 'grupo (container) com massa n'),
  M('CW-41', 'src/layout/compile-world.js', '    k: cfg.center * cfg.centerReach, reach: cfg.centerReach, anchor: () => sceneCenter0,', '    k: cfg.center, reach: cfg.centerReach, anchor: () => sceneCenter0,', 'atrator central perde a escala do alcance'),
  M('CW-42', 'src/layout/compile-world.js', '      seq.forEach((n, i) => { const c = center.get(n.id); c[ax] = vals[i]; });\n', '', 'nós ordenados não nascem na ordem'),
  M('CW-43', 'src/layout/compile-world.js', '    if (r.anchor && r.anchor.node) for (const n of membersOf.get(r.name)) if (n.id === r.anchor.node) membersOf.get(r.name).delete(n);\n', '', 'âncora age sobre si mesma'),
  M('CW-44', 'src/layout/region-engine.js', '      if (d[o + INV_MASS] === 0) return;\n', '', 'regra rígida move nó fixado na sessão'),
  M('CW-45', 'src/layout/compile-world.js', '      fn = anchorOffset(anchorFor(other), rx, ry);', '      fn = anchorFor(other);', 'âncora em região ignora o ponto de referência dela'),
  M('P7-01', 'src/layout/compile-world.js', 'reach: cfg.centerReach, anchor: () => sceneCenter0,', 'reach: cfg.centerReach, anchor: () => [0, 0],', 'atrator central puxa para a origem do mundo (posição absoluta)'),
  M('P7-02', 'src/layout/compile-world.js', '    if (a.scene) fn = sceneAnchor;', '    if (a.scene) fn = () => [0, 0];', 'anchor: scene vira a origem do mundo'),
  M('RI-01', 'src/dsl/regions-ir.js', '      const z = { type, x: x - w / 2, y: y - h / 2, w, h };', '      const z = { type, x, y, w, h };', 'retângulo não fica centrado na âncora'),
  M('RI-02', 'src/dsl/regions-ir.js', "    if (A == null) warn('sem anchor: não há posição absoluta; a região flutua com os membros (declare anchor: members, scene, um nó, { layer } ou { region })');\n", '', 'região sem âncora não avisa'),
  M('P7-03', 'src/layout/compile-world.js', '  const sceneCenter0 = carried || (allSlots.length ? sceneAnchor(world) : [0, 0]);', '  const sceneCenter0 = (allSlots.length ? sceneAnchor(world) : [0, 0]);', 'centro da cena não atravessa a edição'),
  M('P8-01', 'src/dsl/expr.js', "      if (eat('*')) a = { op: '*', a, b: primary() };", "      if (eat('*')) a = { op: '+', a, b: primary() };", 'multiplicação vira soma'),
  M('P8-02', 'src/dsl/expr.js', "      if (eat('+')) a = { op: '+', a, b: product() };", "      if (eat('+')) a = { op: '+', a, b: primary() };", 'soma ignora a precedência da multiplicação'),
  M('P8-03', 'src/dsl/expr.js', "        if (b === 0) throw new Error('divisão por zero');\n", '', 'divisão por zero passa'),
  M('P8-04', 'src/dsl/expr.js', "  if (containsAuto(tree) && !tree.auto) throw new Error('auto só vale sozinho, não dentro de uma conta');\n", '', 'auto dentro de conta passa'),
  M('P8-05', 'src/dsl/text-metrics.js', '  return { width: Math.max(NODE_MIN.width, w), height: Math.max(NODE_MIN.height, h) };', '  return { width: NODE_MIN.width, height: Math.max(NODE_MIN.height, h) };', 'nó não cresce com o texto'),
  M('P8-06', 'src/dsl/text-metrics.js', '  const h = lines.length * LINE + 2 * NODE_PAD;', '  const h = LINE + 2 * NODE_PAD;', 'rótulo de várias linhas não cresce na altura'),
  M('P8-07', 'src/dsl/measures.js', "    if (stack.includes(key)) throw new Error(`ciclo de tamanhos (${[...stack, key].join(' → ')})`);\n", "    if (stack.includes(key)) return autoOf(id)[prop];\n", 'ciclo de tamanhos sem aviso'),
  M('P8-08', 'src/dsl/measures.js', "          if (inside(id, name)) throw new Error(`\"${name}\" contém \"${id}\": o tamanho de um nó não cita o do próprio container`);\n", '', 'tamanho de nó cita o próprio container sem aviso'),
  M('P8-09', 'src/dsl/measures.js', "        if (!(v > 0)) throw new Error(`deu ${v}; precisa ser maior que zero`);\n", '', 'tamanho zero ou negativo passa'),
  M('P8-10', 'src/dsl/measures.js', "    if (visiting.has(name)) throw new Error(`ciclo entre variáveis (${[...visiting, name].join(' → ')})`);\n", "    if (visiting.has(name)) return 0;\n", 'ciclo entre variáveis sem aviso'),
  M('P8-11', 'src/dsl/ir.js', '    if (sz) { n.width = sz.width; n.height = sz.height; }', '    if (sz) { n.width = sz.width; }', 'altura resolvida não chega ao nó'),
  M('P8-12', 'src/dsl/measures.js', "    for (const k of REGION_MEASURES) measure(attrs, k, line, where);\n", '', 'expressão em região não vira número'),
  M('P8-13', 'src/dsl/measures.js', "      if (out.some((v) => v === undefined)) delete obj[key]; else obj[key] = out;", "      obj[key] = out;", 'par com expressão inválida não é descartado'),
  M('P8-14', 'src/renderer/nodes.js', "  setStrokeWidth(rectEl, node.border);", "  setStrokeWidth(rectEl, null);", 'border não é desenhado', { e2e: ['e2e/24-measures.spec.js'] }),
  M('P8-15', 'src/renderer/edges.js', "    setStrokeWidth(path, k === 1 ? e.thickness : (e.thickness ?? DEFAULT_THICKNESS) * k);", "    setStrokeWidth(path, null);", 'thickness não é desenhado', { e2e: ['e2e/24-measures.spec.js'] }),
  M('P8-16', 'src/app/boot.js', "  installTextMeasurer();\n", '', 'navegador não mede o texto com a fonte real', { e2e: ['e2e/24-measures.spec.js'] }),
  // ---------------- zoom sem porcentagem, detalhe, reação da regra rígida ----------------
  M('VL-01', 'src/app/view-location.js', 'const DOMINANT = 0.6;', 'const DOMINANT = 0;', 'qualquer container sob o centro vira o lugar'),
  M('VL-02', 'src/app/view-location.js', "      if (!kids.has(n.id)) return false; // folha, ou container recolhido\n", '', 'container recolhido vira lugar'),
  M('VL-03', 'src/app/view-location.js', '      if (cx < r.x || cx > r.x + r.width || cy < r.y || cy > r.y + r.height) return false;\n', '', 'lugar não depende do centro da tela'),
  M('VL-04', 'src/app/view-location.js', "case 'ring': add(z.x - z.r1, z.y - z.r1, z.x + z.r1, z.y + z.r1); break;", "case 'ring': add(z.x - z.r0, z.y - z.r0, z.x + z.r0, z.y + z.r0); break;", 'Ajustar corta a borda de fora do anel'),
  M('VL-05', 'src/app/view-location.js', "      case 'line': break;\n", '', 'reta infinita entra no enquadramento',
    { equivalent: 'sem o case, a reta cai no ramo do retângulo, onde x/y/w/h não existem e add() descarta valores não finitos; o case só deixa a intenção explícita' }),
  M('VL-06', 'src/app/view-location.js', 'out.scale = (layout.scales && layout.scales.get(child.id)) || 1;', 'out.scale = 1;', 'tamanho de leitura ignora a escala do lugar'),
  M('VP-01', 'src/viewport.js', 'return { min: MIN_ZOOM, max: Math.min(MAX_ZOOM_CAP, MAX_ZOOM / s) };', 'return { min: MIN_ZOOM, max: MAX_ZOOM };', 'limite de zoom ignora a escala aninhada'),
  M('VP-02', 'src/viewport.js', 'const min = limits?.min ?? MIN_ZOOM, max = limits?.max ?? MAX_ZOOM;', 'const min = MIN_ZOOM, max = MAX_ZOOM;', 'zoomAt ignora os limites passados'),
  M('ND-01', 'src/renderer/nodes.js', "!!node.detail && zoom * scaleOf(node.id) >= NEAR_DETAIL", "!!node.detail && zoom >= NEAR_DETAIL", 'detalhe ignora a escala do subdiagrama'),
  M('ND-02', 'src/renderer/nodes.js', "!!node.detail && zoom * scaleOf(node.id) >= NEAR_DETAIL", "zoom * scaleOf(node.id) >= NEAR_DETAIL", 'lod-near em nó sem detalhe'),
  M('ND-03', 'src/renderer/nodes.js', "  if (!node.detail) { if (t) t.remove(); return; }", "  if (!node.detail) return;", 'detalhe removido da DSL continua na tela'),
  M('ND-04', 'src/renderer/nodes.js', "  if (out.length <= maxLines) return out;", "  return out;", 'detalhe não é cortado para caber'),
  M('ND-05', 'src/renderer/nodes.js', "if (cur && textWidth(next, font) > maxWidth) { out.push(cur); cur = word; } else cur = next;", "cur = next;", 'detalhe não quebra na largura'),
  M('ND-06', IR, "      case 'detail':      if (v != null && typeof v !== 'object') node.detail = String(v);", "      case 'detail':      if (v != null) node.detail = String(v);", 'detail aceita lista ou mapa'),
  M('RR-01', 'src/layout/region-engine.js', '          each = -back * (N / n);', '          each = 0;', 'regra rígida sem reação na âncora'),
  M('RR-02', 'src/layout/region-engine.js', '        if (self) each = -1 / n;', '        if (self) each = 0;', 'âncora members: alinhar desloca o centro do grupo'),
  M('RR-03', 'src/layout/region-engine.js', 'const back = N === 1 ? share : 1 / (N + 1);', 'const back = 1 / (N + 1);', 'reação ignora os pesos'),
  M('RR-04', 'src/layout/region-engine.js', "      for (const s of others) if (world.alive[s] && d[s * STRIDE + INV_MASS] !== 0) n++;", "      for (const s of others) if (world.alive[s]) n++;", 'âncora imóvel recebe reação'),
  M('RR-05', CW, 'constraintPasses: constraints.length > 1 ? 6 : 1,', 'constraintPasses: 1,', 'constraints encadeadas em um passe só'),
  M('RR-06', CW, 'share: one ? weightSplit(n.id, one.id)[1] : 0.5,', 'share: one ? weightSplit(n.id, one.id)[0] : 0.5,', 'parte da âncora com os pesos trocados'),
  M('GE-10', GE, 'const FIT_MAX = 1;', 'const FIT_MAX = 2;', 'Ajustar amplia além do tamanho de leitura', { e2e: ['e2e/26-view.spec.js'] }),
  M('GE-11', GE, 'zoomAt(viewport, r.width / 2, r.height / 2, (1 / scale) / viewport.zoom, limits());', 'zoomAt(viewport, r.width / 2, r.height / 2, 1 / viewport.zoom, limits());', 'tamanho de leitura ignora o lugar', { e2e: ['e2e/26-view.spec.js'] }),
  M('GE-12', GE, 'const limits = () => zoomLimits(minScale(pipeline.state.currentLayout));', 'const limits = () => zoomLimits(1);', 'não dá para aproximar do subdiagrama', { e2e: ['e2e/26-view.spec.js'] }),
  M('PL-10', PL, '    const text = locationText(currentIR, path);', "    const text = 'Tudo';", 'HUD não mostra o lugar', { e2e: ['e2e/26-view.spec.js'] }),
  M('PL-02', PL, 'avoidAllNodes: mergedOpts.collision?.avoidNodes !== false,', 'avoidAllNodes: mergedOpts.collision?.avoidNodes === false,', 'arestas não desviam por padrão', { e2e: ['e2e/22-mvp-edit-and-detour.spec.js', 'e2e/13-geometry-invariants.spec.js'] }),
  M('PL-03', PL, '    if (userPins) mergedOpts.live = { ...(mergedOpts.live || {}), userPins };\n', '', 'pin do usuário some na edição', { e2e: ['e2e/21-drag-pin.spec.js'] }),
  M('PL-04', PL, '      mergedOpts.live = { ...(mergedOpts.live || {}), seedPositions, seedAlpha };\n', '', 'edição re-explode (sem warm start)', { e2e: ['e2e/22-mvp-edit-and-detour.spec.js'] }),
  M('PL-05', PL, 'detourLive = lastDetourMs <= ROUTE_BUDGET_MS;', 'detourLive = false;', 'desvio só ao assentar', { e2e: ['e2e/22-mvp-edit-and-detour.spec.js'] }),
  M('PL-06', PL, "    errorsEl.classList.toggle('has-warnings', !(errors && errors.length) && items.length > 0);\n", '', 'aviso sem marca de aviso', { e2e: ['e2e/03-editor-and-tabs.spec.js'] }),
  M('PL-07', PL, "orthogonal: store.state.routerId === 'orthogonal',", 'orthogonal: false,', 'desvio ortogonal sem forma axial', { e2e: ['e2e/22-mvp-edit-and-detour.spec.js', 'e2e/13-geometry-invariants.spec.js'] }),
  M('GE-01', GE, 'if (ev.shiftKey) { single.pinOnRelease = true; return; }', 'if (false) { single.pinOnRelease = true; return; }', 'Shift+arrasto não fixa', { e2e: ['e2e/21-drag-pin.spec.js'] }),
  M('GE-02', GE, 'currentSession.update({ release: single.dragId, pin });', 'currentSession.update({ release: single.dragId, pin: false });', 'pin perdido ao soltar leaf', { e2e: ['e2e/21-drag-pin.spec.js'] }),
  M('GE-03', GE, 'const LONG_PRESS_MS = 450;', 'const LONG_PRESS_MS = 45000;', 'toque longo nunca arma o pin', { e2e: ['e2e/21-drag-pin.spec.js'] }),
];
