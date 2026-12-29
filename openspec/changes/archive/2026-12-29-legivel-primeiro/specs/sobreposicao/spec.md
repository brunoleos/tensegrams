# Spec Delta

## MODIFIED Requirements

### Requirement: Ninguém se sobrepõe por padrão
Nós, containers e textos de aresta MUST NOT se sobrepor, seja qual for a regra declarada. Só a camada de sobreposição e nós fixados pela pessoa liberam. `live.collision: false` desliga a regra, para experimento.

Fonte: autor, 2026-12-07 e 2026-12-24.

#### Scenario: Folhas
- **WHEN** dois nós começam um sobre o outro
- **THEN** ao assentar, estão separados
- Teste: `tests/layout/adapters/live.test.js`, `tests/layout/collision.test.js`, `e2e/05-layouts-and-routers.spec.js`

#### Scenario: Folha e container alheio
- **WHEN** um nó começa sobre um container a que não pertence
- **THEN** ele é empurrado para fora
- Teste: `e2e/09-overlap-and-context.spec.js`, `tests/layout/adapters/live.test.js`

#### Scenario: Separação desligada
- **WHEN** a configuração usa `live.collision: false`
- **THEN** os nós podem ficar sobrepostos, sem aviso
- Teste: `tests/layout/adapters/live.test.js`, `tests/layout/conflicts.test.js`

#### Scenario: Nó livre e texto de aresta
- **WHEN** um nó livre começa sobre o texto de uma aresta
- **THEN** ao assentar, o texto está à vista inteiro
- Teste: `tests/layout/edge-texts.test.js`

#### Scenario: Dois textos
- **WHEN** duas arestas entre o mesmo par de nós têm texto
- **THEN** os dois textos ficam à vista, sem se tocar
- Teste: `tests/layout/edge-texts.test.js`
