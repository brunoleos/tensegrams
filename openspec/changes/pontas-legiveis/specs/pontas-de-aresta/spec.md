# Spec Delta

## MODIFIED Requirements

### Requirement: A ponta toca o contorno da forma
Cada ponta SHALL tocar o contorno da forma do nó, não a caixa. Ela pode pousar numa quina, e ali a perpendicular é o eixo da quina: no losango, a aresta chega ao vértice na horizontal ou na vertical.

Fonte: autor, 2026-12-15; a quina, autor, 2026-12-26; o eixo da quina, proposta do agente a confirmar.

#### Scenario: Nó com forma
- **WHEN** a aresta chega a um círculo, losango, polígono ou estrela
- **THEN** a ponta toca o contorno desenhado, nos três estilos
- Teste: `e2e/29-node-shapes.spec.js`, `tests/routing/endpoints.test.js`

#### Scenario: Seta num losango
- **WHEN** uma aresta ortogonal chega por cima de um losango
- **THEN** a seta fica de pé, com a ponta no vértice de cima
- Teste: `tests/routing/endpoints.test.js`, `e2e/30-endpoints.spec.js`

## ADDED Requirements

### Requirement: Saídas da decisão em lados diferentes
As arestas que saem de um losango SHALL usar vértices diferentes enquanto houver vértice livre, cada uma o do lado do seu destino. As que sobram dividem o vértice desse lado.

Fonte: autor, 2026-12-24; vértices divididos, proposta do agente a confirmar.

#### Scenario: Sim e não
- **WHEN** um losango tem uma entrada por cima e duas saídas, para nós abaixo dele à esquerda e à direita
- **THEN** uma saída usa o vértice da esquerda, e a outra, o da direita
- Teste: sem teste

### Requirement: Espaço para a seta
O trecho final de uma aresta SHALL ter ao menos o tamanho da seta mais um trecho visível de linha, para a aresta encontrar a base da seta de frente.

Fonte: autor, 2026-12-24.

#### Scenario: Dobra perto do nó
- **WHEN** a aresta dobra antes de chegar ao nó
- **THEN** a dobra fica antes da base da seta, com linha à vista entre as duas
- Teste: sem teste
