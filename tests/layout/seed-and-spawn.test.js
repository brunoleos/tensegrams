// Semente de cold start e nascimento de nós (REQUISITOS M2, M3; DECISOES,
// bake-off A × B). Testes de comportamento observável: posições iniciais,
// posições finais e cruzamentos medidos com a régua da bancada.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { startLayoutV2 } from '../../src/layout/compile-world.js';
import { graphFromIR } from '../../bench/layout/lib/graph.mjs';
import { computeMetrics } from '../../bench/layout/lib/metrics.mjs';
import { synthYaml } from '../../bench/layout/lib/scenarios.mjs';

const ir = (src) => buildIR(parse(src));
const center = (r) => [r.x + r.width / 2, r.y + r.height / 2];
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

function settle(irv, live = {}, maxTicks = 3000) {
  const s = startLayoutV2(irv, { live });
  let ended = false;
  s.on('end', () => { ended = true; });
  for (let t = 0; !ended && t < maxTicks; t++) s.tick();
  return s;
}

describe('M2 — a semente por stress (padrão) reduz cruzamentos', () => {
  // A bancada mede −32% (syn:100) a −55% (syn:30); aqui syn:30, 3 seeds, e
  // exige pelo menos 20% a menos que a semente em círculo, somando as seeds.
  test('syn:30, 3 seeds: stress tem ≥ 20% menos cruzamentos que o círculo, sem sobreposição', () => {
    let stress = 0, circle = 0;
    for (const seed of [1, 2, 3]) {
      const irv = ir(synthYaml(30, { seed }));
      const g = graphFromIR(irv);
      const sm = computeMetrics(g, settle(irv));
      const cm = computeMetrics(g, settle(irv, { seed: 'circle' }));
      assert.equal(sm.colViol, 0, `seed ${seed}: colViol=${sm.colViol}`);
      stress += sm.crossings; circle += cm.crossings;
    }
    assert.ok(stress <= 0.8 * circle, `cruzamentos: stress=${stress} círculo=${circle}`);
  });
});

describe('semente de cold start segue a hierarquia', () => {
  test('irmãos de um container (sem arestas) nascem mais perto entre si que de nós de outro container', () => {
    // Filhos distribuídos em rodízio (n1→A, n2→B, n3→C, n4→A…): a ordem dos
    // ids não agrupa irmãos, só a hierarquia pode agrupá-los.
    const parents = ['A', 'B', 'C'];
    const parentOf = new Map();
    const lines = parents.map((c) => `${c}: {}`);
    for (let i = 1; i <= 9; i++) {
      const pa = parents[(i - 1) % 3];
      parentOf.set(`n${i}`, pa);
      lines.push(`n${i}: { parent: ${pa}, size: [40, 30] }`);
    }
    const s = startLayoutV2(ir(lines.join('\n') + '\n'), { live: {} });
    const p = (id) => center(s.positions.get(id));
    let intra = 0, ni = 0, inter = 0, nx = 0;
    const ids = [...parentOf.keys()];
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const d = dist(p(ids[i]), p(ids[j]));
        if (parentOf.get(ids[i]) === parentOf.get(ids[j])) { intra += d; ni++; } else { inter += d; nx++; }
      }
    }
    intra /= ni; inter /= nx;
    assert.ok(intra < 0.75 * inter, `média intra=${intra.toFixed(1)} inter=${inter.toFixed(1)}`);
  });
});

describe('warm restart — nó novo sem vizinho posicionado', () => {
  const BASE = `
connections:
  - [a, b]
a: { size: [40, 30] }
b: { size: [40, 30] }
`;
  const PLUS = BASE + 'z: { size: [40, 30] }\n';
  const rect = (cx, cy) => ({ x: cx - 20, y: cy - 15, width: 40, height: 30 });

  test('não nasce em cima de um nó existente que ocupa o seu lugar da semente', () => {
    // 1ª sessão: a e b longe; z nasce no lugar da semente (livre).
    const far = new Map([['a', rect(5000, 5000)], ['b', rect(5200, 5000)]]);
    const s0 = startLayoutV2(ir(PLUS), { live: { seedPositions: far, seedAlpha: 0 } });
    const zc = center(s0.positions.get('z'));
    // 2ª sessão: a ocupa exatamente esse lugar.
    const busy = new Map([['a', rect(zc[0], zc[1])], ['b', rect(5200, 5000)]]);
    const s1 = startLayoutV2(ir(PLUS), { live: { seedPositions: busy, seedAlpha: 0 } });
    const z = s1.positions.get('z'), a = s1.positions.get('a');
    const pad = 12;
    const sepX = Math.abs(center(z)[0] - center(a)[0]) - (z.width + a.width) / 2;
    const sepY = Math.abs(center(z)[1] - center(a)[1]) - (z.height + a.height) / 2;
    assert.ok(Math.max(sepX, sepY) >= 2 * pad - 1e-6, `z nasceu a ${Math.max(sepX, sepY).toFixed(1)} px de a (contrato padded: ${2 * pad})`);
  });
});

// Nó novo sem vizinho num warm restart, num diagrama com containers
// aninhados: o lugar livre evita também o CONTORNO dos containers alheios
// (envoltório recursivo: o de `store` cresce dentro do de `backend`). Antes,
// ele nascia no vão entre folhas, sobre o contorno de `backend`, e empurrava
// o container inteiro (db andava 76 px no e2e/22).
describe('warm restart: nó novo não nasce sobre o contorno de container alheio (S1, M3)', () => {
  test('acrescentar um nó isolado ao exemplo containers', async () => {
    const { EXAMPLES } = await import('../../src/dsl/examples.js');
    const src = EXAMPLES.containers;
    const run = (s) => { let e = false; s.on('end', () => { e = true; }); for (let t = 0; !e && t < 3000; t++) s.tick(); return s; };
    const s1 = run(startLayoutV2(buildIR(parse(src)), {}));
    const seedPositions = new Map([...s1.positions, ...s1.containers]);
    const s2 = startLayoutV2(buildIR(parse(src + '\nzz_new: { label: Z }\n')), { live: { seedPositions, seedAlpha: 0.01 } });
    const z = s2.positions.get('zz_new');
    for (const [id, r] of s2.containers) {
      const ix = Math.min(z.x + z.width, r.x + r.width) - Math.max(z.x, r.x);
      const iy = Math.min(z.y + z.height, r.y + r.height) - Math.max(z.y, r.y);
      assert.ok(ix <= 0 || iy <= 0, `zz_new nasceu sobre ${id}`);
    }
    run(s2);
    let worst = 0, who = '';
    for (const [id, p] of s1.positions) {
      const q = s2.positions.get(id);
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d > worst) { worst = d; who = id; }
    }
    assert.ok(worst < 15, `${who} andou ${worst.toFixed(1)} px`);
  });
});
