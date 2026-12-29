# Spec Delta

## MODIFIED Requirements

### Requirement: O desvio é curto e tem folga
A rota de desvio SHALL ser a mais curta que mantém a folga `collision.nodePad` em volta dos nós, em que cada dobra conta como uma linha de texto. Em `manhattan`, procura só entre trechos horizontais e verticais; em `straight` e `curved`, em qualquer direção.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24; em qualquer direção, autor, 2026-12-27; peso da dobra, proposta do agente, substituída no change aresta-e-um-cabo.

#### Scenario: Vários obstáculos
- **WHEN** há muitos nós entre as pontas
- **THEN** a rota tem o custo mínimo, de comprimento e dobras, e não atravessa nenhum
- Teste: `tests/routing/modes.test.js`, `tests/routing/search.test.js`

#### Scenario: Reto com um nó no caminho
- **WHEN** uma aresta `straight` contorna um nó
- **THEN** ela dobra junto à folga dele e segue inclinada, e não em degraus
- Teste: `tests/routing/modes.test.js`, `tests/routing/search.test.js`
