# Spec Delta

## MODIFIED Requirements

### Requirement: O desvio é curto e tem folga
A rota de desvio SHALL ser a de menor custo de cabo que mantém a folga `collision.nodePad` em volta dos nós. Em `manhattan`, procura só entre trechos horizontais e verticais; em `straight` e `curved`, em qualquer direção. MUST NOT voltar sobre si mesma.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24; em qualquer direção, autor, 2026-12-27; custo do cabo e não voltar sobre si, proposta do agente aceita em 2026-12-29.

#### Scenario: Vários obstáculos
- **WHEN** há muitos nós entre as pontas
- **THEN** a rota tem o custo mínimo, de comprimento e dobras, e não atravessa nenhum
- Teste: `tests/routing/modes.test.js`, `tests/routing/search.test.js`

#### Scenario: Reto com um nó no caminho
- **WHEN** uma aresta `straight` contorna um nó
- **THEN** ela dobra junto à folga dele e segue inclinada, e não em degraus
- Teste: `tests/routing/modes.test.js`, `tests/routing/search.test.js`

#### Scenario: Corredor entre o toco e o nó
- **WHEN** o caminho mais curto chega ao nó por dentro do toco
- **THEN** a rota não passa do toco para voltar sobre ele
- Teste: `tests/routing/search.test.js`
