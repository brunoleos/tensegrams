# pontas-de-aresta — delta

## ADDED Requirements

### Requirement: A ponta pode pousar no título
A aresta que termina num container SHALL poder pousar no título dele. Por fora, ela toca a borda do container, também onde o título encosta. Por dentro, onde o título está no caminho até a borda, ela pousa nele, e MUST NOT passar por cima.

Fonte: autor, 2026-12-30 («mas pode se conectar a ele»); onde ela pousa, proposta do agente aceita em 2026-12-30.

#### Scenario: De fora, por cima
- **WHEN** uma aresta chega por cima a um container pequeno, em que o título ocupa o meio do lado
- **THEN** ela toca a borda do container ali, com a seta à vista
- Teste: `tests/routing/titles.test.js`

#### Scenario: De dentro, por baixo do título
- **WHEN** um membro liga ao próprio container pelo lado de cima, e o título está no caminho
- **THEN** a seta para no lado de baixo do título
- Teste: `tests/routing/titles.test.js`
