// O texto da aresta (specs arestas e sobreposicao): fica na linha dela, e só quando não
// cabe ali vira um corpo do motor, entre os dois nós, que se afastam. O lugar dele na linha
// está em tests/routing/texts.test.js.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { adapter } from '../../src/layout/adapters/live/index.js';
import { buildCollisionResolver } from '../../src/layout/collision.js';
import { routeAll } from '../../src/routing/route-all.js';
import { edgeTextSize } from '../../src/dsl/text-metrics.js';
import { DEFAULT_CONFIG, parseConfig, withDefaults } from '../../src/dsl/config.js';
import { MODES } from '../../src/dsl/config-schema.js';
import { LINE } from '../../src/dsl/line.js';
import { sampled } from '../../src/routing/finish.js';
import { asksForRoom } from '../../src/layout/room.js';
import { assentar, desenhar } from '../../bench/desenhar.mjs';
import { CONJUNTOS } from '../../bench/dsl/conjuntos.mjs';
import { conferir } from '../../bench/dsl/regras.mjs';
import { pinnedIR, startPinned } from '../_util/session-pins.js';

const NODE_GAP = DEFAULT_CONFIG.collision.nodePad;

const route = (s, mode) => routeAll(s.ir, s, { config: parseConfig(`router: { mode: ${mode} }`).options, resolver: buildCollisionResolver(s.ir, { avoidAllNodes: true }) });

function run(src, opts = {}) {
  const ir = pinnedIR(src), s = startPinned(adapter.start, ir, opts);
  assentar(ir, withDefaults(opts), s);
  assert.ok(s.settled, 'o motor para');
  return Object.assign(s, { ir });
}
const rectOf = (s, id) => s.positions.get(id) || s.containers.get(id);
const mid = (r) => [r.x + r.width / 2, r.y + r.height / 2];
const cover = (a, b) => Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.5;
const idOf = (s, label) => s.ir.edges.find((e) => e.label === label).id;
const textOf = (s, label) => route(s, 'manhattan').get(idOf(s, label)).text;
const hasBody = (s, label) => s.labels.has(idOf(s, label));
// Nenhum nó cobre um texto, e nenhum texto cobre outro.
function assertLegible(s) {
  const texts = [...route(s, 'manhattan')].filter(([, re]) => re.text).map(([id, re]) => [id, re.text]);
  assert.ok(texts.length > 0);
  for (const [id, t] of texts) for (const [n, r] of s.positions) assert.ok(!cover(t, r), `${id} coberto por ${n}`);
  texts.forEach(([id, t], i) => texts.slice(i + 1).forEach(([other, u]) => assert.ok(!cover(t, u), `${id} e ${other} se cobrem`)));
}

describe('o texto tem um lugar só', () => {
  test('um nó livre que começa sobre o texto sai de cima dele', () => {
    const s = run(`
connections:
  - [a, b]
? [a, b]
: { label: "um texto de tamanho médio" }
a: {}   # @0,0
b: {}   # @0,300
c: {}
`, { live: { seedPositions: new Map([['c', { x: -72, y: 126, width: 144, height: 48 }]]) } });
    assertLegible(s);
  });

  const ROW = 'regions:\n  fila: { shape: line, y: 0, anchor: members, k: rigid, order: x }\n';
  const pair = (label) => `${ROW}connections:\n  - [a, b]\n? [a, b]\n: { label: "${label}" }\na: { region: fila, order: 1 }\nb: { region: fila, order: 2 }\n`;
  const apart = (s) => rectOf(s, 'b').x - rectOf(s, 'a').x - rectOf(s, 'a').width;

  test('o texto que cabe na linha não afasta nó nenhum', () => {
    const s = run(pair('oi'));
    assert.equal(hasBody(s, 'oi'), false);
    assert.ok(Math.abs(apart(s) - 2 * NODE_GAP) < 1, `${apart(s)}`);
    assertLegible(s);
  });

  test('sem lugar na linha, os dois nós se afastam até ele caber, e a linha passa por ele', () => {
    const label = 'um texto bem mais largo que a folga entre dois nós', s = run(pair(label)), size = edgeTextSize(label), t = textOf(s, label);
    assertLegible(s);
    assert.ok(apart(s) >= size.width + 2 * NODE_GAP - 1, `vão ${apart(s)}`);
    assert.ok(t.width === size.width && t.height === size.height);
    assert.deepEqual(t, s.labels.get(idOf(s, label)), 'o texto está no seu colisor');
    const { points } = route(s, 'manhattan').get(idOf(s, label));
    assert.ok(points.length === 2 && points.every((p) => Math.abs(p.y - mid(t)[1]) < 1), `a linha é reta: ${JSON.stringify(points)}`);
  });

  test('em cada nó, um texto pede espaço por vez, o de linha mais curta primeiro', () => {
    const ir = { edges: [{ id: 'longa', source: 'a', target: 'b' }, { id: 'curta', source: 'b', target: 'c' }, { id: 'solta', source: 'd', target: 'e' }, { id: 'cabe', source: 'f', target: 'g' }] };
    const routes = new Map([['longa', { homeless: 90 }], ['curta', { homeless: 30 }], ['solta', { homeless: 200 }], ['cabe', {}]]);
    assert.deepEqual(asksForRoom(ir, routes), [{ text: 'curta' }, { text: 'solta' }]);
    assert.deepEqual(asksForRoom(ir, new Map([['cabe', {}]])), []);
  });

  test('quem está com um nó na mão não vê os outros se afastarem', () => {
    const label = 'um texto bem mais largo que a folga entre dois nós', ir = pinnedIR(pair(label)), s = adapter.start(ir, {}), id = ir.edges[0].id;
    while (!s.settled) s.tick();
    const { x, y } = s.positions.get('a');
    s.update({ drag: { id: 'a', x, y } });
    assert.equal(s.room([{ text: id }]), false);
    s.update({ release: 'a' });
    assert.equal(s.room([{ text: id }]), true);
    assert.equal(s.room([{ text: id }]), false, 'um pedido só');
  });

  test('duas arestas entre o mesmo par: os dois textos à vista, sem se tocar', () => {
    const s = run(`
connections:
  - [a, b, 1]
  - [b, a, 2]
? [a, b, 1]
: { label: "vai com um texto longo" }
? [a, b, 2]
: { label: "volta com outro texto" }
a: {}
b: {}
`);
    assertLegible(s);
  });

  test('laço com texto: junto ao arco, do lado de fora, e ninguém o cobre', () => {
    const s = run(`
connections:
  - [a, a]
  - [a, b]
  - [a, c]
? [a, a]
: { label: "repete" }
a: {}
b: {}
c: {}
`);
    assertLegible(s);
    const t = textOf(s, 'repete'), [x, y] = mid(t), a = rectOf(s, 'a');
    const points = route(s, 'manhattan').get(s.ir.edges.find((e) => e.label === 'repete').id).points;
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    assert.ok(!cover(t, a));
    assert.ok(x >= Math.min(...xs) - 1 && x <= Math.max(...xs) + 1 && y >= Math.min(...ys) - 1 && y <= Math.max(...ys) + 1, 'o texto está no arco');
  });

  test('o texto acompanha a aresta durante o arrasto, com os outros nós parados', () => {
    const s = run('connections:\n  - [a, b]\n? [a, b]\n: { label: "oi" }\na: {}\nb: {}\n');
    const b = { ...rectOf(s, 'b') };
    for (let i = 0; i < 40; i++) { s.update({ drag: { id: 'a', x: b.x, y: b.y - 600 } }); s.tick(); }
    assert.deepEqual(mid(rectOf(s, 'b')), mid(b));
    const [, y] = mid(textOf(s, 'oi'));
    assert.ok(y > b.y - 600 && y < b.y, `texto em ${y - b.y}`);
  });

  test('dentro de um container, o texto está na escala do conteúdo', () => {
    const s = run(`
connections:
  - [a, b]
? [a, b]
: { label: "dentro" }
c: { size: [10 * line, 8 * line] }
a: { parent: c }
b: { parent: c }
`);
    const k = s.scales.get('a'), t = textOf(s, 'dentro'), size = edgeTextSize('dentro');
    assert.ok(k < 1);
    assert.ok(Math.abs(t.width - size.width * k) < 1e-3 && Math.abs(t.height - size.height * k) < 1e-3);
    assertLegible(s);
  });

  test('o texto anda com os seus dois nós: a linha não faz degrau até ele', () => {
    // o centro da cena sobe, e leva o par que já tinha o texto
    const label = 'um texto bem mais largo que a folga', ir = pinnedIR(pair(label)), s = adapter.start(ir, {});
    while (!s.settled) s.tick();
    assert.ok(s.room([{ text: ir.edges[0].id }]));
    while (!s.settled) s.tick();
    const t0 = mid(s.labels.get(ir.edges[0].id)), a0 = mid(s.positions.get('a')), b0 = mid(s.positions.get('b'));
    const again = adapter.start(ir, { live: { seedPositions: new Map([...s.seeds].map(([id, r]) => [id, r])), sceneCenter: new Map([...s.sceneCenter].map(([k, [x, y]]) => [k, [x, y - 20 * LINE]])), textSeeds: s.textSeeds } });
    for (let n = 0; n < 30; n++) again.tick();
    const t1 = mid(again.labels.get(ir.edges[0].id)), a1 = mid(again.positions.get('a')), b1 = mid(again.positions.get('b'));
    assert.ok(Math.abs(a1[1] - a0[1]) > 0.5, 'o par andou');
    assert.ok(Math.abs((t1[1] - t0[1]) - (a1[1] + b1[1] - a0[1] - b0[1]) / 2) < 0.05, JSON.stringify([t0, t1, a0, a1]));
  });

  test('numa edição, o espaço continua aberto, e o texto parte de onde estava', () => {
    const label = 'um texto bem mais largo que a folga entre dois nós', s = run(pair(label));
    const again = adapter.start(pinnedIR(pair(label)), { live: { seedPositions: s.seeds, sceneCenter: s.sceneCenter, textSeeds: s.textSeeds } });
    const [x, y] = mid([...s.labels.values()][0]), [u, v] = mid([...again.labels.values()][0]);
    assert.ok(Math.hypot(u - x, v - y) < 1e-3);
  });
});

test('trocar o modo da linha não move nó: quem pede espaço sai da rota de medida', () => {
  const reais = new Map(CONJUNTOS.reais().map((s) => [s.id, s.dsl]));
  for (const id of ['estados-1', 'E4', 'arquitetura-4']) {
    const [base, ...others] = MODES.map((mode) => desenhar(reais.get(id), { config: `router: { mode: ${mode} }` }).sessao);
    assert.ok(base.labels.size + base.gaps.length > 1, `${id}: alguém pede espaço`);
    for (const s of others) assert.deepEqual([...s.positions], [...base.positions], id);
  }
});

test('a camada de sobreposição não vale para o texto: os dois nós se separam, com aviso', () => {
  const src = (label) => `regions:\n  r: { shape: point, anchor: { node: c }, k: rigid }\nconnections:\n  - [a, b]\nc: { overlap: [x] }\na: { overlap: [x], region: r }\nb: { overlap: [x], region: r }\n${label}`;
  const bare = run(src('')), s = run(src('? [a, b]\n: { label: texto }\n'));
  assert.ok(cover(rectOf(bare, 'a'), rectOf(bare, 'b')) && !bare.conflicts().length, 'sem texto, um fica sobre o outro');
  assertLegible(s);
  assert.ok(s.conflicts().length > 0, 'a região não vale, e o aviso diz');
});

describe('decisão com duas saídas, no desenho', () => {
  test('cada texto fica sobre a sua linha, e um não encosta no outro', () => {
    const s = run(`
regions:
  fluxo: { shape: line, x: 0, anchor: members, k: 1, order: y }
connections:
  - [d, a]
  - [d, b]
d: { label: "Decide?", shape: diamond, region: fluxo, order: 1 }
a: { region: fluxo, order: 2 }
b: { region: fluxo, order: 2 }
? [d, a]
: { label: "sim" }
? [d, b]
: { label: "não" }
`);
    const [p, q] = [...route(s, 'manhattan').values()];
    assert.equal(cover(p.text, q.text), false);
    for (const re of [p, q]) {
      const [x, y] = mid(re.text);
      assert.ok(re.points.slice(1).some((b, i) => { const a = re.points[i]; return x >= Math.min(a.x, b.x) - 0.5 && x <= Math.max(a.x, b.x) + 0.5 && y >= Math.min(a.y, b.y) - 0.5 && y <= Math.max(a.y, b.y) + 0.5; }), JSON.stringify([re.text, re.points]));
    }
  });
});

describe('a aresta passa pelo seu texto', () => {
  // A linha desenhada passa pelo miolo do texto (a metade central da caixa)?
  const through = (points, t) => points.slice(1).some((q, i) => {
    for (let k = 0; k <= 40; k++) {
      const x = points[i].x + ((q.x - points[i].x) * k) / 40, y = points[i].y + ((q.y - points[i].y) * k) / 40;
      if (Math.abs(x - mid(t)[0]) <= t.width / 4 + 1e-6 && Math.abs(y - mid(t)[1]) <= t.height / 4 + 1e-6) return true;
    }
    return false;
  });
  const src = `
connections:
  - [a, b]
  - [b, c]
  - [c, a]
  - [a, d]
  - [d, b]
? [a, b]
: { label: "um" }
? [b, c]
: { label: "o segundo texto" }
? [c, a]
: { label: "três" }
? [d, b]
: { label: "o quarto texto" }
a: {}
b: {}
c: {}
d: { shape: diamond, label: "D" }
`;
  for (const id of MODES) {
    test(`modo ${id}`, () => {
      const s = run(src), routed = route(s, id);
      for (const e of s.ir.edges) {
        if (!e.label) continue;
        const re = routed.get(e.id), t = re.text;
        const line = re.curve ? sampled(re.points[0], re.curve, 32) : re.points;
        assert.ok(through(line, t), `${e.label}: ${JSON.stringify([re.points, t])}`);
      }
    });
  }

  test('com um nó no caminho, desvia e continua passando pelo texto', () => {
    const s = run(`
connections:
  - [a, b]
? [a, b]
: { label: "texto" }
a: {}   # @0,0
m: {}   # @0,150
b: {}   # @0,400
`);
    const [e] = s.ir.edges, { points, text } = route(s, 'manhattan').get(e.id), m = rectOf(s, 'm');
    assert.ok(through(points, text), JSON.stringify(points));
    for (let i = 1; i < points.length; i++) {
      const [p, q] = [points[i - 1], points[i]];
      const box = { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), width: Math.abs(p.x - q.x) || 1, height: Math.abs(p.y - q.y) || 1 };
      assert.ok(!cover(box, m), JSON.stringify(points));
    }
  });
});

describe('texto preso a um nó só', () => {
  test('entre um nó e o próprio container: à vista, dentro da caixa', () => {
    const s = run('connections:\n  - [a, c]\na: { parent: c }\nc: {}\n? [a, c]\n: { label: enviar a confirmação }\n'), re = route(s, 'manhattan').get(s.ir.edges[0].id), box = rectOf(s, 'c');
    assert.ok(!cover(re.text, rectOf(s, 'a')));
    assert.ok(re.text.x > box.x && re.text.y > box.y && re.text.x + re.text.width < box.x + box.width && re.text.y + re.text.height < box.y + box.height, 'dentro da caixa');
  });
  test('entre ele e a parede ainda cabe a seta, também sem folga interna', () => {
    const d = desenhar('connections:\n  - [a, c]\na: { parent: c }\nc: { padding: 0 }\n? [a, c]\n: { label: sim, thickness: 4 }\n');
    assert.equal(d.sessao.labels.size, 1);
    assert.deepEqual(conferir(d), []);
  });
  test('seis laços com texto: cada texto na sua linha, e nenhum sobre outro', () => {
    const s = run(`connections:\n${[1, 2, 3, 4, 5, 6].map((i) => `  - [a, a, ${i}]`).join('\n')}\n${[1, 2, 3, 4, 5, 6].map((i) => `? [a, a, ${i}]\n: { label: laço ${i} }`).join('\n')}\n`);
    assertLegible(s);
    for (const [id, re] of route(s, 'manhattan')) {
      const t = re.text, [x, y] = mid(t);
      assert.ok(re.points.slice(1).some((q, i) => { const p = re.points[i]; return Math.abs((q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x)) < 40 * Math.hypot(q.x - p.x, q.y - p.y) / 10 && x > Math.min(p.x, q.x) - t.width / 2 && x < Math.max(p.x, q.x) + t.width / 2 && y > Math.min(p.y, q.y) - t.height / 2 && y < Math.max(p.y, q.y) + t.height / 2; }), `${id}: ${JSON.stringify([t, re.points])}`);
    }
  });
});

test('o vão ao lado do texto deixa a ponta à vista, mesmo grossa e com pouca folga', () => {
  const gaps = (attrs) => {
    const s = run(`connections:\n  - [a, b]\na: {}\nb: {}\n? [a, b]\n: { label: envia${attrs} }\n`, parseConfig('collision: { nodePad: 0.25 * line }').options), t = textOf(s, 'envia');
    return ['a', 'b'].map((id) => { const r = rectOf(s, id); return Math.max(t.x - r.x - r.width, r.x - t.x - t.width, t.y - r.y - r.height, r.y - t.y - t.height); });
  };
  // cada lado guarda a ponta dele: 32 da seta e 8 de linha no fim, e a folga do texto, de 1; no
  // começo, sem seta, vale a folga
  const [start, end] = gaps(', thickness: 4');
  assert.ok(end >= 41 - 0.5 && start < 12, `${start} ${end}`);
  assert.ok(gaps(', thickness: 4, end: { style: none }').every((g) => g < 12), 'sem seta, vale a folga');
});

test('no laço, a seta grossa cabe entre o nó e o texto', () => {
  const s = run('connections:\n  - [a, a]\na: { size: [10 * line, 10 * line] }\n? [a, a]\n: { label: enviar a confirmação de novo, thickness: 4 }\n'), t = textOf(s, 'enviar a confirmação de novo'), r = rectOf(s, 'a');
  // a base da seta fica a 0,9 do tamanho dela, que é de 8 espessuras
  assert.ok(Math.max(r.y - t.y - t.height, t.y - r.y - r.height) >= 0.9 * 32, JSON.stringify([t, r]));
});
