// Toda chave da config é lida, e o que o usuário escreve chega a quem desenha (spec
// configuracao, «Nenhum número fora da configuração»).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { installDOM, makeSVG } from '../dom-mock.js';
import { SCHEMA } from '../../src/dsl/config-schema.js';
import { parseConfig, DEFAULT_CONFIG } from '../../src/dsl/config.js';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { applyCollapseFilter } from '../../src/layout/collapse-filter.js';
import { adapter } from '../../src/layout/adapters/live/index.js';
import { buildCollisionResolver } from '../../src/layout/collision.js';
import { routeAll } from '../../src/routing/route-all.js';

installDOM();
const { createRenderer } = await import('../../src/renderer/index.js');
const { DEBUG_LAYERS } = await import('../../src/renderer/debug.js');

const SRC = new URL('../../src/', import.meta.url).pathname;
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });

test('toda chave da config é lida em algum lugar do código', () => {
  const code = walk(SRC).filter((f) => f.endsWith('.js') && !/config-(default|schema)\.js$/.test(f)).map((f) => readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '')).join('\n');
  assert.deepEqual(SCHEMA.map((s) => s.path.at(-1)).filter((k) => !new RegExp(`\\b${k}\\b`).test(code)), []);
});

// Uma cena com um pouco de tudo.
const DSL = `connections:
  - [a, b, 1]
  - [a, b, 2]
  - [b, c]
  - [c, d]
  - [d, d]
  - [e, f]
  - [a, h]
  - [f, caixa]
regions:
  r: { shape: line, y: 9 * line, anchor: a, k: rigid, order: x, draw: true }
  s: { shape: circle, r: 4 * line, anchor: b, targets: all, effect: repel }
a: { label: um, detail: texto longo do detalhe }
b: { shape: polygon }
c: { shape: star, region: r, order: 1 }
d: { shape: circle, region: r, order: 2 }
e: { parent: caixa }
f: { parent: caixa }
caixa: {}
g: { parent: fechada }
h: { overlap: [x] }
fechada: {}
? [a, b, 1]
: { label: sim }
? [b, c]
: { label: não, mode: curved }
? [d, d]
: { label: de novo }
? [f, caixa]
: { label: dentro }
`;
function draw(config) {
  const ir = applyCollapseFilter(buildIR(parse(DSL), config), new Set(['fechada']), config), session = adapter.start(ir, config);
  for (let i = 0; !session.settled && i < 600; i++) session.tick();
  const resolver = buildCollisionResolver(ir, { avoidAllNodes: true, defaultWeight: config.collision.weight }), svg = makeSVG();
  const layout = { positions: session.positions, containers: session.containers, scales: session.scales, bounds: session.bounds, regions: session.regions, routedEdges: routeAll(ir, session, { config, resolver }) };
  createRenderer(svg).render(ir, layout, { x: 0, y: 0, zoom: 3 }, { mergedOpts: config, session, debugLayers: new Set(Object.keys(DEBUG_LAYERS)) });
  const flat = (el) => [el.tagName, el._attrs ?? el.attributes, el.children.map(flat), el.children.length ? '' : el.textContent];
  return JSON.stringify([[...layout.positions], [...layout.containers], [...layout.routedEdges], session.conflicts(), flat(svg)], (k, v) => (v instanceof Map ? [...v] : v));
}

test('quem desenha usa a config que recebe, e não os padrões por baixo dela', () => {
  const options = structuredClone(parseConfig('').options), want = draw(options);
  assert.ok(want.length > 5000);
  // Com os padrões estragados, só muda quem os lê no lugar da config recebida.
  const spoil = (o) => { for (const [k, v] of Object.entries(o)) if (typeof v === 'number') o[k] = NaN; else if (v && typeof v === 'object') spoil(v); };
  const kept = structuredClone(DEFAULT_CONFIG);
  try {
    spoil(DEFAULT_CONFIG);
    const got = draw(options);
    let at = 0;
    while (got[at] === want[at] && at < want.length) at++;
    assert.equal(got.slice(at - 100, at + 40), want.slice(at - 100, at + 40));
    assert.equal(got.length, want.length);
  } finally { for (const k of Object.keys(kept)) DEFAULT_CONFIG[k] = kept[k]; }
});
