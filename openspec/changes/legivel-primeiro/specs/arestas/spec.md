# Spec Delta

## MODIFIED Requirements

### Requirement: Texto na aresta
Uma aresta SHALL poder ter um texto, que ocupa espaço como um nó e afasta os outros. A aresta passa por ele, com a linha escondida sob o texto. O texto não é um nó da descrição: não tem id, não recebe ligação e não entra em região.

Fonte: autor, 2026-12-24.

#### Scenario: Aresta com `label`
- **WHEN** a aresta declara `label`
- **THEN** o texto aparece sobre a linha, que não passa por trás dele
- Teste: `tests/renderer/edges.test.js`

#### Scenario: Texto mais largo que a distância
- **WHEN** o texto não cabe entre os dois nós na folga padrão
- **THEN** os nós livres se afastam até ele caber
- Teste: `tests/layout/edge-texts.test.js`

## ADDED Requirements

### Requirement: O texto fica entre os dois nós
O texto SHALL ficar entre os dois nós que a aresta liga. No laço, fica no arco, do lado de fora do nó.

Fonte: autor, 2026-12-24; texto do laço, proposta do agente aceita.

#### Scenario: Decisão com duas saídas
- **WHEN** um losango de uma região ordenada de cima para baixo tem as saídas «sim» e «não»
- **THEN** cada texto fica abaixo do losango e acima do nó a que leva
- Teste: `tests/layout/edge-texts.test.js`

#### Scenario: Laço com texto
- **WHEN** um nó tem um laço com texto
- **THEN** o texto fica junto ao arco, e nenhum nó o cobre
- Teste: `tests/layout/edge-texts.test.js`
