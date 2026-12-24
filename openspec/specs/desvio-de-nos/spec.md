# desvio-de-nos Specification

## Purpose

Manter as arestas fora dos nós que não são suas pontas, também com o diagrama em movimento.

## Requirements

### Requirement: A aresta desvia de nó alheio
Por padrão, uma aresta SHALL contornar todo nó que não é sua ponta nem contém uma delas, nos três estilos.

Fonte: autor, 2026-12-05 (critério 4 do MVP).

#### Scenario: Nó no caminho
- **WHEN** um nó está entre as duas pontas de uma aresta
- **THEN** a aresta o contorna
- Teste: `e2e/18-foreign-node-detour.spec.js`, `e2e/22-mvp-edit-and-detour.spec.js`, `tests/routing/obstacle-route.test.js`

#### Scenario: Desvio desligado
- **WHEN** a configuração usa `collision.avoidNodes: false`
- **THEN** nenhuma aresta desvia
- Teste: `tests/layout/collision.test.js`, `tests/routing/obstacle-route.test.js`

### Requirement: Camada de sobreposição libera a aresta
Uma aresta com `overlap` SHALL poder passar por cima dos nós dessa camada, e continua desviando dos outros.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Aresta e nó na mesma camada
- **WHEN** a aresta e o nó do meio têm uma camada de sobreposição em comum
- **THEN** a aresta passa por cima dele
- Teste: `e2e/18-foreign-node-detour.spec.js`, `tests/integration.test.js`, `tests/layout/collision.test.js`

### Requirement: O desvio é curto e tem folga
A rota de desvio SHALL ser a mais curta entre as de trechos horizontais e verticais que mantêm a folga `collision.nodePad` em volta dos nós, com o menor número de dobras entre rotas iguais. Vale nos três estilos.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Vários obstáculos
- **WHEN** há muitos nós entre as pontas
- **THEN** a rota tem o comprimento mínimo e não atravessa nenhum
- Teste: `tests/routing/obstacle-route.test.js`

### Requirement: O desvio acompanha o movimento
As arestas SHALL ser refeitas a cada passo, a partir da posição dos nós naquele passo. Quando o desvio não cabe no orçamento do quadro (12 ms), ele SHALL ser refeito assim que o motor assenta.

Fonte: autor, 2026-12-05 (bake-off das arestas).

#### Scenario: Arrastar um nó para cima de uma aresta
- **WHEN** o usuário arrasta um nó até o caminho de uma aresta
- **THEN** ela desvia antes de o diagrama assentar
- Teste: `e2e/22-mvp-edit-and-detour.spec.js`

#### Scenario: Quadro acima do orçamento
- **WHEN** o desvio de uma cena grande passa de 12 ms por quadro
- **THEN** ele é refeito quando o motor assenta
- Teste: sem teste
