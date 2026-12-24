# Spec Delta

## MODIFIED Requirements

### Requirement: O nó ocupa a caixa mais a folga
Para não sobrepor e para o desvio de arestas, o nó SHALL ocupar a caixa envolvente da forma mais a folga `collision.nodePad`, de 1,5 linha por padrão.

Fonte: especificação aprovada em 2026-12-07; valor padrão, proposta do agente a confirmar.

#### Scenario: Folga entre nós em repouso
- **WHEN** dois nós que não podem se sobrepor assentam lado a lado
- **THEN** a distância entre as caixas respeita a folga dos dois
- Teste: `tests/layout/adapters/live.test.js`, `tests/physics/collision.test.js`
