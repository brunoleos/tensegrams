import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument } from 'yaml';
import { LINE } from '../../src/dsl/text-metrics.js';
import { CONFIG_TEXT } from '../../src/dsl/config-default.js';
import { parseConfig, completeConfig, editConfig, readRaw, DEFAULT_CONFIG, DEFAULT_RAW } from '../../src/dsl/config.js';

const has = (r, re) => assert.ok(r.warnings.some((w) => re.test(w.msg)), JSON.stringify(r.warnings));

describe('parseConfig: os valores em uso', () => {
  test('texto vazio vale os padrões', () => {
    for (const t of ['', '   \n  \t ', undefined]) assert.deepEqual(parseConfig(t), { options: DEFAULT_CONFIG, errors: [], warnings: [] });
  });

  test('o texto dos padrões não tem erro nem aviso, e dá os padrões', () => {
    assert.deepEqual(parseConfig(CONFIG_TEXT), { options: DEFAULT_CONFIG, errors: [], warnings: [] });
    assert.equal(DEFAULT_CONFIG.collision.nodePad, 1.5 * LINE);
  });

  test('o que o usuário escreve troca só aquela chave', () => {
    const r = parseConfig('live:\n  damping: 0.5\n  collision: false\n');
    assert.deepEqual(r.options, { ...DEFAULT_CONFIG, live: { ...DEFAULT_CONFIG.live, damping: 0.5, collision: false } });
    assert.equal(DEFAULT_CONFIG.live.damping, DEFAULT_RAW.live.damping, 'os padrões não mudam junto');
  });

  test('YAML quebrado ou que não é mapa: erro, e valem os padrões', () => {
    for (const [t, re] of [['a: [unclosed', /config inválido/], ['- 1\n- 2\n', /mapa YAML/], ['null', /mapa YAML/], ['42', /mapa YAML/]]) {
      const r = parseConfig(t);
      assert.match(r.errors[0].msg, re);
      assert.deepEqual(r.options, DEFAULT_CONFIG);
    }
  });

  test('chave que o app não lê avisa e é ignorada; o resto vale', () => {
    const r = parseConfig('future:\n  x: 1\nlive:\n  dampng: 0.4\n  center: 0.02\n  cabo: 9\n');
    has(r, /future não existe/);
    has(r, /live\.dampng não existe \(você quis dizer "damping"\?\)/);
    has(r, /live\.cabo não existe/);
    assert.equal(r.warnings.length, 3);
    assert.deepEqual(r.options, { ...DEFAULT_CONFIG, live: { ...DEFAULT_CONFIG.live, center: 0.02 } });
  });

  test('lista, inteiro e comprimento com mínimo: o que não vale avisa', () => {
    const ok = parseConfig('router: { clearance: [0.9, 0.1], stubHead: 1 * arrow }\ncurve: { samples: 20 }\nlive: { slack: 1 * line }\n');
    assert.deepEqual([ok.warnings, ok.options.router.clearance, ok.options.curve.samples, ok.options.live.slack], [[], [0.9, 0.1], 20, LINE]);
    const bad = parseConfig('router: { clearance: [0.9, 2], stubHead: 1 }\ncurve: { samples: 2.5 }\nlive: { slack: 0 }\n');
    has(bad, /router\.clearance: .* não vale \(lista de números de 0 a 1\)/);
    has(bad, /router\.stubHead: comprimento sem referência/);
    has(bad, /curve\.samples: "2.5" não vale \(número inteiro de 1 a 100\)/);
    has(bad, /live\.slack: precisa ser ao menos 0.01 \* line/);
    assert.deepEqual(bad.options, DEFAULT_CONFIG);
    has(parseConfig('router: { clearance: [] }'), /router\.clearance/);
  });

  test('valor de tipo errado ou fora dos limites avisa, e vale o padrão', () => {
    const r = parseConfig('live: { damping: 3, collision: talvez, interactionMode: gelado, center: "0,9" }\ncollision: 4\n');
    has(r, /live\.damping: "3" não vale \(número de 0 a 1\)/);
    has(r, /live\.collision: "talvez" não vale/);
    has(r, /live\.interactionMode: "gelado" não vale \(frozen \| flow\)/);
    has(r, /live\.center: "0,9" não vale/);
    has(r, /collision deve ser um mapa/);
    assert.deepEqual(r.options, DEFAULT_CONFIG);
  });

  test('chave sem valor vale o padrão, sem aviso', () => {
    assert.deepEqual(parseConfig('live:\n  damping:\ncollision:\n'), { options: DEFAULT_CONFIG, errors: [], warnings: [] });
  });
});

describe('comprimentos (P8)', () => {
  test('em line viram número', () => {
    const r = parseConfig('collision:\n  nodePad: 1.25 * line\nlive:\n  centerReach: 100 * line\n');
    assert.deepEqual(r.warnings, []);
    assert.equal(r.options.collision.nodePad, 1.25 * LINE);
    assert.equal(r.options.live.centerReach, 100 * LINE);
  });

  test('número solto é pixel: aviso, e vale o padrão', () => {
    const r = parseConfig('collision:\n  nodePad: 20\nlive:\n  centerReach: 2 * line + 3\n'); // p8: de propósito
    has(r, /collision\.nodePad: comprimento sem referência/);
    has(r, /live\.centerReach: .*mistura comprimento com número solto/);
    assert.deepEqual(r.options, DEFAULT_CONFIG);
  });

  test('a config só conhece line: outra referência avisa', () => {
    const r = parseConfig('collision:\n  nodePad: 2 * col\nlive:\n  centerReach: a.width\n');
    has(r, /collision\.nodePad: "col" não existe na config \(só line\)/);
    has(r, /live\.centerReach: "a\.width" não existe na config/);
  });
});

test('a força do cabo está na config, e não pode ser negativa', () => {
  assert.match(completeConfig(''), /\n  tension: 8 #/);
  assert.equal(parseConfig('live: { tension: 0 }').options.live.tension, 0);
  const r = parseConfig('live: { tension: -1 }');
  assert.equal(r.options.live.tension, DEFAULT_CONFIG.live.tension);
  has(r, /live\.tension: "-1" não vale/);
});

describe('completeConfig: a config está sempre completa', () => {
  test('sem texto, é o dos padrões, que a biblioteca escreve igual', () => {
    assert.equal(completeConfig(''), CONFIG_TEXT);
    assert.equal(parseDocument(CONFIG_TEXT).toString({ lineWidth: 0 }), CONFIG_TEXT);
  });

  test('completa: o que o usuário escreveu fica, com comentários e ordem', () => {
    const t = completeConfig('# minha\nlive:\n  damping: 0.5 # devagar\n  center:\ncollision: { weight: 1 }\n');
    assert.match(t, /^# minha\nlive:\n  damping: 0\.5 # devagar\n  center: 0\.004\n/);
    assert.ok(t.indexOf('live:') < t.indexOf('\ncollision:'), t);
    const r = parseConfig(t);
    assert.deepEqual(r.warnings, []);
    assert.deepEqual(r.options, { ...DEFAULT_CONFIG, live: { ...DEFAULT_CONFIG.live, damping: 0.5 }, collision: { ...DEFAULT_CONFIG.collision, weight: 1 } });
    assert.equal(completeConfig(t), t, 'completar de novo não muda nada');
  });

  test('completa e do jeito do usuário: o texto não muda um caractere', () => {
    const t = CONFIG_TEXT.replace('weight: 0.5', 'weight:    0.5   # alinhado à mão');
    assert.equal(completeConfig(t), t);
  });

  test('chave que o app não lê fica no texto', () => {
    assert.match(completeConfig('velha: 1\n'), /^velha: 1\n/);
  });

  test('YAML quebrado fica como está', () => {
    for (const t of ['live: {', '- 1\n']) assert.equal(completeConfig(t), t);
    assert.equal(readRaw('live: {'), null);
  });
});

describe('editConfig: uma chave de cada vez', () => {
  test('troca o valor e deixa o resto igual, com o comentário da linha', () => {
    const t = editConfig(CONFIG_TEXT, ['collision', 'nodePad'], '2 * line');
    assert.equal(t, CONFIG_TEXT.replace('nodePad: 1.5 * line', 'nodePad: 2 * line'));
  });

  test('undefined tira a chave, e o bloco que ficou vazio', () => {
    const t = editConfig(`${CONFIG_TEXT}velho:\n  bloco:\n    x: 1\n`, ['velho', 'bloco', 'x'], undefined);
    assert.equal(t, CONFIG_TEXT);
  });

  test('com o YAML quebrado, não mexe', () => {
    assert.equal(editConfig('live: {', ['live', 'damping'], 0.5), 'live: {');
  });
});
