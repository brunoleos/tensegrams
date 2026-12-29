# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Sem degraus à toa`
- TO: `### Requirement: A ponta desliza quando custa menos que a dobra`

## MODIFIED Requirements

### Requirement: Escolha do ponto e fila
A aresta SHALL usar o par de pontos em que o cabo custa menos, medido pela rota `manhattan`, seja qual for o modo dela. No meio de um lado, as pontas formam fila centrada nele, na ordem dos seus destinos. Num vértice não há fila: a ponta procura outro vértice livre, e só divide quando acabam.

Fonte: autor, 2026-12-26 (uma saída por vértice; fila); ordem dos destinos, proposta do agente aceita; custo do cabo, proposta do agente aceita em 2026-12-29.

#### Scenario: Sim e não
- **WHEN** um losango tem uma entrada por cima e duas saídas, para nós abaixo dele à esquerda e à direita
- **THEN** as três pontas usam vértices diferentes, e as saídas não se cruzam
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Três pontas na mesma face
- **WHEN** três arestas chegam por cima ao mesmo retângulo
- **THEN** a do meio usa o meio da face, as outras ficam uma de cada lado, e as três não se cruzam
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Mais ligações que vértices
- **WHEN** um losango tem cinco ligações
- **THEN** quatro usam vértices diferentes, e a quinta divide um deles
- Teste: `tests/routing/endpoints.test.js`

### Requirement: A ponta desliza quando custa menos que a dobra
Num lado do nó, a ponta SHALL sair do meio quando o que as duas pontas deslizam, somado, é menos que uma linha de texto e deixa a aresta num trecho só. Num vértice, a ponta não sai do lugar.

Fonte: proposta do agente, aceita em 2026-12-29; é consequência do custo do cabo.

#### Scenario: Nós quase alinhados
- **WHEN** dois retângulos, um acima do outro, têm os centros a menos de uma linha de texto de distância na horizontal
- **THEN** a aresta é uma vertical só
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Nós desalinhados
- **WHEN** a distância entre os centros é de mais de uma linha de texto
- **THEN** as pontas ficam no meio dos lados, e a aresta dobra
- Teste: `tests/routing/endpoints.test.js`
