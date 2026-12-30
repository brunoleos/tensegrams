# visoes Specification

## Purpose

Mostrar e esconder partes do diagrama por camada, sem quebrar as ligações.

## Requirements

### Requirement: Filtro por camada
Desligar uma camada de visão (`viewLayers`) SHALL tirar da cena os nós e as arestas que só pertencem a camadas desligadas. Os membros de um container escondido passam ao ancestral visível mais próximo.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Esconder uma camada
- **WHEN** o usuário desliga o chip de uma camada
- **THEN** os nós dela saem do desenho
- Teste: `e2e/09-overlap-and-context.spec.js`, `tests/layout/layer-filter.test.js`

#### Scenario: Camada de uma aresta
- **WHEN** a única camada de uma aresta é desligada
- **THEN** a aresta some, e os nós dela ficam
- Teste: `tests/layout/layer-filter.test.js`

#### Scenario: Região de um container escondido
- **WHEN** um container com uma região é escondido, e os membros não
- **THEN** a região continua a valer para eles, e não age nos outros nós
- Teste: `tests/layout/layer-filter.test.js`

#### Scenario: Nó em duas camadas
- **WHEN** só uma das camadas do nó é desligada
- **THEN** o nó continua visível
- Teste: `e2e/09-overlap-and-context.spec.js`, `tests/layout/layer-filter.test.js`

### Requirement: Nós sem camada
Quando há nós com e sem camada, SHALL aparecer o chip «(sem camada)».

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Mistura
- **WHEN** parte dos nós não declara camada
- **THEN** o chip aparece e esconde só esses nós
- Teste: `e2e/09-overlap-and-context.spec.js`, `tests/layout/layer-filter.test.js`

### Requirement: Aresta de nó escondido
Quando uma camada desligada esconde a ponta de uma aresta, ela SHALL sumir com `onHidden: omit`, o padrão, ou passar ao ancestral visível com `onHidden: promote`; sem ancestral visível, some. Aresta com as duas pontas à vista MUST NOT sumir, nem laço, a não ser pela própria camada. Recolher um container não usa `onHidden`.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Padrão
- **WHEN** o nó de uma ponta é escondido
- **THEN** a aresta some
- Teste: `e2e/09-overlap-and-context.spec.js`, `tests/layout/layer-filter.test.js`

#### Scenario: Laço de nó visível
- **WHEN** uma camada de outro nó é desligada
- **THEN** o laço continua desenhado
- Teste: `tests/layout/layer-filter.test.js`

#### Scenario: Promover
- **WHEN** a aresta declara `onHidden: promote`
- **THEN** ela termina no ancestral visível mais próximo
- Teste: `e2e/09-overlap-and-context.spec.js`, `tests/dsl/unified-model.test.js`
