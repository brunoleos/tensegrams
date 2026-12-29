// Escala aninhada (spec containers): container com filhos = subdiagrama com
// escala própria (src/layout/nested.js).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { LINE, containerTitleSize } from '../../src/dsl/text-metrics.js';
import { startNested, HEADER, DEFAULT_PADDING } from '../../src/layout/nested.js';
import { edgeScaleFn } from '../../src/layout/scale-of.js';
import { applyCollapseFilter } from '../../src/layout/collapse-filter.js';

const ir = (src) => buildIR(parse(src));
function settle(s, max = 4000) {
  for (let t = 0; !s.settled && t < max; t++) s.tick();
  assert.ok(s.settled, 'a sessão assenta');
  return s;
}
const rectOf = (s, id) => s.positions.get(id) || s.containers.get(id);
const inside = (r, c, eps = 1e-6) => r.x >= c.x - eps && r.y >= c.y - eps
  && r.x + r.width <= c.x + c.width + eps && r.y + r.height <= c.y + c.height + eps;
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const SRC = `
connections:
  - [web, api]
  - [api, db]
  - [db, cache]
  - [fila, db]
web: {}
api: {}
dados: { label: Dados }
db: { parent: dados }
cache: { parent: dados }
fila: { parent: dados }
interno: { parent: dados }
i1: { parent: interno }
i2: { parent: interno }
`;
// A mesma cena com os containers de tamanho declarado: só assim o conteúdo encolhe.
const SMALL = SRC.replace('dados: { label: Dados }', 'dados: { label: Dados, size: [26 * line, 20 * line] }')
  .replace('interno: { parent: dados }', 'interno: { parent: dados, size: [9 * line, 9 * line] }');

describe('escala aninhada — geometria', () => {
  test('container com size: mantém o tamanho declarado, sejam quais forem os filhos', () => {
    const s = settle(startNested(ir(SMALL), {}));
    const c = s.containers.get('dados');
    assert.deepEqual([c.width, c.height], [26 * LINE, 20 * LINE]);
    assert.equal(s.scales.get('dados'), 1);
    assert.equal(s.scales.get('web'), 1);
  });

  test('container automático: conteúdo em tamanho natural em todos os níveis, com cabeçalho e folga', () => {
    const s = settle(startNested(ir(SRC), {}));
    assert.ok([...s.scales.values()].every((k) => k === 1), JSON.stringify([...s.scales]));
    for (const [id, ids] of [['dados', ['db', 'cache', 'fila', 'interno']], ['interno', ['i1', 'i2']]]) {
      const c = s.containers.get(id), kids = ids.map((k) => rectOf(s, k));
      const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.6, `${id} ${what}: ${a} em vez de ${b}`);
      near(Math.min(...kids.map((r) => r.x)) - c.x, DEFAULT_PADDING, 'esquerda');
      near(c.x + c.width - Math.max(...kids.map((r) => r.x + r.width)), DEFAULT_PADDING, 'direita');
      near(Math.min(...kids.map((r) => r.y)) - c.y, DEFAULT_PADDING + HEADER, 'cima');
      near(c.y + c.height - Math.max(...kids.map((r) => r.y + r.height)), DEFAULT_PADDING, 'baixo');
    }
  });

  test('uma dimensão declarada, a outra do conteúdo já reduzido', () => {
    const s = settle(startNested(ir('g: { size: [9 * line, auto] }\na: { parent: g }\n'), {}));
    const c = s.containers.get('g'), a = s.positions.get('a'), k = s.scales.get('a');
    assert.equal(c.width, 9 * LINE);
    assert.ok(k < 1 && Math.abs(c.height - (a.height + HEADER + 2 * DEFAULT_PADDING)) < 0.6, `${k} ${c.height}`);
  });

  test('título longo: a caixa não é mais estreita que ele', () => {
    const label = 'Um título de container bem mais comprido que o conteúdo dele';
    const s = settle(startNested(ir(`g: { label: "${label}" }\na: { parent: g }\n`), {}));
    assert.ok(Math.abs(s.containers.get('g').width - containerTitleSize(label).width) < 1e-3);
  });

  test('o conteúdo cabe no interior (contorno menos cabeçalho e folga), reduzido e centrado', () => {
    const s = settle(startNested(ir(SMALL), {}));
    const c = s.containers.get('dados');
    const interior = {
      x: c.x + DEFAULT_PADDING, y: c.y + HEADER + DEFAULT_PADDING,
      width: c.width - 2 * DEFAULT_PADDING, height: c.height - HEADER - 2 * DEFAULT_PADDING,
    };
    const kids = ['db', 'cache', 'fila', 'interno'].map((id) => rectOf(s, id));
    for (const r of kids) assert.ok(inside(r, interior, 1e-3), `filho fora do interior: ${JSON.stringify(r)}`);
    const f = s.scales.get('db');
    assert.ok(f > 0 && f <= 1, `fator ${f}`);
    // o envoltório dos filhos encosta no interior numa das direções e fica centrado
    const x0 = Math.min(...kids.map((r) => r.x)), x1 = Math.max(...kids.map((r) => r.x + r.width));
    const y0 = Math.min(...kids.map((r) => r.y)), y1 = Math.max(...kids.map((r) => r.y + r.height));
    if (f < 1) {
      const fills = Math.abs((x1 - x0) - interior.width) < 1e-3 || Math.abs((y1 - y0) - interior.height) < 1e-3;
      assert.ok(fills, 'reduzido até caber: encosta numa das direções');
    }
    assert.ok(Math.abs((x0 + x1) / 2 - (interior.x + interior.width / 2)) < 1e-3);
    assert.ok(Math.abs((y0 + y1) / 2 - (interior.y + interior.height / 2)) < 1e-3);
  });

  test('padding declarado no container é a folga do interior', () => {
    const src = SMALL.replace('dados: { ', 'dados: { padding: 4 * line, ');
    const s = settle(startNested(ir(src), {}));
    const c = s.containers.get('dados');
    const P = 4 * LINE;
    const interior = { x: c.x + P, y: c.y + HEADER + P, width: c.width - 2 * P, height: c.height - HEADER - 2 * P };
    for (const id of ['db', 'cache', 'fila', 'interno']) assert.ok(inside(rectOf(s, id), interior, 1e-3), `${id} fora do interior`);
    assert.ok(s.scales.get('db') < settle(startNested(ir(SMALL), {})).scales.get('db'), 'folga maior, conteúdo menor');
  });

  test('o tamanho desenhado de um filho é o tamanho local vezes a escala do nível', () => {
    const g = ir(SMALL);
    const s = settle(startNested(g, {}));
    const db = g.nodes.find((n) => n.id === 'db');
    const f = s.scales.get('db');
    assert.ok(Math.abs(s.positions.get('db').width - db.width * f) < 1e-6);
    assert.ok(Math.abs(s.positions.get('db').height - db.height * f) < 1e-6);
  });

  test('escalas compõem: dois níveis para dentro é f1 · f2, e os netos ficam dentro do filho', () => {
    const s = settle(startNested(ir(SMALL), {}));
    const f1 = s.scales.get('interno');
    const f12 = s.scales.get('i1');
    assert.equal(f1, s.scales.get('db'));
    assert.ok(f12 < f1 && f12 > 0);
    const frame = s.frameOf('interno');
    assert.ok(Math.abs(frame.s - f1 * frame.f) < 1e-12);
    assert.ok(Math.abs(f12 - frame.s) < 1e-12);
    for (const id of ['i1', 'i2']) assert.ok(inside(s.positions.get(id), s.containers.get('interno'), 1e-3));
  });

  test('conteúdo menor que o interior não é ampliado (fator no máximo 1)', () => {
    const s = settle(startNested(ir(`
g: { size: [125 * line, 94 * line] }
a: { parent: g }
b: { parent: g }
`), {}));
    assert.equal(s.scales.get('a'), 1);
    assert.ok(inside(s.positions.get('a'), s.containers.get('g')));
  });

  test('irmãos não se sobrepõem em nenhum nível; container não se sobrepõe a nó de fora', () => {
    const s = settle(startNested(ir(SRC), {}));
    const levels = [['web', 'api', 'dados'], ['db', 'cache', 'fila', 'interno'], ['i1', 'i2']];
    for (const ids of levels) {
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
        assert.equal(overlaps(rectOf(s, ids[i]), rectOf(s, ids[j])), false, `${ids[i]} × ${ids[j]}`);
      }
    }
  });

  test('bounds é o envoltório do diagrama de cima', () => {
    const s = settle(startNested(ir(SRC), {}));
    const top = ['web', 'api', 'dados'].map((id) => rectOf(s, id));
    const x0 = Math.min(...top.map((r) => r.x)), x1 = Math.max(...top.map((r) => r.x + r.width));
    assert.ok(Math.abs(s.bounds.x - x0) < 1e-9 && Math.abs(s.bounds.width - (x1 - x0)) < 1e-9);
  });
});

describe('escala aninhada — dentro não move fora', () => {
  test('acrescentar um filho a um container não desloca nada no diagrama de cima', () => {
    // `interno` com tamanho declarado: o automático cresceria, e os irmãos dele
    // abririam espaço.
    const src = SRC.replace('interno: { parent: dados }', 'interno: { parent: dados, size: [18 * line, 12 * line] }');
    const base = settle(startNested(ir(src), {}));
    const more = src + 'novo: { parent: interno }\n';
    const next = settle(startNested(ir(more), {
      live: { seedPositions: base.seeds, sceneCenter: base.sceneCenter, seedAlpha: 0.1 },
    }));
    for (const id of ['web', 'api', 'dados', 'db', 'cache', 'fila', 'interno']) {
      const a = rectOf(base, id), b = rectOf(next, id);
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 5, `${id} andou ${Math.hypot(a.x - b.x, a.y - b.y).toFixed(1)}`);
    }
    assert.ok(next.positions.has('novo'));
  });

  test('container automático cresce quando ganha um filho, e abre espaço em volta', () => {
    const base = settle(startNested(ir(SRC), {}));
    const next = settle(startNested(ir(SRC + 'novo: { parent: interno }\n'), {
      live: { seedPositions: base.seeds, sceneCenter: base.sceneCenter, frames: base.frames, seedAlpha: 0 },
    }));
    assert.equal(next.scales.get('novo'), 1);
    const area = (s, id) => { const c = s.containers.get(id); return c.width * c.height; };
    assert.ok(area(next, 'interno') > area(base, 'interno') * 1.2 && area(next, 'dados') > area(base, 'dados'));
    for (const id of ['i1', 'i2', 'novo']) assert.ok(inside(rectOf(next, id), next.containers.get('interno')), id);
    for (const id of ['web', 'api']) assert.ok(!overlaps(rectOf(next, id), next.containers.get('dados')), id);
  });

  test('recolher: vira um nó do tamanho do título, e os vizinhos ocupam o espaço; expandir desfaz', () => {
    const g = ir(SRC), live = (s, more = {}) => ({ live: { seedPositions: s.seeds, sceneCenter: s.sceneCenter, frames: s.frames, seedAlpha: 0.1, ...more } });
    const open = settle(startNested(g, {}));
    const closed = settle(startNested(applyCollapseFilter(g, new Set(['dados'])), live(open)));
    const b = closed.containers.get('dados');
    assert.deepEqual([b.width, b.height], Object.values(containerTitleSize('Dados')));
    assert.equal(closed.positions.has('db'), false);
    const area = (s) => s.bounds.width * s.bounds.height;
    assert.ok(area(closed) < area(open) / 2, `${area(closed)} de ${area(open)}`);
    const again = settle(startNested(g, live(closed)));
    assert.equal(again.scales.get('i1'), 1);
    assert.ok(!overlaps(rectOf(again, 'web'), again.containers.get('dados')) && !overlaps(rectOf(again, 'api'), again.containers.get('dados')));
  });

  test('container automático: durante o arrasto a caixa não muda; ao soltar, ajusta-se sem o conteúdo pular', () => {
    const s = settle(startNested(ir(SRC), {}));
    const box = { ...s.containers.get('dados') }, web = { ...rectOf(s, 'web') }, api = { ...rectOf(s, 'api') }, db = { ...rectOf(s, 'db') };
    for (let i = 0; i < 30; i++) { s.update({ drag: { id: 'db', x: db.x - 500, y: db.y } }); s.tick(); }
    assert.deepEqual({ ...s.containers.get('dados') }, box);
    assert.deepEqual([{ ...rectOf(s, 'web') }, { ...rectOf(s, 'api') }], [web, api]);
    s.update({ release: 'db', pin: true });
    let last = rectOf(s, 'cache'), jump = 0;
    for (let t = 0; !s.settled && t < 3000; t++) { s.tick(); const r = rectOf(s, 'cache'); jump = Math.max(jump, Math.hypot(r.x - last.x, r.y - last.y)); last = r; }
    assert.ok(s.containers.get('dados').width > box.width + 100, 'a caixa cresceu');
    assert.ok(inside(rectOf(s, 'db'), s.containers.get('dados')));
    assert.equal(s.scales.get('db'), 1);
    assert.ok(jump < 40, `o conteúdo pulou ${jump}`);
  });

  test('arrastar um filho com size não move o container nem os nós de fora', () => {
    const s = settle(startNested(ir(SMALL), {}));
    const before = new Map(['web', 'api', 'dados'].map((id) => [id, { ...rectOf(s, id) }]));
    const db = s.positions.get('db');
    for (let i = 0; i < 40; i++) { s.update({ drag: { id: 'db', x: db.x + 30, y: db.y + 10 } }); s.tick(); }
    s.update({ release: 'db' });
    settle(s);
    for (const [id, r] of before) {
      const now = rectOf(s, id);
      assert.ok(Math.hypot(now.x - r.x, now.y - r.y) < 1e-6, `${id} andou`);
    }
  });
});

describe('escala aninhada — arrasto', () => {
  test('o nó arrastado fica sob o cursor (coordenadas da tela), em qualquer nível', () => {
    const s = settle(startNested(ir(SRC), {}));
    for (const id of ['api', 'db', 'i1']) {
      settle(s); // o nível de cima parado: soltar o nó anterior o reaqueceu
      const r = { ...rectOf(s, id) };
      const tx = r.x + 5, ty = r.y - 3;
      s.update({ drag: { id, x: tx, y: ty } });
      s.tick();
      const now = rectOf(s, id);
      assert.ok(Math.abs(now.x - tx) < 1e-3 && Math.abs(now.y - ty) < 1e-3, `${id}: ${now.x},${now.y} ≠ ${tx},${ty}`);
      s.update({ release: id });
    }
  });

  test('durante o arrasto o enquadramento do nível fica congelado; ao soltar, volta a se ajustar', () => {
    const s = settle(startNested(ir(SRC), {}));
    const f0 = s.scales.get('db');
    const db = { ...s.positions.get('db') };
    for (let i = 0; i < 30; i++) { s.update({ drag: { id: 'db', x: db.x - 400, y: db.y } }); s.tick(); }
    assert.equal(s.scales.get('db'), f0, 'escala não muda no meio do arrasto');
    s.update({ release: 'db' });
    settle(s);
    const c = s.containers.get('dados');
    assert.ok(inside(s.positions.get('db'), c, 1e-3), 'depois de soltar, o conteúdo volta a caber');
  });

  test('soltar descongela: nó fixado longe faz o conteúdo se reduzir até caber de novo', () => {
    const s = settle(startNested(ir(SMALL), {}));
    const f0 = s.scales.get('db');
    const db = { ...s.positions.get('db') };
    for (let i = 0; i < 5; i++) { s.update({ drag: { id: 'db', x: db.x - 600, y: db.y } }); s.tick(); }
    s.update({ release: 'db', pin: true });
    settle(s);
    assert.ok(s.scales.get('db') < f0 * 0.9, `a escala cai: ${s.scales.get('db')} vs ${f0}`);
    const c = s.containers.get('dados');
    for (const id of ['db', 'cache', 'fila', 'interno']) assert.ok(inside(rectOf(s, id), c, 1e-3), `${id} dentro do container`);
  });

  test('arrastar o container leva o conteúdo junto', () => {
    const s = settle(startNested(ir(SRC), {}));
    const c0 = { ...s.containers.get('dados') }, d0 = { ...s.positions.get('db') };
    s.update({ drag: { id: 'dados', x: c0.x + 100, y: c0.y + 50 } });
    s.tick();
    const c1 = s.containers.get('dados'), d1 = s.positions.get('db');
    assert.ok(Math.abs(c1.x - c0.x - 100) < 1e-3 && Math.abs(c1.y - c0.y - 50) < 1e-3);
    assert.ok(Math.abs((d1.x - d0.x) - 100) < 1e-3 && Math.abs((d1.y - d0.y) - 50) < 1e-3);
    s.update({ release: 'dados' });
  });

  test('fixar ao soltar (pin) vale dentro de um container e atravessa a edição', () => {
    const s = settle(startNested(ir(SRC), {}));
    const db = { ...s.positions.get('db') };
    s.update({ drag: { id: 'db', x: db.x + 4, y: db.y + 4 } });
    s.tick();
    s.update({ release: 'db', pin: true });
    settle(s);
    assert.ok(s.userPins.has('db'));
    const next = settle(startNested(ir(SRC), { live: { seedPositions: s.seeds, userPins: s.userPins, sceneCenter: s.sceneCenter } }));
    assert.ok(next.userPins.has('db'));
    const a = s.seeds.get('db'), b = next.seeds.get('db');
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-6, 'o nó fixado não sai do lugar (coordenadas do nível)');
  });
});

describe('escala aninhada — estado de sessão', () => {
  test('seeds: retângulos locais de todos os níveis; reabrir a mesma cena não a desloca', () => {
    const s = settle(startNested(ir(SRC), {}));
    assert.deepEqual([...s.seeds.keys()].sort(), ['api', 'cache', 'dados', 'db', 'fila', 'i1', 'i2', 'interno', 'web']);
    assert.deepEqual([...s.sceneCenter.keys()].sort(), ['', 'dados', 'interno']);
    const again = settle(startNested(ir(SRC), { live: { seedPositions: s.seeds, sceneCenter: s.sceneCenter } }));
    for (const id of s.seeds.keys()) {
      const a = rectOf(s, id), b = rectOf(again, id);
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 8, `${id} andou ${Math.hypot(a.x - b.x, a.y - b.y).toFixed(1)}`);
    }
  });

  test('alpha, velocidade e parada: emite end uma vez, quando todos os níveis assentam', () => {
    const s = startNested(ir(SRC), {});
    assert.equal(s.alpha, 1);
    let ends = 0, ticks = 0;
    s.on('end', () => { ends++; });
    s.on('tick', () => { ticks++; });
    settle(s);
    assert.equal(ends, 1);
    assert.ok(ticks > 10);
    s.tick();
    assert.equal(ends, 1, 'parado, não repete o end');
    assert.ok(s.maxSpeed < 0.2);
    assert.ok(Number.isFinite(s.kineticEnergy));
    const before = { ...s.positions.get('db') };
    s.stop();
    s.tick();
    assert.deepEqual(s.positions.get('db'), before);
  });
});

describe('escala aninhada — arestas e regiões por nível', () => {
  test('edgeScaleFn: a aresta vive na escala do subdiagrama que contém as duas pontas', () => {
    const g = ir(SMALL);
    const s = settle(startNested(g, {}));
    const scaleOf = edgeScaleFn(g, s.scales);
    const e = (a, b) => ({ source: a, target: b });
    assert.equal(scaleOf(e('web', 'api')), 1);
    assert.equal(scaleOf(e('api', 'db')), 1, 'sai do container: escala da raiz');
    assert.equal(scaleOf(e('db', 'cache')), s.scales.get('db'));
    assert.equal(scaleOf(e('i1', 'i2')), s.scales.get('i1'));
    assert.equal(scaleOf(e('i1', 'db')), s.scales.get('db'), 'do neto ao tio: escala do container comum');
    assert.equal(scaleOf(e('i1', 'web')), 1);
    assert.equal(scaleOf(e('dados', 'db')), s.scales.get('db'), 'container × o próprio filho: escala de dentro');
    assert.equal(edgeScaleFn(g, null)(e('db', 'cache')), 1);
  });

  test('região com membros dentro de um container vale lá dentro, na escala de lá', () => {
    const s = settle(startNested(ir(`
regions:
  trilho: { shape: line, y: 0, anchor: members, k: rigid, order: x, draw: true, parent: g }
g: {}
a: { parent: g, region: trilho, order: 2 }
b: { parent: g, region: trilho, order: 1 }
c: { parent: g }
fora: {}
`), {}));
    const a = s.positions.get('a'), b = s.positions.get('b');
    assert.ok(Math.abs((a.y + a.height / 2) - (b.y + b.height / 2)) < 1e-3, 'alinhados na reta');
    assert.ok(b.x < a.x, 'na ordem declarada');
    const drawn = s.regions.find((r) => r.name === 'trilho');
    assert.ok(drawn, 'desenhada');
    assert.equal(drawn.scale, s.scales.get('a'));
    assert.ok(Math.abs(drawn.zone.ay - (a.y + a.height / 2)) < 1e-3, 'zona na escala da raiz');
  });

  test('polígono desenhado dentro de um container fica na escala de lá, preso à âncora', () => {
    const s = settle(startNested(ir(`
regions:
  tri: { shape: polygon, points: [[0, 0], [12.5 * line, 0], [6 * line, 9.5 * line]], anchor: a, draw: true, parent: g }
g: { size: [12 * line, 10 * line] }
a: { parent: g }
b: { parent: g, region: tri }
fora: {}
`), {}));
    const drawn = s.regions.find((r) => r.name === 'tri');
    assert.ok(drawn, 'desenhado');
    const k = s.scales.get('a');
    assert.ok(k < 1, `escala de dentro: ${k}`);
    const a = s.positions.get('a');
    const [p0, p1, p2] = drawn.zone.points;
    // o 1º vértice é a própria âncora (o centro de a), e os lados encolhem
    // na escala do nível
    assert.ok(Math.abs(p0[0] - (a.x + a.width / 2)) < 1e-3 && Math.abs(p0[1] - (a.y + a.height / 2)) < 1e-3, JSON.stringify([p0, a]));
    assert.ok(Math.abs((p1[0] - p0[0]) - 12.5 * LINE * k) < 1e-3, `lado ${p1[0] - p0[0]} para escala ${k}`);
    assert.ok(Math.abs((p2[1] - p0[1]) - 9.5 * LINE * k) < 1e-3);
  });

  test('container é um corpo: região rígida e ordem valem para ele', () => {
    const g = ir(`
regions:
  linha: { shape: line, y: 0, anchor: members, k: rigid, order: x }
g1: { region: linha, order: 2 }
x1: { parent: g1 }
solto: { region: linha, order: 1 }
`);
    assert.deepEqual(g.warnings.map((w) => w.msg), []);
    const s = settle(startNested(g, {}));
    const c = s.containers.get('g1'), n = s.positions.get('solto');
    assert.ok(Math.abs((c.y + c.height / 2) - (n.y + n.height / 2)) < 1e-3);
    assert.ok(n.x + n.width <= c.x);
  });

  test('âncora fora do container da região: aviso, e a região flutua com os membros', () => {
    const g = ir(`
regions:
  perto: { shape: point, anchor: fora, k: 2, parent: g }
g: {}
a: { parent: g, region: perto }
b: { parent: g }
fora: {}
`);
    settle(startNested(g, {}));
    assert.ok(g.warnings.some((w) => /região "perto": anchor "fora" não está no container "g", onde a região vive; a região flutua com os membros/.test(w.msg)), JSON.stringify(g.warnings));
  });

  test('âncora no próprio container da região: vale o centro do subdiagrama (sem aviso)', () => {
    const g = ir(`
regions:
  borda: { shape: frame, w: 19 * line, h: 12.5 * line, band: 1 * line, anchor: g, k: 1, parent: g }
g: {}
a: { parent: g, region: borda }
`);
    settle(startNested(g, {}));
    assert.deepEqual(g.warnings.map((w) => w.msg), []);
  });

  test('pontos presos ao container, dentro dele: valem a partir do centro do container', () => {
    const g = ir(`
regions:
  esq: { shape: point, x: -9.5 * line, anchor: g, k: rigid, parent: g }
  dir: { shape: point, x: 9.5 * line, anchor: g, k: rigid, parent: g }
connections:
  - [a, b]
g: {}
a: { parent: g, region: esq }
b: { parent: g, region: dir }
`);
    const s = settle(startNested(g, {}));
    assert.deepEqual(g.warnings.map((w) => w.msg), []);
    const mid = (r) => [r.x + r.width / 2, r.y + r.height / 2];
    const [ax, ay] = mid(s.positions.get('a')), [bx, by] = mid(s.positions.get('b'));
    const [gx] = mid(s.containers.get('g'));
    const k = s.scales.get('a'); // medidas de dentro, na escala do subdiagrama
    assert.ok(Math.abs(bx - ax - 19 * LINE * k) < 1 && Math.abs(by - ay) < 1, `b a (${bx - ax}, ${by - ay}) de a, escala ${k}`);
    assert.ok(Math.abs((ax + bx) / 2 - gx) < 1, `meio de a e b a ${(ax + bx) / 2 - gx} do centro de g`);
  });
});

describe('escala aninhada — a região vive só no subdiagrama do seu container', () => {
  test('região da raiz não age dentro de um container (sem cópia por nível)', () => {
    const g = ir(`
regions:
  passos: { shape: line, y: 0, anchor: members, k: rigid, order: x, draw: true }
raia: {}
a: { parent: raia, region: passos, order: 2 }
b: { parent: raia, region: passos, order: 1 }
c: { parent: raia }
`);
    const s = settle(startNested(g, {}));
    assert.equal(g.warnings.filter((w) => /fica fora dela/.test(w.msg)).length, 2);
    assert.equal(s.regions.some((r) => r.name === 'passos'), false, 'não é desenhada dentro da raia');
  });

  test('targets: all age só nos nós do container da região', () => {
    // Um círculo enorme, que repele todos: se agisse na raiz, empurraria
    // `fora` para longe de box; vivendo em box, só age nos filhos de box.
    const g = ir(`
regions:
  vazio: { shape: circle, r: 40 * line, anchor: box, effect: repel, k: rigid, targets: all, parent: box }
box: {}
a: { parent: box }
b: { parent: box }
fora: {}
`);
    const s = settle(startNested(g, {}));
    const mid = (r) => [r.x + r.width / 2, r.y + r.height / 2];
    const [fx, fy] = mid(s.positions.get('fora')), [bx, by] = mid(s.containers.get('box'));
    const d = Math.hypot(fx - bx, fy - by);
    assert.ok(d < 30 * LINE, `fora foi empurrado pela região de dentro de box: ${d / LINE} linhas`);
  });
});

describe('escala aninhada — conteúdo virado para os vizinhos de fora', () => {
  // "esq" e "dir" ficam fixos dos dois lados da caixa (região rígida); dentro
  // dela, "a" liga em "esq" e "b" em "dir".
  const src = (swap) => `
regions:
  trilho: { shape: line, y: 0, anchor: members, k: rigid, order: x }
connections:
  - [${swap ? 'dir' : 'esq'}, a]
  - [${swap ? 'esq' : 'dir'}, b]
  - [a, b]
esq:   { region: trilho, order: 1 }
caixa: { region: trilho, order: 2, size: [25 * line, 15 * line] }
dir:   { region: trilho, order: 3 }
a: { parent: caixa }
b: { parent: caixa }
`;
  const cx = (s, id) => { const r = rectOf(s, id); return r.x + r.width / 2; };

  test('o filho nasce do lado do vizinho de fora', () => {
    // ao nascer: depois, dentro e fora da caixa não se falam
    const mid = (s, id) => { const r = rectOf(s, id); return [r.x + r.width / 2, r.y + r.height / 2]; };
    const nearer = (s, out, p, q) => Math.hypot(...mid(s, out).map((v, i) => v - mid(s, p)[i])) < Math.hypot(...mid(s, out).map((v, i) => v - mid(s, q)[i])) - LINE;
    const s = startNested(ir(src(false)));
    assert.ok(nearer(s, 'esq', 'a', 'b') && nearer(s, 'dir', 'b', 'a'), 'a do lado de esq, b do lado de dir');
    const t = startNested(ir(src(true)));
    assert.ok(nearer(t, 'dir', 'a', 'b') && nearer(t, 'esq', 'b', 'a'), 'ligações trocadas: os lados também');
  });

  test('só no cold start: numa edição o conteúdo fica como estava', () => {
    const s = settle(startNested(ir(src(false))));
    const t = settle(startNested(ir(src(true)), { live: { seedPositions: s.seeds, sceneCenter: s.sceneCenter } }));
    assert.ok(cx(t, 'a') < cx(t, 'b'), 'a ordem de antes da edição se mantém');
  });
});

