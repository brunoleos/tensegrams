import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  knownChildrenAt,
  defaultForChild,
  helpForChild,
} from '../../src/controls/config-schema.js';

describe('knownChildrenAt — schema discoverability', () => {
  test('root lists every top-level option', () => {
    const got = knownChildrenAt([]);
    for (const k of ['live', 'collision']) {
      assert.ok(got.includes(k), `root should include ${k}`);
    }
  });

  test('collision lists nodePad, avoidNodes and weight', () => {
    const got = knownChildrenAt(['collision']);
    for (const k of ['nodePad', 'avoidNodes', 'weight']) assert.ok(got.includes(k), `expected ${k}`);
  });

  test('live lists every live knob', () => {
    const got = knownChildrenAt(['live']);
    for (const k of ['center', 'damping', 'collision', 'collisionK']) {
      assert.ok(got.includes(k), `expected live.${k}`);
    }
  });

  test('router só expõe cornerRadius (router.padding saiu: nenhum router o lia)', () => {
    assert.deepEqual(knownChildrenAt(['router']), ['cornerRadius']);
  });
});

describe('defaultForChild — placeholder values', () => {
  test('leaf returns schema default (number knob)', () => {
    assert.equal(defaultForChild(['live'], 'damping'), 0.82);
  });

  test('collision pad leaves return their schema defaults', () => {
    assert.equal(defaultForChild(['collision'], 'nodePad'), '0.75 * line');
  });

  test('intermediate returns empty object', () => {
    assert.deepEqual(defaultForChild([], 'live'), {});
    assert.deepEqual(defaultForChild([], 'collision'), {});
  });
});

describe('helpForChild — explanation strings', () => {
  test('leaf returns schema help', () => {
    const s = helpForChild(['live'], 'damping');
    assert.match(s, /amortecimento/i); // Portuguese
  });

  test('intermediate returns fallback text', () => {
    const s = helpForChild([], 'live');
    assert.match(s, /objeto/i);
  });

  test('collision pad leaf returns schema help', () => {
    assert.match(helpForChild(['collision'], 'nodePad'), /nós/i);
  });
});

describe('lineCoefficient (editor de comprimento da config)', () => {
  test('lê "n * line" e recusa o resto', async () => {
    const { lineCoefficient } = await import('../../src/controls/config-editor.js');
    assert.equal(lineCoefficient('0.75 * line'), 0.75);
    assert.equal(lineCoefficient(' 2*line '), 2);
    assert.equal(lineCoefficient('-.5 * line'), -0.5);
    assert.equal(lineCoefficient('line'), null);
    assert.equal(lineCoefficient('12'), null);
    assert.equal(lineCoefficient('2 * a.width'), null);
  });
});
