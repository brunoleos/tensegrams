import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { LINE } from '../../src/dsl/text-metrics.js';
import { parseConfig, CONFIG_PLACEHOLDER } from '../../src/dsl/config.js';

describe('parseConfig', () => {
  test('empty input returns empty options', () => {
    const r = parseConfig('');
    assert.deepEqual(r.options, {});
    assert.deepEqual(r.errors, []);
  });

  test('whitespace-only input returns empty options', () => {
    const r = parseConfig('   \n  \t ');
    assert.deepEqual(r.options, {});
  });

  test('parses valid YAML mapping', () => {
    const r = parseConfig(`live:\n  damping: 0.5\n  collision: false\n`);
    assert.deepEqual(r.options, { live: { damping: 0.5, collision: false } });
    assert.deepEqual(r.errors, []);
  });

  test('reports YAML syntax error', () => {
    const r = parseConfig('a: [unclosed');
    assert.equal(r.options.a, undefined);
    assert.ok(r.errors.length >= 1);
    assert.match(r.errors[0].msg, /config inválido/);
  });

  test('rejects sequences at the top level', () => {
    const r = parseConfig('- 1\n- 2\n');
    assert.ok(r.errors.some(e => /mapa YAML/.test(e.msg)));
  });

  test('rejects null', () => {
    const r = parseConfig('null');
    assert.ok(r.errors.length >= 1);
  });

  test('rejects scalar primitives', () => {
    const r = parseConfig('42');
    assert.ok(r.errors.length >= 1);
  });

  test('keeps unknown keys (forward-compat)', () => {
    const r = parseConfig(`future:\n  x: 1\n`);
    assert.deepEqual(r.options, { future: { x: 1 } });
  });

  test('placeholder snippet is itself valid YAML', () => {
    const r = parseConfig(CONFIG_PLACEHOLDER);
    assert.deepEqual(r.errors, []);
    assert.ok(r.options.live);
    assert.equal(typeof r.options.live.damping, 'number');
  });

  test('comprimentos em line viram número; o resto fica como veio', () => {
    const r = parseConfig(`collision:\n  nodePad: 1.25 * line\n  weight: 0.3\nrouter:\n  cornerRadius: 0\nlive:\n  centerReach: 100 * line\n`);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.warnings, []);
    assert.deepEqual(r.options.collision, { nodePad: 1.25 * LINE, weight: 0.3 });
    assert.equal(r.options.router.cornerRadius, 0);
    assert.equal(r.options.live.centerReach, 100 * LINE);
  });

  test('comprimento com número solto é pixel (P8): aviso, e vale o padrão', () => {
    const r = parseConfig(`collision:\n  nodePad: 20\n  weight: 0.3\nrouter:\n  cornerRadius: 2 * line + 3\nlive:\n  centerReach: a.width\n`); // p8: de propósito
    assert.deepEqual(r.options.collision, { weight: 0.3 });
    assert.ok(!('cornerRadius' in r.options.router));
    assert.ok(!('centerReach' in r.options.live));
    assert.ok(r.warnings.some((e) => /collision\.nodePad: comprimento sem referência/.test(e.msg)));
    assert.ok(r.warnings.some((e) => /router\.cornerRadius: .*mistura comprimento com número solto/.test(e.msg)));
    assert.ok(r.warnings.some((e) => /live\.centerReach: "a\.width" não existe na config/.test(e.msg)));
  });

  test('a config só conhece line: outra referência avisa e vale o padrão', () => {
    const r = parseConfig(`collision:\n  nodePad: 2 * col\n`);
    assert.deepEqual(r.options.collision, {});
    assert.ok(r.warnings.some((e) => /collision\.nodePad: "col" não existe na config \(só line\)/.test(e.msg)), JSON.stringify(r.warnings));
  });
  test('router.*.endpoints: valor inválido e chave desconhecida avisam e saem', () => {
    const r = parseConfig('router:\n  endpoints: { angle: 120, collide: true, foo: 1 }\n  orthogonal:\n    endpoints: { mode: rigid, size: 2 }\n');
    assert.ok(r.warnings.some((w) => /router\.endpoints\.angle: graus/.test(w.msg)), JSON.stringify(r.warnings));
    assert.ok(r.warnings.some((w) => /router\.endpoints\.foo: chave desconhecida/.test(w.msg)));
    assert.deepEqual(r.options.router.endpoints, { collide: true });
    assert.deepEqual(r.options.router.orthogonal.endpoints, { mode: 'rigid', size: 2 });
    assert.equal(r.warnings.length, 2);
  });
});
