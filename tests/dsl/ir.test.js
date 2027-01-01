import { LINE } from '../../src/dsl/text-metrics.js';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';

const ir = (src) => buildIR(parse(src));
const node = (g, id) => g.nodes.find(n => n.id === id);
const edge = (g, src, tgt) => g.edges.find(e => e.source === src && e.target === tgt);

describe('buildIR — implicit nodes from connections', () => {
  test('connection auto-declares its endpoints', () => {
    const g = ir(`connections:\n  - [a, b]\n`);
    assert.equal(g.nodes.length, 2);
    assert.equal(node(g, 'a').label, 'a');   // default label = id
    assert.equal(node(g, 'b').label, 'b');
  });

  test('connection plus an explicit node block merges attrs', () => {
    const g = ir(`connections:\n  - [a, b]\na:\n  label: Aye\n`);
    assert.equal(node(g, 'a').label, 'Aye');
    assert.equal(node(g, 'b').label, 'b');
  });

  test('node block without any connection still creates a node', () => {
    const g = ir(`lone:\n  label: Lonely\n`);
    assert.equal(g.nodes.length, 1);
    assert.equal(node(g, 'lone').label, 'Lonely');
  });
});

describe('buildIR — edges are undirected, source/target positional', () => {
  test('source/target reflect the order in connections', () => {
    const g = ir(`connections:\n  - [a, b]\n`);
    assert.equal(g.edges[0].source, 'a');
    assert.equal(g.edges[0].target, 'b');
  });

  test('decoration written as [b, a] still attaches to [a, b]', () => {
    const g = ir(`connections:\n  - [a, b]\n? [b, a]\n: { label: same }\n`);
    assert.equal(g.edges[0].label, 'same');
  });
});

describe('buildIR — parallels need a discriminator', () => {
  test('two [a, b] without discriminator is an error', () => {
    const g = ir(`connections:\n  - [a, b]\n  - [a, b]\n`);
    assert.ok(g.errors.some(e => /discriminador/.test(e.msg)));
    assert.equal(g.edges.length, 1); // second one dropped
  });

  test('[a, b, 1] and [a, b, 2] coexist as distinct edges', () => {
    const g = ir(`connections:\n  - [a, b, 1]\n  - [a, b, 2]\n`);
    assert.equal(g.edges.length, 2);
    assert.equal(g.edges[0].parallelKey, '1');
    assert.equal(g.edges[1].parallelKey, '2');
  });

  test('decoration targets each parallel independently', () => {
    const g = ir(`connections:
  - [a, b, 1]
  - [a, b, 2]
? [a, b, 1]
: { label: one }
? [a, b, 2]
: { label: two }
`);
    assert.equal(g.edges.find(e => e.parallelKey === '1').label, 'one');
    assert.equal(g.edges.find(e => e.parallelKey === '2').label, 'two');
  });

  test('mixing base [a,b] with discriminated [a,b,N] is an error', () => {
    const g = ir(`connections:\n  - [a, b]\n  - [a, b, 1]\n`);
    assert.ok(g.errors.some(e => /conflita/.test(e.msg)));
  });
});

describe('buildIR — orphan decoration warning', () => {
  test('decoration without a matching connection becomes a warning', () => {
    const g = ir(`? [a, b]\n: { label: ghost }\n`);
    assert.ok(g.warnings.some(w => /sem aresta correspondente/.test(w.msg)));
    assert.equal(g.edges.length, 0);
  });
});

describe('buildIR — viewLayers / overlap / edgeLayers', () => {
  test('viewLayers list becomes node.layers', () => {
    const g = ir(`a:\n  viewLayers: [public, security]\n`);
    assert.deepEqual(node(g, 'a').layers.sort(), ['public', 'security']);
  });

  test('overlap no nó vira node.overlap (Set); a sobreposição em si é testada no motor', () => {
    const g = ir(`a:\n  overlap: [svc]\n`);
    assert.deepEqual([...node(g, 'a').overlap], ['svc']);
  });

  test('global layer set unions node + edge viewLayers', () => {
    const g = ir(`connections:\n  - [a, b]\na:\n  viewLayers: [public]\n? [a, b]\n: { viewLayers: [bus] }\n`);
    assert.ok(g.layers.includes('public'));
    assert.ok(g.layers.includes('bus'));
  });
});

describe('buildIR — parent / containers', () => {
  test('parent makes the target a container (hasChildren)', () => {
    const g = ir(`a:\n  parent: b\nb:\n  label: B\n`);
    assert.equal(node(g, 'a').parent, 'b');
    assert.equal(node(g, 'b').hasChildren, true);
    assert.equal(node(g, 'b').padding, undefined, 'sem `padding`, quem desenha lê o da config');
  });

  test('unknown parent → warning, parent stays null', () => {
    const g = ir(`a:\n  parent: ghost\n`);
    assert.ok(g.warnings.some(w => /parent desconhecido/.test(w.msg)));
    assert.equal(node(g, 'a').parent, null);
  });

  test('parent cycle is detected and broken', () => {
    const g = ir(`a:\n  parent: b\nb:\n  parent: a\n`);
    assert.ok(g.warnings.some(w => /ciclo/.test(w.msg)));
    // One side wins (a → b) the other gets nulled.
    const a = node(g, 'a'), b = node(g, 'b');
    assert.ok(a.parent === null || b.parent === null);
  });
});

describe('buildIR — size, padding', () => {
  test('size em linhas: [largura, altura]', () => {
    const g = ir(`a:\n  size: [12 * line, 4 * line]\n`);
    assert.equal(node(g, 'a').width, 12 * LINE);
    assert.equal(node(g, 'a').height, 4 * LINE);
  });

  test('padding do container, em linhas, troca o padrão', () => {
    const g = ir(`a:\n  parent: outer\n  label: A\nouter:\n  padding: 2.5 * line\n`);
    assert.equal(node(g, 'outer').padding, 2.5 * LINE);
  });
});

describe('buildIR — options', () => {
  test('title vai para meta', () => {
    const g = ir(`options:\n  title: T\n`);
    assert.equal(g.meta.title, 'T');
  });
  test('unknown option → warning', () => {
    const g = ir(`options:\n  bogus: 1\n`);
    assert.ok(g.warnings.some(w => /options\.bogus desconhecido/.test(w.msg)));
  });
});

describe('buildIR — edge attrs (onHidden)', () => {
  test('onHidden=promote recognised', () => {
    const g = ir(`connections:\n  - [a, b]\n? [a, b]\n: { onHidden: promote }\n`);
    assert.equal(g.edges[0].onHidden, 'promote');
  });
  test('onHidden bogus falls back to omit', () => {
    const g = ir(`connections:\n  - [a, b]\n? [a, b]\n: { onHidden: bogus }\n`);
    assert.equal(g.edges[0].onHidden, 'omit');
  });
});

describe('buildIR — unknown attribute warnings', () => {
  test('unknown node attr → warning with suggestion', () => {
    const g = ir(`a:\n  labl: oops\n`);
    assert.ok(g.warnings.some(w => /labl/.test(w.msg) && /label/.test(w.msg)));
  });
  test('unknown edge attr → warning', () => {
    const g = ir(`connections:\n  - [a, b]\n? [a, b]\n: { laber: oops }\n`);
    assert.ok(g.warnings.some(w => /laber/.test(w.msg)));
  });
});

describe('buildIR — pontas', () => {
  const warned = (g, ...res) => { const m = g.warnings.map((w) => w.msg).join('\n'); for (const re of res) assert.match(m, re); assert.equal(g.warnings.length, res.length, m); };

  test('na aresta, start: e end: dizem só o que muda naquela ponta', () => {
    const g = ir(`connections:\n  - [a, b]\n  - [b, c]\n? [a, b]\n: { start: { angle: 30, snap: outerVertex }, end: { style: circle } }\n`);
    assert.deepEqual(g.edges[0].ends, { start: { angle: 30, snap: ['outerVertex'] }, end: { style: 'circle' } });
    assert.deepEqual(g.edges[1].ends, { start: {}, end: {} }, 'sem nada declarado, vale a config');
    assert.equal(g.warnings.length, 0);
  });
  test('no nó, o bloco endpoints: aceita também start: e end: lá dentro', () => {
    const g = ir(`a: { endpoints: { angle: 90, start: { style: diamond }, end: { snap: any } } }\n`);
    assert.deepEqual(node(g, 'a').endpoints, { angle: 90, start: { style: 'diamond' }, end: { snap: 'any' } });
    assert.equal(g.warnings.length, 0);
  });
  test('chave que saiu, chave desconhecida e valor inválido avisam e não entram', () => {
    const g = ir(`connections:\n  - [a, b]\n? [a, b]\n: { start: { angle: 120, collide: false, size: 2, mode: rigid, style: bogus } }\na: { endpoints: { angel: 0 } }\n`);
    assert.deepEqual(g.edges[0].ends.start, {});
    assert.deepEqual(node(g, 'a').endpoints, {});
    warned(g, /endpoints em "a": chave desconhecida "angel" \(você quis dizer "angle"\?\)/, /start em \[a, b\]: angle: "120" não vale \(graus, de 0 a 90\)/,
      /chave desconhecida "collide"/, /chave desconhecida "size"/, /chave desconhecida "mode"/, /style: "bogus" não existe/);
  });
  test('ponta que não é mapa avisa', () => {
    warned(ir(`connections:\n  - [a, b]\n? [a, b]\n: { end: filledArrow }\n`), /end em \[a, b\]: deve ser um mapa/);
  });
  test('tipo de contato que a forma do nó não tem avisa, com a linha', () => {
    const g = ir(`connections:\n  - [a, b]\n? [a, b]\n: { end: { snap: midpoint } }\na: { endpoints: { snap: innerVertex } }\nb: { shape: circle }\n`);
    warned(g, /snap em "a": rect não tem innerVertex; vale o padrão da forma/, /snap em end de \[a, b\]: circle não tem midpoint/);
    assert.ok(g.warnings.every((w) => w.line > 0), JSON.stringify(g.warnings));
  });
});

describe('buildIR — modo e raio de uma aresta', () => {
  test('mode e radius valem só nela; o raio é um comprimento', () => {
    const g = ir(`vars: { r: 2 * line }\nconnections:\n  - [a, b]\n  - [b, c]\n? [a, b]\n: { mode: curved, radius: r }\n`);
    assert.equal(g.edges[0].mode, 'curved');
    assert.equal(g.edges[0].radius, 32);
    assert.equal(g.edges[1].mode, undefined);
    assert.equal(g.warnings.length, 0);
  });
  test('modo que não existe e raio em número solto avisam, e vale o da config', () => {
    const g = ir(`connections:\n  - [a, b]\n? [a, b]\n: { mode: orthogonal, radius: 8 }\n`); // p8: de propósito
    assert.equal(g.edges[0].mode, undefined);
    assert.equal(g.edges[0].radius, undefined);
    const m = g.warnings.map((w) => w.msg).join('\n');
    assert.match(m, /mode em \[a, b\]: "orthogonal" não existe \(manhattan \| straight \| curved\)/);
    assert.match(m, /radius: comprimento sem referência/);
  });
});

describe('buildIR — fase 5.1: node attrs novos', () => {
  test('shape: rect aceito sem warning', () => {
    const g = ir(`a:\n  shape: rect\n`);
    assert.equal(node(g, 'a').shape, 'rect');
    assert.equal(g.warnings.length, 0);
  });

  test('shape: star aceito (validação real fica em 5.2)', () => {
    const g = ir(`a:\n  shape: star\n`);
    assert.equal(node(g, 'a').shape, 'star');
  });

  test('snapAngles e anchors saíram (sem consumidor): viram atributo desconhecido', () => {
    const g = ir(`a:\n  snapAngles: [30, 60]\n  anchors:\n    main: top\n`);
    const n = node(g, 'a');
    assert.equal(n.snapAngles, undefined);
    assert.equal(n.anchors, undefined);
    assert.ok(g.warnings.some(w => /atributo desconhecido em "a": snapAngles/.test(w.msg)));
    assert.ok(g.warnings.some(w => /atributo desconhecido em "a": anchors/.test(w.msg)));
  });

  test('atributo desconhecido em node ainda gera warning (não vazou nos novos)', () => {
    const g = ir(`a:\n  shapee: rect\n`);
    assert.ok(g.warnings.some(w => /shapee/.test(w.msg) && /shape/.test(w.msg)));
  });
});

describe('buildIR — valor errado avisa, e não derruba a leitura', () => {
  const only = (src) => ir(src).warnings.map((w) => w.msg);
  test('mode com uma lista', () => {
    const g = ir('connections:\n  - [a, b]\n? [a, b]\n: { mode: [1, 2] }\n');
    assert.match(g.warnings[0].msg, /mode em \[a, b\]/);
    assert.equal(g.edges[0].mode, undefined);
  });
  test('onHidden que não existe: avisa, com sugestão, e vale omit', () => {
    const g = ir('connections:\n  - [a, b]\n? [a, b]\n: { onHidden: promot }\n');
    assert.match(g.warnings[0].msg, /onHidden em \[a, b\].*promote/);
    assert.equal(g.edges[0].onHidden, 'omit');
  });
  test('texto que é lista ou mapa', () => {
    const g = ir('connections:\n  - [a, b]\na: { label: [1, 2], detail: { texto: 1 } }\n? [a, b]\n: { label: { texto: 1 } }\n');
    assert.deepEqual(g.warnings.map((w) => w.msg), ['label em "a" deve ser um texto', 'detail em "a" deve ser um texto', 'label em [a, b] deve ser um texto']);
    assert.equal(node(g, 'a').label, 'a');
    assert.equal(node(g, 'a').detail, undefined);
    assert.equal(g.edges[0].label, '');
  });
  test('número e lógico valem como texto', () => {
    assert.deepEqual([ir('a: { label: 12 }\n').nodes[0].label, ir('a: { label: true }\n').nodes[0].label], ['12', 'true']);
  });
  test('item de camada que não é nome', () => {
    assert.deepEqual(only('a: { viewLayers: [x, 1], overlap: [2] }\n'), ['viewLayers em a: 1 não é nome de camada; ignorado', 'overlap em a: 2 não é nome de camada; ignorado']);
  });
  test('draw e label de região', () => {
    assert.deepEqual(only('regions:\n  z: { shape: point, anchor: a, draw: sim, label: [1] }\na: {}\nb: { region: z }\n'), ['região "z": draw "sim" inválido (true | false)', 'região "z": label deve ser um texto']);
  });
});
