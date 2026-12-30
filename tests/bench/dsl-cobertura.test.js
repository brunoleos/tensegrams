// A suíte da DSL (bench/dsl): nada da linguagem fica sem cena, e as cenas de uma
// possibilidade por vez e as de valor errado cumprem as specs. As de pares estão em
// dsl-pares.test.js.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONJUNTOS, pares, paresDe, paresPossiveis } from '../../bench/dsl/conjuntos.mjs';
import { EIXOS } from '../../bench/dsl/eixos.mjs';
import { exigido, faltando, usado } from '../../bench/dsl/cobertura.mjs';
import { contar, rodarCena } from '../../bench/dsl/rodar.mjs';
import { conferir } from '../../bench/dsl/regras.mjs';
import { desenhar } from '../../bench/desenhar.mjs';

const limites = JSON.parse(readFileSync(new URL('../../bench/dsl/limites.json', import.meta.url), 'utf8'));

describe('nada fica de fora', () => {
  test('toda chave, forma, âncora, estilo e número da config aparece em alguma cena', () => {
    const cenas = ['um', 'pares', 'motor'].flatMap((c) => CONJUNTOS[c]());
    assert.deepEqual(faltando(cenas), []);
    assert.ok(exigido().size > 250);
    // sem as cenas, a conferência acusa: ela não passa por estar vazia
    assert.ok(faltando(cenas.filter((s) => !usado(s).has('região.shape=polygon'))).includes('região.shape=polygon'));
  });

  test('todo par de valores que faz sentido está junto em alguma cena', () => {
    const juntos = new Set(pares().flatMap(paresDe));
    assert.deepEqual([...paresPossiveis()].filter((p) => !juntos.has(p)), []);
    for (const [eixo, valores] of Object.entries(EIXOS)) for (const v of valores) assert.ok([...juntos].some((p) => p.includes(`${eixo}=${v}`)), `${eixo}=${v}`);
  });
});

describe('as regras acusam um desenho estragado', () => {
  const d = () => desenhar('connections:\n  - [a, b]\n  - [c, d]\nregions:\n  z: { shape: line, y: 9 * line, anchor: a, k: rigid }\nc: { region: z }\n');
  const acusa = (estraga, regra) => test(regra, () => {
    const x = d();
    assert.deepEqual(conferir(x), []);
    const y = d(); estraga(y);
    assert.ok(conferir(y).some((f) => f.regra === regra), JSON.stringify(conferir(y)));
  });
  const no = (x, id) => x.nodes.find((n) => n.id === id).rect, linha = (x, id) => x.rotas.get(id).points;
  acusa((x) => Object.assign(no(x, 'b'), no(x, 'a')), 'nós não se sobrepõem');
  acusa((x) => { no(x, 'c').y += 200; }, 'região rígida cumprida ou avisada');
  acusa((x) => { linha(x, 'e:a|b')[0].x += 5; linha(x, 'e:a|b')[0].y += 5; }, 'a ponta toca o contorno');
  acusa((x) => { x.edges[0].points[0].x = NaN; }, 'toda coordenada é um número');
  acusa((x) => { x.edges.pop(); }, 'toda ligação à vista é desenhada');
  acusa((x) => { const p = linha(x, 'e:a|b'), [a, z] = [p[0], p.at(-1)]; p.splice(1, 0, { x: a.x + (z.x - a.x) * 0.6, y: a.y + (z.y - a.y) * 0.6 }, { x: a.x + (z.x - a.x) * 0.3, y: a.y + (z.y - a.y) * 0.3 }); }, 'a linha não volta sobre si');
});

describe('nenhuma regra é descumprida em mais cenas do que hoje', () => {
  for (const conjunto of ['um', 'invalidos']) test(conjunto, () => conferirLimites(conjunto, CONJUNTOS[conjunto]().map((s) => rodarCena(s, conjunto))));
});
function conferirLimites(conjunto, cenas) {
  for (const [regra, n] of Object.entries(contar(cenas))) {
    const quais = cenas.filter((s) => s.falhas.some((f) => f.regra === regra)).map((s) => `${s.id}: ${s.falhas.find((f) => f.regra === regra).casos[0]}`);
    assert.ok(n <= (limites[conjunto][regra] || 0), `${regra}: ${n} cenas, e não até ${limites[conjunto][regra] || 0}\n${quais.join('\n')}`);
  }
}
