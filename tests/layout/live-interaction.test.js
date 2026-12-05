// Motor live: arrasto, fixar ao soltar e kill-switch de colisão
// (docs/REQUISITOS.md F-0009 A1, A6–A8; F-0002 A2).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { startLayoutV2 } from '../../src/layout/compile-world.js';

const ir = (src) => buildIR(parse(src));
const start = (src, live = {}) => startLayoutV2(ir(src), { live: { interactionMode: 'flow', ...live } });
const run = (s, n) => { for (let i = 0; i < n; i++) s.tick(); };
const pos = (s, id) => ({ ...s.positions.get(id) });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const PAIR = `
connections:
  - [a, b]
a: { size: [80, 40], nodeLayers: [g] }
b: { size: [80, 40], nodeLayers: [g] }
`;

function dragTo(s, id, x, y, ticks = 30) {
  for (let i = 0; i < ticks; i++) { s.update({ drag: { id, x, y } }); s.tick(); }
}

describe('v2 — soltar um nó arrastado', () => {
  test('sem pin: o nó volta às forças e sai do ponto onde caiu', () => {
    const s = start(PAIR);
    run(s, 200);
    dragTo(s, 'a', 400, 400);
    s.update({ release: 'a' });
    run(s, 300);
    assert.ok(dist(pos(s, 'a'), { x: 400, y: 400 }) > 50, 'o atrator central o puxa de volta');
  });

  test('com pin: fica fixo onde caiu, mesmo com forças agindo', () => {
    const s = start(PAIR);
    run(s, 200);
    dragTo(s, 'a', 400, 400);
    s.update({ release: 'a', pin: true });
    run(s, 300);
    assert.ok(dist(pos(s, 'a'), { x: 400, y: 400 }) < 0.5);
    assert.ok(s.userPins.has('a'));
  });

  test('arrastar de novo sem pin desfaz o pin do usuário', () => {
    const s = start(PAIR);
    run(s, 100);
    dragTo(s, 'a', 400, 400);
    s.update({ release: 'a', pin: true });
    dragTo(s, 'a', 300, 300, 5);
    s.update({ release: 'a' });
    run(s, 300);
    assert.equal(s.userPins.has('a'), false);
    assert.ok(dist(pos(s, 'a'), { x: 300, y: 300 }) > 50);
  });

  test('nó com pin na DSL volta ao pin declarado', () => {
    const s = start(`
a: { size: [80, 40], pin: [100, 50] }
b: { size: [80, 40] }
`);
    run(s, 50);
    dragTo(s, 'a', 500, 500);
    s.update({ release: 'a', pin: true });
    run(s, 20);
    const p = pos(s, 'a');
    assert.ok(dist(p, { x: 100, y: 50 }) < 0.5, `ficou em ${p.x},${p.y}`);
    assert.equal(s.userPins.has('a'), false, 'pin da DSL não vira pin do usuário');
  });

  test('modo frozen: ao soltar, os demais voltam a se mover, e o fixado continua fixo', () => {
    const s = startLayoutV2(ir(PAIR), { live: { interactionMode: 'frozen' } });
    run(s, 100);
    dragTo(s, 'a', 400, 400);
    s.update({ release: 'a', pin: true });
    const b0 = pos(s, 'b');
    run(s, 200);
    assert.ok(dist(pos(s, 'a'), { x: 400, y: 400 }) < 0.5);
    assert.ok(dist(pos(s, 'b'), b0) > 1, 'b volta à simulação');
  });

  test('pins do usuário passam para a sessão seguinte (edição da DSL)', () => {
    const s1 = start(PAIR);
    run(s1, 100);
    dragTo(s1, 'a', 400, 400);
    s1.update({ release: 'a', pin: true });
    const userPins = s1.userPins;
    const seedPositions = new Map([...s1.positions]);
    const s2 = start(PAIR + 'c: { size: [80, 40], nodeLayers: [g] }\n', { userPins, seedPositions, seedAlpha: s1.alpha });
    run(s2, 300);
    assert.ok(dist(pos(s2, 'a'), { x: 400, y: 400 }) < 0.5);
    assert.ok(s2.userPins.has('a'));
  });
});

describe('v2 — live.collision: false', () => {
  const STACK = `
a: { size: [80, 40], nodeLayers: [g] }
b: { size: [80, 40], nodeLayers: [g] }
`;
  const seedPositions = new Map([
    ['a', { x: 0, y: 0, width: 80, height: 40 }],
    ['b', { x: 10, y: 0, width: 80, height: 40 }],
  ]);
  const overlaps = (s) => {
    const a = pos(s, 'a'), b = pos(s, 'b');
    return Math.abs(a.x - b.x) < 80 && Math.abs(a.y - b.y) < 40;
  };
  test('com colisão (padrão), nós da mesma layer se separam', () => {
    const s = start(STACK, { seedPositions, seedAlpha: 1, center: 0 });
    run(s, 200);
    assert.equal(overlaps(s), false);
  });
  test('sem colisão, ficam sobrepostos', () => {
    const s = start(STACK, { seedPositions, seedAlpha: 1, center: 0, collision: false });
    run(s, 200);
    assert.equal(overlaps(s), true);
  });
});
