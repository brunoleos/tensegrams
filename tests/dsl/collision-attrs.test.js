import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildIR } from '../../src/dsl/ir.js';
import { parse } from '../../src/dsl/parser.js';

// Sobreposição (docs/ESPECIFICACAO.md, S1–S5): `overlap` e `weight` no nó,
// `overlap` na aresta; `nodeLayers` saiu com aviso de migração.
describe('overlap e weight na IR', () => {
  test('nó: overlap vira Set de camadas; sem overlap, Set vazio', () => {
    const ir = buildIR(parse(`a:\n  overlap: [vidro, rede]\nb:\n  label: B\n`));
    assert.deepEqual([...ir.nodes.find(n => n.id === 'a').overlap], ['vidro', 'rede']);
    assert.equal(ir.nodes.find(n => n.id === 'b').overlap.size, 0);
  });

  test('nó: weight em [0, 1]; sem weight, null (usa o padrão da config)', () => {
    const ir = buildIR(parse(`a:\n  weight: 0.25\nb:\n  label: B\n`));
    assert.equal(ir.nodes.find(n => n.id === 'a').weight, 0.25);
    assert.equal(ir.nodes.find(n => n.id === 'b').weight, null);
    assert.equal(ir.warnings.length, 0);
  });

  test('nó: weight fora de [0, 1] é grampeado com aviso; não numérico vira padrão com aviso', () => {
    const ir = buildIR(parse(`a:\n  weight: 3\nb:\n  weight: -1\nc:\n  weight: muito\n`));
    const w = (id) => ir.nodes.find(n => n.id === id).weight;
    assert.equal(w('a'), 1);
    assert.equal(w('b'), 0);
    assert.equal(w('c'), null);
    assert.equal(ir.warnings.filter(x => /weight em/.test(x.msg)).length, 3);
  });

  test('aresta: overlap vira Set de camadas', () => {
    const ir = buildIR(parse(`connections:\n  - [a, b]\n? [a, b]\n: { overlap: [vidro] }\n`));
    assert.deepEqual([...ir.edges[0].overlap], ['vidro']);
  });

  test('nodeLayers no nó: ignorado, com aviso de migração para overlap/weight', () => {
    const ir = buildIR(parse(`a:\n  nodeLayers: { grp: 1 }\n`));
    const n = ir.nodes.find(x => x.id === 'a');
    assert.equal(n.overlap.size, 0);
    assert.equal(n.weight, null);
    const msg = ir.warnings.map(w => w.msg).join('\n');
    assert.match(msg, /nodeLayers saiu/);
    assert.match(msg, /overlap/);
    assert.match(msg, /weight/);
  });

  test('nodeLayers na aresta: ignorado, com aviso de migração para overlap', () => {
    const ir = buildIR(parse(`connections:\n  - [a, b]\n? [a, b]\n: { nodeLayers: [x] }\n`));
    assert.equal(ir.edges[0].overlap.size, 0);
    assert.ok(ir.warnings.some(w => /nodeLayers saiu/.test(w.msg) && /overlap/.test(w.msg)));
  });

  test('edgeLayers on a node is rejected as unknown attr (warning)', () => {
    const ir = buildIR(parse(`a:\n  edgeLayers: [z]\n`));
    assert.ok(ir.warnings.some(w => /atributo desconhecido em "a": edgeLayers/.test(w.msg)));
  });
});
