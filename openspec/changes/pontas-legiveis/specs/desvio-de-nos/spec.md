# Spec Delta

## MODIFIED Requirements

### Requirement: O desvio é curto e tem folga
A rota de desvio SHALL ser a mais curta que mantém a folga `collision.nodePad` em volta dos nós, com o menor número de dobras entre rotas iguais. Em `manhattan`, procura só entre trechos horizontais e verticais; em `straight` e `curved`, em qualquer direção.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24; em qualquer direção, autor, 2026-12-27.

#### Scenario: Vários obstáculos
- **WHEN** há muitos nós entre as pontas
- **THEN** a rota tem o comprimento mínimo e não atravessa nenhum
- Teste: `tests/routing/obstacle-route.test.js`

#### Scenario: Reto com um nó no caminho
- **WHEN** uma aresta `straight` contorna um nó
- **THEN** ela dobra junto à folga dele e segue inclinada, e não em degraus
- Teste: sem teste
