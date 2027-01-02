import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONJUNTOS } from '../../bench/dsl/conjuntos.mjs';
import { rodarCena } from '../../bench/dsl/rodar.mjs';

const { motor: limites } = JSON.parse(readFileSync(new URL('../../bench/dsl/limites.json', import.meta.url), 'utf8'));

// Um teste por bloco da config. As regras de limites.json, que algumas cenas ainda descumprem,
// contam no fim.
export function conferirLimites(blocos) {
  const cenas = CONJUNTOS.motor(), toleradas = new Map();
  for (const bloco of blocos) test(bloco, () => {
    const dele = cenas.filter((s) => s.id.startsWith(`${bloco}.`));
    assert.ok(dele.length, 'nenhuma cena');
    const falhas = dele.map((s) => rodarCena(s, 'motor')).flatMap((s) => s.falhas.map((f) => ({ regra: f.regra, diz: `${s.id}: ${f.regra}: ${f.casos[0]}` })));
    for (const { regra, diz } of falhas) if (limites[regra]) toleradas.set(regra, [...(toleradas.get(regra) || []), diz]);
    assert.deepEqual(falhas.filter(({ regra }) => !limites[regra]).map(({ diz }) => diz), []);
  });
  test('as que ainda descumprem uma regra não aumentam', () => { for (const [regra, l] of toleradas) assert.ok(l.length <= limites[regra], l.join('\n')); });
}
