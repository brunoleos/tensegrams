import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONJUNTOS } from '../../bench/dsl/conjuntos.mjs';
import { rodarCena } from '../../bench/dsl/rodar.mjs';

// Um teste por bloco da config.
export function conferirLimites(blocos) {
  const cenas = CONJUNTOS.motor();
  for (const bloco of blocos) test(bloco, () => {
    const dele = cenas.filter((s) => s.id.startsWith(`${bloco}.`));
    assert.ok(dele.length, 'nenhuma cena');
    assert.deepEqual(dele.map((s) => rodarCena(s, 'motor')).flatMap((s) => s.falhas.map((f) => `${s.id}: ${f.regra}: ${f.casos[0]}`)), []);
  });
}
