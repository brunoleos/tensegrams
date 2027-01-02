// Os nós abrem espaço para a ponta que não cabe (specs pontas-de-aresta, containers e
// precedencia), pelo mesmo caminho do app: motor, rota, pedido, motor.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { desenhar } from '../../bench/desenhar.mjs';
import { adapter } from '../../src/layout/adapters/live/index.js';
import { MODES } from '../../src/dsl/config-schema.js';
import { conflictMessage } from '../../src/layout/conflicts.js';
import { LINE } from '../../src/dsl/line.js';

// Folga de 12 entre dois nós; com `thickness: 4`, os corpos têm 40 com seta e 8 sem.
const TIGHT = 'collision: { nodePad: 0.375 * line }\n', THICK = `${TIGHT}edge: { thickness: 4 }\n`;
const rect = (d, id) => d.nodes.find((n) => n.id === id).rect;
const gap = (d, a, b) => { const p = rect(d, a), q = rect(d, b); return Math.max(q.x - p.x - p.width, p.x - q.x - q.width, q.y - p.y - p.height, p.y - q.y - q.height); };
const near = (v, want, eps = 1) => assert.ok(Math.abs(v - want) <= eps, `${v} em vez de ${want}`);
const AB = 'connections:\n  - [a, b]\n';

describe('os dois nós da aresta', () => {
  test('afastam-se até a soma dos dois corpos, e só isso', () => near(gap(desenhar(AB, { config: THICK }), 'a', 'b'), 48));
  test('com textos puxando para um lado, o vão continua inteiro', () => {
    const d = desenhar('connections:\n  - [a, b]\n  - [b, c]\n  - [c, a]\n  - [a, d]\n  - [b, d]\n? [a, b]\n: { label: um texto que não cabe na linha }\n? [b, c]\n: { label: outro texto comprido }\n', { config: THICK });
    const ids = new Set(d.nodes.map((n) => n.id)), open = d.sessao.gaps.filter((g) => !g.side && !g.axis && ids.has(g.a) && ids.has(g.b));
    assert.ok(open.length > 1);
    for (const g of open) assert.ok(gap(d, g.a, g.b) >= g.gap - 0.2, `${g.a}–${g.b}: ${gap(d, g.a, g.b)} de ${g.gap}`);
  });
  test('com os corpos dentro da folga, ninguém se move por eles', () => {
    const d = desenhar(AB, { config: 'edge: { thickness: 1 }\n' });
    assert.deepEqual(d.sessao.gaps, []);
    assert.ok(gap(d, 'a', 'b') > 2 * 24 - 4);
  });
  test('a exceção de uma ponta afasta só os nós dela', () => {
    const d = desenhar('connections:\n  - [a, b]\n  - [c, d]\n? [a, b]\n: { end: { neck: 2 * arrow } }\n', { config: THICK });
    near(gap(d, 'a', 'b'), 32 + 64 + 8); near(gap(d, 'c', 'd'), 48);
  });
  test('sem desenho nas pontas, sobra o `neck` de cada uma', () => {
    near(gap(desenhar(AB, { config: `${THICK}endpoints: { end: { style: none } }\n` }), 'a', 'b'), 16);
    near(gap(desenhar(AB, { config: `${THICK}endpoints: { neck: 1 * arrow, end: { style: none } }\n` }), 'a', 'b'), 64);
  });
  test('os três modos dão os mesmos lugares', () => {
    const dsl = 'connections:\n  - [a, b]\n  - [b, c]\n  - [c, a]\n  - [a, d]\nd: { shape: diamond }\n';
    const [base, ...others] = MODES.map((mode) => desenhar(dsl, { config: `${THICK}router: { mode: ${mode} }\n` }).sessao);
    assert.ok(base.gaps.length > 0);
    for (const s of others) assert.deepEqual([...s.positions], [...base.positions]);
  });
  test('quem pode ficar por cima não se afasta', () => {
    const d = desenhar(`${AB}a: { overlap: [x] }\nb: { overlap: [x] }\n`, { config: THICK });
    assert.deepEqual(d.sessao.gaps, []);
  });
});

test('um terceiro nó sobre a ponta se afasta, quando ela não tem outro contato', () => {
  // `a` só recebe por cima, e uma região prende `b` ali, longe o bastante só para a folga
  const d = desenhar('connections:\n  - [c, a]\nregions:\n  alto: { shape: line, x: 0, anchor: a, k: rigid }\na: { endpoints: { snap: { angles: [0] } } }\nb: { region: alto }\nc: {}\n', { config: THICK });
  const q = rect(d, 'a'), body = d.rotas.get(d.edges[0].id).bodies.find((x) => x.node === 'a').at;
  for (const id of ['b', 'c']) { const r = rect(d, id); assert.ok(!body.some((p) => p.x > r.x + 2 && p.x < r.x + r.width - 2 && p.y > r.y + 2 && p.y < r.y + r.height - 2), `${id} sobre a ponta`); }
  near(Math.max(...body.map((p) => q.y - p.y)), 40);
});

test('o laço: o vizinho se afasta, e a dobra não entra na seta', () => {
  const d = desenhar('connections:\n  - [a, a]\n  - [a, b]\n  - [a, c]\n  - [a, d]\n  - [a, e]\n', { config: THICK });
  const r = d.rotas.get(d.edges.find((e) => e.source === e.target).id), p = r.points;
  assert.ok(Math.hypot(p.at(-1).x - p.at(-2).x, p.at(-1).y - p.at(-2).y) >= 40 - 1e-6, JSON.stringify(p));
  for (const { rect: q } of d.nodes.filter((n) => n.id !== 'a')) assert.ok(!p.some((v) => v.x > q.x && v.x < q.x + q.width && v.y > q.y && v.y < q.y + q.height));
});

describe('a parede do container', () => {
  const inner = (d, id) => { const c = rect(d, 'c'), r = rect(d, id); return { left: r.x - c.x, right: c.x + c.width - r.x - r.width, top: r.y - c.y - 24, bottom: c.y + c.height - r.y - r.height }; };
  test('a aresta que sai: ele cresce só do lado dela, e a seta fica dentro', () => {
    const d = desenhar('connections:\n  - [b, a]\na: { parent: c }\nc: { padding: 0.5 * line }\n', { config: THICK }), sides = Object.values(inner(d, 'a')).sort((p, q) => p - q);
    near(sides[3], 40); for (const s of sides.slice(0, 3)) near(s, 8);
  });
  test('entre um nó e o próprio container: as duas pontas cabem', () => {
    const d = desenhar('connections:\n  - [a, c]\na: { parent: c }\nc: { padding: 0.5 * line }\n', { config: THICK });
    // por cima, conta também o cabeçalho, de 24
    const { top, ...others } = inner(d, 'a');
    near(Math.max(top + 24, ...Object.values(others)), 48);
  });
});

test('o lugar da ponta vence uma região rígida, e a barra diz qual cedeu', () => {
  const d = desenhar(`regions:\n  perto: { shape: point, y: 4 * line, anchor: a, k: rigid }\n${AB}b: { region: perto }\n`, { config: THICK });
  near(gap(d, 'a', 'b'), 48);
  assert.match(d.sessao.conflicts().map(conflictMessage).join(), /região rígida perto não pôde valer/);
});

test('numa edição, o vão continua aberto enquanto a aresta existir', () => {
  const d = desenhar(AB, { config: THICK }), s = d.sessao;
  const again = (ir) => { const t = adapter.start(ir, { ...d.config, live: { ...d.config.live, seedPositions: s.seeds, sceneCenter: s.sceneCenter, gaps: s.gaps } }); while (!t.settled) t.tick(); return t; };
  const t = again(d.ir);
  assert.deepEqual(t.gaps, s.gaps);
  near(gap({ nodes: ['a', 'b'].map((id) => ({ id, rect: t.positions.get(id) })) }, 'a', 'b'), 48);
  assert.deepEqual(again({ ...d.ir, edges: [] }).gaps, []);
});

test('numa edição, também continua aberto o vão entre um nó e o texto de outra aresta', () => {
  const dsl = 'connections:\n  - [a, b]\n  - [c, a]\n? [a, b]\n: { label: um texto que não cabe na linha }\na: { parent: caixa }\nb: { parent: caixa }\nc: { parent: caixa }\n';
  const d = desenhar(dsl, { config: THICK }), s = d.sessao, [id] = s.labels.keys(), ask = { edge: d.edges.find((e) => e.id !== id).id, end: 'end', a: 'c', b: id, gap: 4 * LINE };
  assert.equal(s.room([ask]), true);
  const t = adapter.start(d.ir, { ...d.config, live: { ...d.config.live, seedPositions: s.seeds, textSeeds: s.textSeeds, sceneCenter: s.sceneCenter, gaps: s.gaps } });
  assert.ok(t.gaps.some((g) => g.b === id && g.gap === ask.gap), JSON.stringify(t.gaps));
});

test('aresta de fora para dentro de um container de `size` declarado: não pede, e a cena para', () => {
  // afastar os de dentro encolheria o conteúdo, e a seta, na escala de fora, pediria cada vez mais
  const d = desenhar('connections:\n  - [a, b]\n  - [a, c]\n  - [b, c]\na: {}\nb: { parent: caixa }\nc: { parent: caixa }\nd: { parent: caixa }\ncaixa: { size: [auto, 6 * line] }\n', { config: THICK });
  assert.ok(d.assentou && d.nodes.find((n) => n.id === 'b').scale < 0.9);
  for (const g of d.sessao.gaps) assert.ok(g.gap <= 48 + 1, JSON.stringify(g));
});

test('com um nó na mão da pessoa, ninguém abre espaço', () => {
  const d = desenhar(AB, { config: TIGHT }), { x, y } = rect(d, 'a'), ask = { edge: d.edges[0].id, end: 'end', a: 'a', b: 'b', gap: 5 * LINE };
  d.sessao.update({ drag: { id: 'a', x, y } });
  assert.equal(d.sessao.room([ask]), false);
  d.sessao.update({ release: 'a' });
  assert.equal(d.sessao.room([ask]), true);
  assert.equal(d.sessao.room([ask]), false, 'o mesmo vão não se pede duas vezes');
});
