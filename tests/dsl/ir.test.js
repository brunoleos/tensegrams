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

  test('default styles: startStyle=none, endStyle=filledArrow', () => {
    const g = ir(`connections:\n  - [a, b]\n`);
    assert.equal(g.edges[0].startStyle, 'none');
    assert.equal(g.edges[0].endStyle, 'filledArrow');
  });

  test('startStyle/endStyle accept presets', () => {
    const g = ir(`connections:\n  - [a, b]\n? [a, b]\n: { startStyle: diamond, endStyle: crowfoot }\n`);
    assert.equal(g.edges[0].startStyle, 'diamond');
    assert.equal(g.edges[0].endStyle, 'crowfoot');
  });

  test('unknown style falls back to default with a warning', () => {
    const g = ir(`connections:\n  - [a, b]\n? [a, b]\n: { endStyle: bogus }\n`);
    assert.equal(g.edges[0].endStyle, 'filledArrow');
    assert.ok(g.warnings.some(w => /endStyle desconhecido/.test(w.msg)));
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
    assert.equal(node(g, 'b').padding > 0, true);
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
  test('size as [w, h]', () => {
    const g = ir(`a:\n  size: [200, 60]\n`);
    assert.equal(node(g, 'a').width, 200);
    assert.equal(node(g, 'a').height, 60);
  });

  test('padding overrides the container default', () => {
    const g = ir(`a:\n  parent: outer\n  label: A\nouter:\n  padding: 42\n`);
    assert.equal(node(g, 'outer').padding, 42);
  });
});

describe('buildIR — options', () => {
  test('title / snapContainerAnchor land in meta', () => {
    const g = ir(`options:\n  title: T\n  snapContainerAnchor: off\n`);
    assert.equal(g.meta.title, 'T');
    assert.equal(g.meta.snapContainerAnchor, false);
  });
  test('snapContainerAnchor on/off coerced to boolean', () => {
    assert.equal(ir(`options:\n  snapContainerAnchor: on\n`).meta.snapContainerAnchor, true);
    assert.equal(ir(`options:\n  snapContainerAnchor: off\n`).meta.snapContainerAnchor, false);
  });
  test('unknown option → warning', () => {
    const g = ir(`options:\n  bogus: 1\n`);
    assert.ok(g.warnings.some(w => /options\.bogus desconhecido/.test(w.msg)));
  });
});

describe('buildIR — edge attrs (snap, onHidden)', () => {
  test('snap defaults to inherit, "on"/"off" accepted', () => {
    const g = ir(`connections:\n  - [a, b]\n  - [c, d]\n? [a, b]\n: { snap: off }\n? [c, d]\n: { snap: on }\n`);
    assert.equal(edge(g, 'a', 'b').snap, 'off');
    assert.equal(edge(g, 'c', 'd').snap, 'on');
  });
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

// O routing físico antigo saiu (2026-12-13, corte seco): as chaves que só
// ele lia não chegam à IR e avisam como migrar.
describe('buildIR — chaves do routing físico antigo', () => {
  const gone = (g, re) => g.warnings.some(w => /routing físico antigo/.test(w.msg) && re.test(w.msg));

  test('options.routing: ignorado, com aviso; meta não tem mais routing', () => {
    const g = ir(`options:\n  routing:\n    engine: physics\nconnections:\n  - [a, b]\n`);
    assert.equal(g.meta.routing, undefined);
    assert.ok(gone(g, /options\.routing saiu/));
  });

  test('snap e snapGroups no nó: ignorados, com aviso', () => {
    const g = ir(`a:\n  snap: [top]\n  snapGroups: [cardinals]\n`);
    const n = node(g, 'a');
    assert.equal(n.snap, undefined);
    assert.equal(n.snapGroups, undefined);
    assert.ok(gone(g, /"a": snap no nó saiu/));
    assert.ok(gone(g, /"a": snapGroups saiu/));
  });

  test('edgeLayers, style e endpoints na aresta: ignorados, com aviso', () => {
    const g = ir(`connections:\n  - [a, b]\n? [a, b]\n: { edgeLayers: [x], style: { strokeWidth: 3 }, endpoints: { source: { side: 4 } } }\n`);
    const e = g.edges[0];
    assert.equal(e.edgeCollision, undefined);
    assert.equal(e.style, undefined);
    assert.equal(e.endpoints, undefined);
    assert.ok(gone(g, /\[a, b\]: edgeLayers saiu/));
    assert.ok(gone(g, /\[a, b\]: style saiu.*thickness/));
    assert.ok(gone(g, /\[a, b\]: endpoints saiu/));
  });

  test('snap: off na aresta continua valendo, sem aviso', () => {
    const g = ir(`connections:\n  - [a, b]\n? [a, b]\n: { snap: off }\n`);
    assert.equal(g.edges[0].snap, 'off');
    assert.equal(g.warnings.length, 0);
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
