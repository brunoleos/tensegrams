# depuracao Specification

## ADDED Requirements

### Requirement: O colisor do texto se vê
A camada «Caixas» SHALL mostrar o colisor de cada texto de aresta no lugar do texto, e a camada «Textos» SHALL distinguir os textos para os quais os nós abriram espaço.

Fonte: autor, 2026-12-31 (todo espaçamento à vista); a distinção, proposta do agente, a confirmar.

#### Scenario: Texto que coube na linha
- **WHEN** a camada «Caixas» está ligada e um texto coube na linha
- **THEN** a caixa dele está em volta do texto, e não há caixa vazia em outro lugar
- Teste: `tests/renderer/debug.test.js`

#### Scenario: Texto que pediu espaço
- **WHEN** a camada «Textos» está ligada e os nós abriram espaço para um texto
- **THEN** a marca dele diz isso
- Teste: `tests/renderer/debug.test.js`
