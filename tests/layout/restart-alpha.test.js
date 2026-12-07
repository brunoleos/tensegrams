// Calor do reinício depois de uma edição (src/layout/restart-alpha.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restartAlpha, DEFAULT_REFLOW_KICK } from '../../src/layout/restart-alpha.js';

const ids = (...a) => new Set(a);

test('sessão em movimento passa o calor que tem', () => {
  assert.equal(restartAlpha({ atRest: false, prevAlpha: 0.37, prevIds: ids('a'), nextIds: ids() }), 0.37);
});

test('parada, nada saiu (nó novo, atributo): reinicia fria, mesmo com calor sobrando', () => {
  assert.equal(restartAlpha({ atRest: true, prevAlpha: 0.2, prevIds: ids('a', 'b'), nextIds: ids('a', 'b', 'z') }), 0);
});

test('parada e algum nó saiu: calor de reorganização (padrão ou da config)', () => {
  assert.equal(restartAlpha({ atRest: true, prevAlpha: 0.003, prevIds: ids('a', 'b'), nextIds: ids('b') }), DEFAULT_REFLOW_KICK);
  assert.equal(restartAlpha({ atRest: true, prevAlpha: 0.003, prevIds: ids('a', 'b'), nextIds: ids('b'), reflowKick: 0.3 }), 0.3);
});
