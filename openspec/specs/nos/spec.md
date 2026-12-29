# nos Specification

## Purpose

Desenhar cada nó com a forma, o texto e o detalhe declarados, ocupando uma caixa previsível.

## Requirements

### Requirement: A forma desenhada é a declarada
`shape` SHALL aceitar `rect` (padrão), `circle`, `diamond`, `polygon` e `star`, inscritos na caixa do nó e encostados nos quatro lados. `sides` dá os lados do polígono (6) ou as pontas da estrela (5), de 3 a 24.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Cada forma
- **WHEN** um nó declara uma das formas
- **THEN** a forma aparece inscrita na caixa do nó
- Teste: `e2e/29-node-shapes.spec.js`, `tests/shapes/outline.test.js`, `tests/renderer/nodes.test.js`

#### Scenario: Forma ou lados inválidos
- **WHEN** `shape` ou `sides` traz um valor que não existe
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/measures-ir.test.js`

### Requirement: O texto cabe dentro da forma
No tamanho automático, a caixa SHALL crescer até o texto caber dentro da forma, e o círculo é quadrado. Tamanho declarado vale como está.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Losango com texto
- **WHEN** um losango com texto que passa do mínimo não declara `size`
- **THEN** a caixa tem área maior que a de um retângulo com o mesmo texto
- Teste: `tests/dsl/measures-ir.test.js`, `tests/shapes/outline.test.js`

### Requirement: Container é sempre retângulo
Um container SHALL ser desenhado como retângulo.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Forma num container
- **WHEN** um nó com filhos declara `shape`
- **THEN** sai um aviso e ele é desenhado como retângulo
- Teste: `tests/dsl/measures-ir.test.js`

### Requirement: O nó ocupa a caixa mais a folga
Para não sobrepor e para o desvio de arestas, o nó SHALL ocupar a caixa envolvente da forma mais a folga `collision.nodePad`, de 1,5 linha por padrão.

Fonte: especificação aprovada em 2026-12-07; valor padrão, proposta do agente aceita.

#### Scenario: Folga entre nós em repouso
- **WHEN** dois nós que não podem se sobrepor assentam lado a lado
- **THEN** a distância entre as caixas respeita a folga dos dois
- Teste: `tests/layout/adapters/live.test.js`, `tests/physics/collision.test.js`

### Requirement: Detalhe que só aparece de perto
`detail` SHALL ser um texto sob o rótulo de um nó sem filhos à vista, visível só a partir de 2,5 vezes o tamanho de leitura na tela, e MUST NOT entrar no tamanho do nó.

Fonte: autor, 2026-12-12.

#### Scenario: Aproximar um nó com detalhe
- **WHEN** o nó passa de 2,5 na tela
- **THEN** o detalhe aparece e o nó não muda de tamanho
- Teste: `e2e/26-view.spec.js`, `tests/renderer/nodes.test.js`

#### Scenario: Detalhe que não cabe
- **WHEN** o texto é maior que o espaço sob o rótulo
- **THEN** ele é cortado com reticências
- Teste: `tests/renderer/nodes.test.js`

#### Scenario: Detalhe que não é texto
- **WHEN** `detail` recebe uma lista ou um mapa
- **THEN** sai um aviso e o detalhe não existe
- Teste: `tests/dsl/measures-ir.test.js`
