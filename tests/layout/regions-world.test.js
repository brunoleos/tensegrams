// Regiões no motor inteiro (compile-world): spec regioes.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { startLayoutV2 } from '../../src/layout/compile-world.js';
import { LINE } from '../../src/dsl/text-metrics.js';
import { NODE_MIN } from '../_util/config.js';
import { withRoom } from '../_util/room.js';

const run = (src, opts = {}) => {
  const ir = buildIR(parse(src)), s = startLayoutV2(ir, withRoom(ir, opts));
  let ended = false;
  s.on('end', () => { ended = true; });
  for (let t = 0; !ended && t < 3000; t++) s.tick();
  return s;
};
const center = (s, id) => { const r = s.positions.get(id); return [r.x + r.width / 2, r.y + r.height / 2]; };
// Vértices em linhas de texto → texto da DSL (P8).
const inLines = (pts) => `[${pts.map(([x, y]) => `[${x} * line, ${y} * line]`).join(', ')}]`;

describe('ordem (6.5)', () => {
  // Declarados fora de ordem no YAML e ligados em estrela: o motor os
  // deixa na ordem do `order` ao longo do eixo, na reta rígida.
  const SRC = `
regions:
  nivel: { shape: line, y: 0, anchor: members, k: rigid, order: x }
connections:
  - [c, a]
  - [c, b]
  - [c, d]
c: { region: nivel, order: 3 }
a: { region: nivel, order: 1 }
d: { region: nivel, order: 4 }
b: { region: nivel, order: 2 }
`;
  test('na reta, na ordem declarada, sem sobreposição no eixo', () => {
    const s = run(SRC);
    const xs = ['a', 'b', 'c', 'd'].map((id) => center(s, id));
    for (const [, y] of xs) assert.ok(Math.abs(y - xs[0][1]) < 1e-3, `fora da reta: y=${y} (a em ${xs[0][1]})`);
    for (let i = 0; i + 1 < xs.length; i++) {
      assert.ok(xs[i + 1][0] - xs[i][0] >= 140 + 24 - 0.5, `ordem/separação ${i}: ${xs[i][0]} → ${xs[i + 1][0]}`);
    }
  });
  test('nascem já na ordem (cold start), antes de qualquer passo', () => {
    const s = startLayoutV2(buildIR(parse(SRC)), {});
    const xs = ['a', 'b', 'c', 'd'].map((id) => center(s, id)[0]);
    for (let i = 0; i + 1 < xs.length; i++) assert.ok(xs[i] <= xs[i + 1], JSON.stringify(xs));
  });
  test('arrastar um nó para o outro lado não inverte a ordem', () => {
    const s = run(SRC, { live: { interactionMode: 'flow' } });
    const [cx] = center(s, 'c');
    const ay = s.positions.get('a').y;
    for (let i = 0; i < 60; i++) { s.update({ drag: { id: 'a', x: cx + 400, y: ay } }); s.tick(); }
    s.update({ release: 'a' });
    for (let i = 0; i < 600; i++) s.tick();
    const order = ['a', 'b', 'c', 'd'].map((id) => center(s, id)[0]);
    for (let i = 0; i + 1 < order.length; i++) assert.ok(order[i] < order[i + 1], JSON.stringify(order));
  });
});

describe('anel rígido ancorado num nó (spec regioes)', () => {
  const SRC = `
regions:
  anel: { shape: ring, r: [12.5 * line, 15 * line], anchor: hub, k: rigid }
connections:
  - [hub, a]
  - [hub, b]
hub: { label: Hub }
a: { region: anel }
b: { region: anel }
`;
  const dist = (s, id) => { const [hx, hy] = center(s, 'hub'), [x, y] = center(s, id); return Math.hypot(x - hx, y - hy); };
  test('os membros ficam na faixa do anel em volta do hub', () => {
    const s = run(SRC);
    for (const id of ['a', 'b']) { const d = dist(s, id); assert.ok(d >= 200 - 1e-3 && d <= 240 + 1e-3, `${id} a ${d}`); }
  });
  test('arrastar o hub leva o anel junto', () => {
    const s = run(SRC, { live: { interactionMode: 'flow' } });
    for (let i = 0; i < 40; i++) { s.update({ drag: { id: 'hub', x: 900, y: 700 } }); s.tick(); }
    for (const id of ['a', 'b']) { const d = dist(s, id); assert.ok(d >= 200 - 1e-3 && d <= 240 + 1e-3, `${id} a ${d} do hub arrastado`); } // float32 longe da origem
  });
});

describe('deslocamento a partir de um nó (P7)', () => {
  test('pontos presos ao mesmo nó valem como declarados, sem se ampliar', () => {
    // Com a âncora no centro de todos os nós (que inclui os próprios nós
    // posicionados), x 0 e x 19 linhas saíam a 38 linhas um do outro.
    const s = run(`
regions:
  p: { shape: point, x: 0, y: 12.5 * line, anchor: o, k: rigid }
  q: { shape: point, x: 19 * line, y: 19 * line, anchor: o, k: rigid }
connections:
  - [a, b]
a: { region: p }
b: { region: q }
o: {}
`);
    const [ax, ay] = center(s, 'a'), [bx, by] = center(s, 'b'), [ox, oy] = center(s, 'o');
    assert.ok(Math.abs(ax - ox) < 1 && Math.abs(ay - oy - 12.5 * LINE) < 1, `a em (${ax - ox}, ${ay - oy}) de o`);
    assert.ok(Math.abs(bx - ox - 19 * LINE) < 1 && Math.abs(by - oy - 19 * LINE) < 1, `b em (${bx - ox}, ${by - oy}) de o`);
  });
});

describe('repelir com targets: all', () => {
  test('área proibida rígida presa a um nó: nenhum centro de nó fica dentro dela', () => {
    const s = run(`
regions:
  proibida: { shape: rect, w: 19 * line, h: 19 * line, y: -25 * line, anchor: o, effect: repel, targets: all, k: rigid, reach: 0 }
connections:
  - [a, b]
  - [b, c]
  - [c, o]
a: {}
b: {}
c: {}
o: {}
`);
    // A área (19 × 19 linhas) fica 25 linhas acima de o, que não está nela.
    const cs = ['a', 'b', 'c'].map((id) => center(s, id));
    const [ox, oy] = center(s, 'o'), mx = ox, my = oy - 25 * LINE, half = 9.5 * LINE;
    for (const [x, y] of cs) {
      assert.ok(!(Math.abs(x - mx) < half - 0.5 && Math.abs(y - my) < half - 0.5), `nó em (${x - mx}, ${y - my}) do centro`);
    }
  });
  test('com força: empurra para longe da âncora contra o atrator central', () => {
    const near = (k) => {
      const s = run(`
regions:
  r: { shape: point, effect: repel, k: ${k}, reach: 25 * line, anchor: hub, targets: all }
hub: {}
a: {}
`);
      const [hx, hy] = center(s, 'hub'), [x, y] = center(s, 'a');
      return Math.hypot(x - hx, y - hy);
    };
    assert.ok(near(6) > near(0) + 1.5 * LINE, `k 6: ${near(6)}; k 0: ${near(0)}`);
  });
});

describe('atrator central no perfil linear limitado', () => {
  test('dois nós a 6000 de distância se aproximam (a força satura, não some)', () => {
    const seeds = new Map([['a', { x: 6000, y: 0, width: 140, height: 48 }], ['b', { x: 0, y: 0, width: 140, height: 48 }]]);
    const s = run(`a: {}\nb: {}\n`, { live: { seedPositions: seeds, seedAlpha: 1 } });
    const [ax, ay] = center(s, 'a'), [bx, by] = center(s, 'b');
    assert.ok(Math.hypot(ax - bx, ay - by) < 2000, `terminaram a ${Math.hypot(ax - bx, ay - by).toFixed(0)}`);
  });
});

describe('regiões, âncoras e nós fixados na sessão', () => {
  const pinAt = (id, cx, cy) => ({ live: { userPins: new Map([[id, { x: cx - NODE_MIN.width / 2, y: cy - NODE_MIN.height / 2 }]]) } });
  test('a região não age sobre o próprio nó que a ancora (senão ele foge dela)', () => {
    const s = run(`
regions:
  r: { shape: point, effect: repel, k: 8, reach: 19 * line, anchor: hub, targets: all }
connections:
  - [hub, a]
hub: {}
a: {}
`, pinAt('a', 0, 0));
    // Só `a` está fixo: se a região agisse sobre o hub, ele seria empurrado
    // para sempre para longe de si mesmo. Fica a uma distância finita de a.
    const [x, y] = center(s, 'hub');
    assert.ok(Math.hypot(x, y) < 600, `hub fugiu para ${x.toFixed(0)}, ${y.toFixed(0)}`);
  });
  test('fixar vence a regra rígida: o nó fixado na sessão não é movido', () => {
    const s = run(`
regions:
  linha: { shape: line, y: 19 * line, anchor: b, k: rigid }
connections:
  - [a, b]
a: { region: linha }
b: {}
c: { region: linha }
`, pinAt('a', 0, 0));
    const [x, y] = center(s, 'a');
    assert.ok(Math.abs(x) < 1e-6 && Math.abs(y) < 1e-6, `a foi para ${x}, ${y}`);
    // c (livre) cumpre a regra: fica 19 linhas abaixo de b.
    assert.ok(Math.abs(center(s, 'c')[1] - center(s, 'b')[1] - 19 * LINE) < 1e-3);
  });
  test('ponto rígido ancorado num nó: posição relativa exata, e a cena não desliza', () => {
    const s = run(`
connections:
  - [hub, m]
hub: {}
m: { region: { shape: point, x: 12.5 * line, anchor: hub, k: rigid } }
n: {}
`);
    const [hx, hy] = center(s, 'hub'), [mx, my] = center(s, 'm');
    assert.ok(Math.abs(mx - hx - 200) < 1e-3 && Math.abs(my - hy) < 1e-3, `m a (${mx - hx}, ${my - hy}) do hub`);
    // Assentou pelo critério de repouso, bem antes de o alpha acabar.
    assert.ok(s.maxSpeed < 0.1, `ainda se move a ${s.maxSpeed}`);
    // m é puxado para o centro e a regra rígida absorve o puxão; sem um
    // alvo parado para o atrator central, o par deslizaria sem parar.
    const before = center(s, 'hub');
    for (let i = 0; i < 400; i++) s.tick();
    const after = center(s, 'hub');
    assert.ok(Math.hypot(after[0] - before[0], after[1] - before[1]) < 10, 'a cena deslizou');
  });
  test('âncora em outra região: o nível 2 fica 160 abaixo do nível 1', () => {
    const s = run(`
regions:
  n1: { shape: line, y: 0, anchor: members, k: rigid }
  n2: { shape: line, y: 10 * line, anchor: { region: n1 }, k: rigid }
connections:
  - [a, c]
  - [b, d]
a: { region: n1 }
b: { region: n1 }
c: { region: n2 }
d: { region: n2 }
`);
    const y = (id) => center(s, id)[1];
    assert.ok(Math.abs(y('a') - y('b')) < 1e-3);
    assert.ok(Math.abs(y('c') - y('a') - 160) < 1e-3 && Math.abs(y('d') - y('a') - 160) < 1e-3, `${y('c') - y('a')}, ${y('d') - y('a')}`);
  });
  test('âncora em outra região: apoia-se no ponto de referência dela', () => {
    const s = run(`
regions:
  n1: { shape: line, y: 6 * line, anchor: hub, k: rigid }
  n2: { shape: line, y: 4 * line, anchor: { region: n1 }, k: rigid }
hub: {}
a: { region: n1 }
c: { region: n2 }
`);
    const y = (id) => center(s, id)[1];
    assert.ok(Math.abs(y('a') - y('hub') - 6 * LINE) < 1e-3, `a a ${y('a') - y('hub')}`);
    assert.ok(Math.abs(y('c') - y('hub') - 10 * LINE) < 1e-3, `c a ${y('c') - y('hub')}`);
  });
});

describe('regra rígida: ação e reação com a âncora', () => {
  // Um nó grande espremido entre a âncora e um nó preso rigidamente a ela
  // (não cabe: precisa de 15 linhas e a reta fica a 9,5). Sem reação na âncora, o
  // nó preso empurra o grande, o grande empurra a âncora e a regra repõe o
  // nó preso de graça: o conjunto se autopropulsiona e a cena foge.
  const SRC = `
regions:
  baixo: { shape: line, y: 9.5 * line, anchor: hub, k: rigid }
hub: {}
e: { region: baixo }
grande: { size: [12.5 * line, 10 * line] }
`;
  const jam = () => new Map([
    ['hub', { x: -70, y: -24, width: 140, height: 48 }],
    ['grande', { x: -100, y: -5, width: 200, height: 160 }],
    ['e', { x: -70, y: 126, width: 140, height: 48 }],
  ]);
  const start = () => startLayoutV2(buildIR(parse(SRC)), { live: { seedPositions: jam(), seedAlpha: 1 } });

  test('conjunto espremido não foge: o centro da cena fica onde estava', () => {
    const s = start();
    const mid = () => ['hub', 'e', 'grande'].reduce((a, id) => { const c = center(s, id); return [a[0] + c[0] / 3, a[1] + c[1] / 3]; }, [0, 0]);
    const m0 = mid();
    for (let t = 0; t < 1500; t++) s.tick();
    const m1 = mid();
    assert.ok(Math.hypot(m1[0] - m0[0], m1[1] - m0[1]) < 150, `a cena andou ${Math.hypot(m1[0] - m0[0], m1[1] - m0[1])}`);
    // e a regra continua valendo
    assert.ok(Math.abs(center(s, 'e')[1] - center(s, 'hub')[1] - 9.5 * LINE) < 1e-3);
  });

  test('a correção é repartida: nó e âncora andam em sentidos opostos (pesos iguais, metade cada)', () => {
    const s = startLayoutV2(buildIR(parse(`
regions:
  baixo: { shape: line, y: 6 * line, anchor: hub, k: rigid }
hub: {}
e: { region: baixo }
`)), { live: { seedPositions: new Map([
      ['hub', { x: -70, y: -24, width: 140, height: 48 }],
      ['e', { x: 200, y: 276, width: 140, height: 48 }],   // centro 300 abaixo: sobram 300 − 6 linhas
    ]), seedAlpha: 0, warmKick: 0, center: 0 } });
    s.tick();
    const half = (300 - 6 * LINE) / 2;
    assert.ok(Math.abs(center(s, 'hub')[1] - half) < 1e-6, `hub em ${center(s, 'hub')[1]}`);
    assert.ok(Math.abs(center(s, 'e')[1] - (300 - half)) < 1e-6, `e em ${center(s, 'e')[1]}`);
  });

  test('âncora com weight 1 não recua: o nó faz a correção inteira', () => {
    const s = startLayoutV2(buildIR(parse(`
regions:
  baixo: { shape: line, y: 6 * line, anchor: hub, k: rigid }
hub: { weight: 1 }
e: { region: baixo, weight: 0 }
`)), { live: { seedPositions: new Map([
      ['hub', { x: -70, y: -24, width: 140, height: 48 }],
      ['e', { x: 200, y: 276, width: 140, height: 48 }],
    ]), seedAlpha: 0, warmKick: 0, center: 0 } });
    s.tick();
    assert.ok(Math.abs(center(s, 'hub')[1]) < 1e-6, `hub em ${center(s, 'hub')[1]}`);
    assert.ok(Math.abs(center(s, 'e')[1] - 6 * LINE) < 1e-6, `e em ${center(s, 'e')[1]}`);
  });

  test('âncora arrastada não recua: o nó preso a acompanha por inteiro', () => {
    const s = run(`
regions:
  baixo: { shape: line, y: 6 * line, anchor: hub, k: rigid }
hub: {}
e: { region: baixo }
`, { live: { interactionMode: 'flow' } }); // no modo padrão (frozen) os outros nós ficam parados durante o arrasto
    const h = { ...s.positions.get('hub') };
    s.update({ drag: { id: 'hub', x: h.x + 300, y: h.y + 200 } });
    s.tick();
    assert.ok(Math.abs(center(s, 'hub')[1] - (h.y + 200 + h.height / 2)) < 1e-6);
    assert.ok(Math.abs(center(s, 'e')[1] - center(s, 'hub')[1] - 6 * LINE) < 1e-6);
    s.update({ release: 'hub' });
  });

  test('âncora `members`: alinhar não desloca o centro do grupo', () => {
    const s = startLayoutV2(buildIR(parse(`
regions:
  linha: { shape: line, y: 0, anchor: members, k: rigid }
a: { region: linha }
b: { region: linha }
c: { region: linha }
`)), { live: { seedPositions: new Map([
      ['a', { x: -300, y: -124, width: 140, height: 48 }],
      ['b', { x: 0, y: 176, width: 140, height: 48 }],
      ['c', { x: 300, y: -24, width: 140, height: 48 }],
    ]), seedAlpha: 0, warmKick: 0, center: 0 } });
    s.tick();
    const ys = ['a', 'b', 'c'].map((id) => center(s, id)[1]);
    assert.ok(Math.abs(ys[0] - ys[1]) < 1e-3 && Math.abs(ys[1] - ys[2]) < 1e-3, `desalinhados: ${ys}`);
    assert.ok(Math.abs((ys[0] + ys[1] + ys[2]) / 3 - 33.333333) < 1e-2, `centro em ${(ys[0] + ys[1] + ys[2]) / 3}`);
  });
});

describe('polígono no motor', () => {
  const inPoly = (pts, x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[j], [bx, by] = pts[i];
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside;
  };
  test('rígido de atrair ancorado num nó: o membro fica dentro do L', () => {
    // L em linhas de texto (P8); para conferir, em unidades
    const Lc = [[12, -6], [31, -6], [31, 0], [19, 0], [19, 19], [12, 19]];
    const L = Lc.map(([x, y]) => [x * LINE, y * LINE]);
    const s = run(`
regions:
  ele: { shape: polygon, points: ${inLines(Lc)}, anchor: hub, k: rigid }
connections:
  - [hub, a]
  - [hub, b]
hub: {}
a: { region: ele }
b: {}
`);
    const [hx, hy] = center(s, 'hub'), [ax, ay] = center(s, 'a');
    // na borda conta (com folga de float32)
    const near = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].some(([dx, dy]) => inPoly(L, ax - hx + dx, ay - hy + dy));
    assert.ok(near, `a em (${ax - hx}, ${ay - hy}) do hub, fora do L`);
  });
  test('rígido de repelir com targets: all: nenhum centro de nó dentro do triângulo', () => {
    const Tc = [[-12, -9], [12, -9], [0, 9]]; // em linhas
    const T = Tc.map(([x, y]) => [x * LINE, y * LINE]);
    const s = run(`
regions:
  proibida: { shape: polygon, points: ${inLines(Tc.map(([x, y]) => [x, y - 25]))}, anchor: o, effect: repel, targets: all, k: rigid, reach: 0 }
connections:
  - [a, b]
  - [b, c]
  - [c, d]
  - [d, o]
a: {}
b: {}
c: {}
d: {}
o: {}
`);
    const [ox, oy] = center(s, 'o'), sx = ox, sy = oy - 25 * LINE;
    for (const id of ['a', 'b', 'c', 'd']) {
      const [x, y] = center(s, id);
      assert.ok(!inPoly(T.map(([px, py]) => [px * 0.999, py * 0.999]), x - sx, y - sy), `${id} em (${x - sx}, ${y - sy}) dentro`);
    }
  });
});


describe('região que só se apoia nos próprios membros', () => {
  // O centro dos membros mais um deslocamento não é lugar nenhum: cada um
  // correria atrás de si mesmo.
  const zones = { reta: 'shape: line, y: 5 * line', ponto: 'shape: point, x: 9 * line, y: 4 * line', caixa: 'shape: rect, w: 20 * line, h: 12 * line, y: 14 * line' };
  for (const [name, zone] of Object.entries(zones)) for (const members of [['a'], ['a', 'b']]) {
    test(`${name} deslocada, ${members.length} membro(s): a cena fica, e a região se centra neles`, () => {
      const s = run(`regions:\n  r: { ${zone}, anchor: members, k: rigid, draw: true }\n${members.map((m) => `${m}: { region: r }`).join('\n')}\nlivre: {}\n`);
      assert.ok(Math.max(s.bounds.width, s.bounds.height) < 60 * LINE, JSON.stringify(s.bounds));
      const mean = [0, 1].map((i) => members.reduce((t, m) => t + center(s, m)[i], 0) / members.length);
      const z = s.regions[0].zone, at = z.type === 'line' ? z.ay : z.y + (z.h || 0) / 2;
      assert.ok(Math.abs(at - mean[1]) < 1, `${at} × ${mean[1]}`);
    });
  }
  test('âncora numa camada de visão que é a dos próprios membros: vale o mesmo', () => {
    const s = run('regions:\n  r: { shape: line, y: 9 * line, anchor: { layer: x }, k: rigid }\na: { region: r, layers: [x] }\nlivre: {}\n');
    assert.ok(Math.max(s.bounds.width, s.bounds.height) < 60 * LINE, JSON.stringify(s.bounds));
  });
  test('repelir o único membro em que se apoia não o põe em fuga', () => {
    const s = run('regions:\n  r: { shape: circle, r: 9 * line, x: line, anchor: members, effect: repel, k: rigid }\na: { region: r }\nlivre: {}\n');
    assert.ok(Math.max(s.bounds.width, s.bounds.height) < 60 * LINE, JSON.stringify(s.bounds));
  });
});

describe('vários nós presos ao mesmo lugar', () => {
  const rect = (s, id) => s.positions.get(id);
  const covered = (s, ids) => ids.flatMap((a, i) => ids.slice(i + 1).filter((b) => {
    const p = rect(s, a), q = rect(s, b);
    return Math.min(p.x + p.width, q.x + q.width) - Math.max(p.x, q.x) > 1 && Math.min(p.y + p.height, q.y + q.height) - Math.max(p.y, q.y) > 1;
  }).map((b) => `${a}-${b}`));
  const IDS = ['a', 'b', 'c', 'd', 'e'];
  const scene = (zone, links = '[a, b]\n  - [b, c]\n  - [b, d]\n  - [b, e]\n  - [c, o]\n  - [d, o]\n  - [e, a]') => `regions:\n  z: { ${zone}, anchor: o, k: rigid }\nconnections:\n  - ${links}\n${IDS.map((id) => `${id}: { region: z }`).join('\n')}\no: {}\n`;

  for (const [name, zone] of Object.entries({ ponto: 'shape: point, x: 15 * line', segmento: 'shape: segment, from: [-10 * line, 10 * line], to: [20 * line, 10 * line]', círculo: 'shape: circle, r: 14 * line, y: 4 * line' })) {
    test(`${name}: ninguém fica sobre ninguém`, () => {
      const s = run(scene(zone));
      assert.deepEqual(covered(s, [...IDS, 'o']), []);
      assert.ok(Math.max(s.bounds.width, s.bounds.height) < 80 * LINE, 'a cena não foge');
    });
  }
  test('se apertar a folga basta para a região valer, ela aperta, e a região vale', () => {
    const s = run(scene('shape: rect, w: 40 * line, h: 12 * line, x: 4 * line, y: 12 * line'));
    assert.deepEqual(covered(s, IDS), []);
    assert.deepEqual(s.conflicts(), []);
  });
  test('com pesos, quem tem peso 1 não sai do lugar, e o outro sai de cima dele', () => {
    const at = (w) => { const s = run(`regions:\n  z: { shape: point, y: 12 * line, anchor: o, k: rigid }\na: { region: z${w ? ', weight: 1' : ''} }\nb: { region: z${w ? ', weight: 0' : ''} }\no: { weight: 1 }\n`); assert.deepEqual(covered(s, ['a', 'b']), []); return Math.hypot(center(s, 'a')[0] - center(s, 'o')[0], center(s, 'a')[1] - center(s, 'o')[1] - 12 * LINE); };
    assert.ok(at(true) < at(false) / 2, `${at(true)} e ${at(false)}`);
  });
  test('um segmento que não é centrado nos próprios membros não põe a cena em fuga', () => {
    const s = run(`regions:\n  z: { shape: segment, from: [0, 0], to: [20 * line, 10 * line], anchor: members, k: rigid }\nconnections:\n  - [a, b]\n  - [b, c]\n  - [c, d]\n${IDS.map((id) => `${id}: { region: z }`).join('\n')}\nlivre: {}\n`);
    assert.ok(Math.max(s.bounds.width, s.bounds.height) < 100 * LINE, JSON.stringify(s.bounds));
  });
});

describe('pesos diferentes não fazem a cena andar sozinha', () => {
  const mean = (s) => { const all = [...s.positions.keys()].map((id) => center(s, id)); return [0, 1].map((i) => all.reduce((t, c) => t + c[i], 0) / all.length); };
  const moved = (src) => { const g = startLayoutV2(buildIR(parse(src)), {}), from = mean(g); let n = 0; while (!g.settled && n++ < 3000) g.tick(); const to = mean(g); return { s: g, by: Math.hypot(to[0] - from[0], to[1] - from[1]) }; };
  test('dois nós ligados, um que não cede e um que cede tudo: ficam perto dos outros', () => {
    const { s } = moved('connections:\n  - [a, b]\n  - [c, d]\na: { weight: 1 }\nb: { weight: 0 }\nc: {}\nd: {}\n');
    assert.ok(Math.max(s.bounds.width, s.bounds.height) < 50 * LINE, JSON.stringify(s.bounds));
  });
  test('presos ao mesmo ponto: o de peso 1 fica nele, o outro ao lado, e o centro da cena quase não sai do lugar', () => {
    const { s, by } = moved('regions:\n  z: { shape: point, x: 26 * line, anchor: o, k: rigid }\no: { size: [22 * line, 14 * line] }\na: { region: z, weight: 1 }\nb: { region: z, weight: 0 }\n');
    const [ox, oy] = center(s, 'o'), [ax, ay] = center(s, 'a');
    assert.ok(Math.hypot(ax - ox - 26 * LINE, ay - oy) < LINE / 8, `${[ax - ox, ay - oy]}`);
    assert.ok(by < 60 * LINE, `${by}`);
  });
});

describe('uma região rígida não empurra ninguém para cima de outro', () => {
  const over = (s, a, b) => { const p = s.positions.get(a), q = s.positions.get(b); return Math.min(Math.min(p.x + p.width, q.x + q.width) - Math.max(p.x, q.x), Math.min(p.y + p.height, q.y + q.height) - Math.max(p.y, q.y)); };
  test('nem a âncora, que reage à regra de cada membro', () => {
    // três presos num círculo em que não cabem: cada regra puxa a âncora de volta
    const s = run('regions:\n  z: { shape: circle, r: 14 * line, y: 4 * line, anchor: o, k: rigid }\nconnections:\n  - [a, b]\n  - [g, o]\n  - [a, o]\na: { region: z }\nb: { region: z }\ng: { region: z, size: [24 * line, 7.5 * line] }\no: { size: [16 * line, 13.5 * line] }\n');
    const ids = ['a', 'b', 'g', 'o'];
    ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => assert.ok(over(s, a, b) < 1, `${a} e ${b}: ${over(s, a, b)}`)));
  });
  test('nem os dois nós de um texto sobre ele', () => {
    const s = run('regions:\n  z: { shape: ring, r: [12 * line, 16 * line], anchor: o, k: rigid }\nconnections:\n  - [a, b]\n  - [a, o]\na: { region: z, size: [14 * line, 3 * line] }\nb: { region: z, size: [14 * line, 17 * line] }\no: { size: [16 * line, 12 * line] }\n? [a, b]\n: { label: enviar a confirmação }\n');
    const [t] = [...s.labels.values()];
    for (const id of ['a', 'b']) { const r = s.positions.get(id); assert.ok(Math.min(Math.min(r.x + r.width, t.x + t.width) - Math.max(r.x, t.x), Math.min(r.y + r.height, t.y + t.height) - Math.max(r.y, t.y)) < 1, id); }
  });
});
