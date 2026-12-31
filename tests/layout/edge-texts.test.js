// O texto da aresta é um corpo do motor (specs arestas e sobreposicao): afasta
// quem o cobriria e guarda lugar entre os dois nós da aresta. No desenho, ele
// desliza na linha (tests/routing/texts.test.js).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { adapter } from '../../src/layout/adapters/live/index.js';
import { buildCollisionResolver } from '../../src/layout/collision.js';
import { routeAll } from '../../src/routing/route-all.js';
import { edgeTextSize } from '../../src/dsl/text-metrics.js';
import { DEFAULT_CONFIG, parseConfig } from '../../src/dsl/config.js';
import { MODES } from '../../src/dsl/config-schema.js';
import { sampled } from '../../src/routing/finish.js';
import { pinnedIR, startPinned } from '../_util/session-pins.js';

const NODE_GAP = DEFAULT_CONFIG.collision.nodePad;

const route = (s, mode) => routeAll(s.ir, s, { config: parseConfig(`router: { mode: ${mode} }`).options, resolver: buildCollisionResolver(s.ir, { avoidAllNodes: true }) });

function run(src, opts = {}) {
  const ir = pinnedIR(src), s = startPinned(adapter.start, ir, opts);
  return Object.assign(settle(s), { ir });
}
function settle(s) {
  let n = 0;
  for (; !s.settled && n < 1500; n++) s.tick();
  assert.ok(s.settled, 'o motor para');
  return s;
}
const rectOf = (s, id) => s.positions.get(id) || s.containers.get(id);
const mid = (r) => [r.x + r.width / 2, r.y + r.height / 2];
const cover = (a, b) => Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.5;
const textOf = (s, label) => s.labels.get(s.ir.edges.find((e) => e.label === label).id);
// Nenhum nó cobre um texto, e nenhum texto cobre outro.
function assertLegible(s) {
  const texts = [...s.labels];
  assert.ok(texts.length > 0);
  for (const [id, t] of texts) for (const [n, r] of s.positions) assert.ok(!cover(t, r), `${id} coberto por ${n}`);
  texts.forEach(([id, t], i) => texts.slice(i + 1).forEach(([other, u]) => assert.ok(!cover(t, u), `${id} e ${other} se cobrem`)));
}

describe('texto de aresta como corpo', () => {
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

  test('sem vão que baste, os dois nós se afastam até o texto caber', () => {
    const label = 'um texto bem mais largo que a distância de repouso entre dois nós';
    const s = run(`connections:\n  - [a, b]\n? [a, b]\n: { label: "${label}" }\na: {}\nb: {}\n`);
    const [a, b] = ['a', 'b'].map((id) => rectOf(s, id)), t = textOf(s, label), size = edgeTextSize(label);
    assertLegible(s);
    const gapY = Math.max(a.y, b.y) - Math.min(a.y + a.height, b.y + b.height), gapX = Math.max(a.x, b.x) - Math.min(a.x + a.width, b.x + b.width);
    assert.ok(gapY >= size.height + 2 * NODE_GAP - 1 || gapX >= size.width + 2 * NODE_GAP - 1, `vão ${gapX} × ${gapY}`);
    assert.ok(t.width === size.width && t.height === size.height);
  });

  test('decisão com duas saídas: cada texto abaixo do losango e acima do seu nó', () => {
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
    assertLegible(s);
    for (const [label, id] of [['sim', 'a'], ['não', 'b']]) {
      const t = textOf(s, label), d = rectOf(s, 'd'), n = rectOf(s, id);
      assert.ok(t.y >= d.y + d.height && t.y + t.height <= n.y, `${label}: ${JSON.stringify([d, t, n])}`);
    }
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
    assert.equal(s.labels.size, 2);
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

  test('numa edição, o texto parte de onde estava', () => {
    const src = 'connections:\n  - [a, b]\n? [a, b]\n: { label: "oi" }\na: {}\nb: {}\n';
    const s = run(src);
    const again = adapter.start(pinnedIR(src), { live: { seedPositions: s.seeds, sceneCenter: s.sceneCenter, textSeeds: s.textSeeds } });
    const [x, y] = mid([...s.labels.values()][0]), [u, v] = mid([...again.labels.values()][0]);
    assert.ok(Math.hypot(u - x, v - y) < 1e-3);
  });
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
  test('entre um nó e o próprio container: ao lado do nó, à vista, e a caixa cresce', () => {
    const src = (label) => `connections:\n  - [a, c]\na: { parent: c }\nc: {}\n${label ? '? [a, c]\n: { label: enviar a confirmação }\n' : ''}`;
    const s = run(src(true)), re = route(s, 'manhattan').get(s.ir.edges[0].id), box = rectOf(s, 'c');
    assert.ok(!cover(re.text, rectOf(s, 'a')));
    assert.ok(re.text.x > box.x && re.text.y > box.y && re.text.x + re.text.width < box.x + box.width && re.text.y + re.text.height < box.y + box.height, 'dentro da caixa');
    assert.ok(box.width * box.height > rectOf(run(src(false)), 'c').width * rectOf(run(src(false)), 'c').height);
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

test('o vão ao lado do texto deixa a seta à vista, mesmo grossa e com pouca folga', () => {
  const gap = (attrs) => {
    const s = run(`connections:\n  - [a, b]\na: {}\nb: {}\n? [a, b]\n: { label: envia${attrs} }\n`, parseConfig('collision: { nodePad: 0.25 * line }').options), t = textOf(s, 'envia');
    return Math.min(...['a', 'b'].map((id) => { const r = rectOf(s, id); return Math.max(t.x - r.x - r.width, r.x - t.x - t.width, t.y - r.y - r.height, r.y - t.y - t.height); }));
  };
  assert.ok(gap(', thickness: 4') >= 32 - 0.5, `${gap(', thickness: 4')}`);
  assert.ok(gap(', thickness: 4, end: { style: none }') < 12, 'sem seta, vale a folga');
});

test('no laço, a seta grossa cabe entre o nó e o texto', () => {
  const s = run('connections:\n  - [a, a]\na: { size: [10 * line, 10 * line] }\n? [a, a]\n: { label: enviar a confirmação de novo, thickness: 4 }\n'), t = textOf(s, 'enviar a confirmação de novo'), r = rectOf(s, 'a');
  // a base da seta fica a 0,9 do tamanho dela, que é de 8 espessuras
  assert.ok(Math.max(r.y - t.y - t.height, t.y - r.y - r.height) >= 0.9 * 32, JSON.stringify([t, r]));
});
