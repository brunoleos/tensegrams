# Spec Delta

## MODIFIED Requirements

### Requirement: Estratégia é configuração do motor
A posição de partida, as forças gerais e a força das arestas nos nós SHALL ser configuração do motor único. `live.tension` diz quanto a aresta puxa; `0` a deixa passiva.

Fonte: autor, 2026-12-05 e 2026-12-07; a aresta que puxa por padrão, proposta do agente aceita em 2026-12-29.

#### Scenario: Padrão
- **WHEN** a configuração não diz nada
- **THEN** dois nós ligados se aproximam até a folga entre eles
- Teste: `tests/layout/spec-rules.test.js`

#### Scenario: Reação ligada
- **WHEN** a configuração usa `live: { tension: 0 }`, e depois um valor positivo
- **THEN** com zero nenhuma aresta puxa nós; com o valor positivo, os ligados se aproximam
- Teste: `tests/layout/spec-rules.test.js`

## ADDED Requirements

### Requirement: A aresta é um cabo esticado
A aresta SHALL custar o seu comprimento mais uma linha de texto por dobra, e puxar os dois nós que liga na horizontal e na vertical, com a mesma força a qualquer distância. MUST NOT vencer a mão do usuário, a sobreposição nem uma região rígida.

Fonte: autor, 2026-12-29 (princípio geral no lugar das regras provisórias); o cabo, proposta do agente aceita em 2026-12-29.

#### Scenario: Dois nós ligados e desalinhados
- **WHEN** dois nós ligados, sem mais ninguém na cena, partem desalinhados
- **THEN** param alinhados na vertical ou na horizontal, e a aresta é um trecho só
- Teste: `tests/layout/spec-rules.test.js`, `tests/physics/solver.test.js`

#### Scenario: Nó com três vizinhos espalhados
- **WHEN** um nó tem três vizinhos fixados abaixo dele, numa fila em que ele não cabe
- **THEN** ele para alinhado com o do meio, e não na média dos três
- Teste: `tests/layout/spec-rules.test.js`

#### Scenario: Nó fixado
- **WHEN** um dos dois nós está fixado pelo usuário
- **THEN** só o outro se move
- Teste: `tests/layout/spec-rules.test.js`

### Requirement: Legibilidade medida na prova
A prova SHALL medir cada cena em dois grupos separados: o que o motor otimiza, comprimento e dobras, e o que o leitor sente, linhas sobrepostas, cruzamentos, textos ruins e a arrumação dos nós. MUST NOT aprovar um diagrama pelas medidas.

Fonte: autor, 2026-12-29 («criar mais metricas interessantes e otimizar»); os grupos, proposta do agente aceita em 2026-12-29.

#### Scenario: Duas linhas sobrepostas
- **WHEN** duas arestas correm uma sobre a outra por três linhas de texto
- **THEN** a medida de linha sobre linha dá três
- Teste: `tests/bench/medidas.test.js`

#### Scenario: Comparar duas versões
- **WHEN** a prova roda em duas versões
- **THEN** ela mostra, por medida, o total de cada versão e em quantas cenas melhorou e piorou
- Teste: `tests/bench/medidas.test.js`
