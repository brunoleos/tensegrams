# medidas — delta

## MODIFIED Requirements

### Requirement: Tamanho automático pelo texto
Sem `size`, o nó SHALL ter o tamanho do texto mais a margem, nunca menor que o mínimo: 9 × 3 linhas no retângulo e 3 × 3 nas outras formas. No navegador o texto é medido com a fonte real. Ele ainda cresce se as pontas das suas arestas não cabem (spec `pontas-de-aresta`); quem cita o tamanho dele recebe o de antes.

Fonte: autor, 2026-12-12, 2026-12-13 e 2027-01-01 (o nó cresce pelas pontas); o que recebe quem o cita, agente, aceito em 2027-01-02.

#### Scenario: Rótulos curtos
- **WHEN** dois nós retangulares têm rótulos curtos
- **THEN** os dois ficam no tamanho mínimo, iguais
- Teste: `tests/dsl/text-metrics.test.js`, `e2e/24-measures.spec.js`

#### Scenario: Rótulo longo ou de várias linhas
- **WHEN** o rótulo não cabe no mínimo
- **THEN** o nó cresce até o texto caber
- Teste: `tests/dsl/text-metrics.test.js`, `e2e/24-measures.spec.js`

#### Scenario: Tamanho de um nó que cresceu pelas pontas
- **WHEN** `b` tem a altura de `a`, e `a` cresce para as suas pontas caberem
- **THEN** `b` fica com a altura que `a` tinha antes
- Teste: `tests/layout/corridor.test.js`
