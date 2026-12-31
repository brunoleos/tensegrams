// As cenas da suíte da DSL que juntam possibilidades, os limites da config e as cenas
// reais: nenhuma regra é descumprida em mais cenas do que em bench/dsl/limites.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONJUNTOS } from '../../bench/dsl/conjuntos.mjs';
import { contar, rodarCena } from '../../bench/dsl/rodar.mjs';

const limites = JSON.parse(readFileSync(new URL('../../bench/dsl/limites.json', import.meta.url), 'utf8'));

for (const conjunto of ['pares', 'motor', 'reais']) test(conjunto, () => {
  const cenas = CONJUNTOS[conjunto]().map((s) => rodarCena(s, conjunto));
  for (const [regra, n] of Object.entries(contar(cenas))) {
    const quais = cenas.filter((s) => s.falhas.some((f) => f.regra === regra)).map((s) => s.id);
    assert.ok(n <= (limites[conjunto][regra] || 0), `${regra}: ${n} cenas, e não até ${limites[conjunto][regra] || 0}: ${quais.join(', ')}`);
  }
});
