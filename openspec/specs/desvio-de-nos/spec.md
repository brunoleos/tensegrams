# desvio-de-nos Specification

## Purpose

Manter as arestas fora dos nós que não são suas pontas, também com o diagrama em movimento.

## Requirements

### Requirement: A aresta desvia de nó alheio
Por padrão, uma aresta SHALL contornar todo nó que não é sua ponta nem contém uma delas, nos três estilos.

Fonte: autor, 2026-12-05 (critério 4 do MVP).

#### Scenario: Nó no caminho
- **WHEN** um nó está entre as duas pontas de uma aresta
- **THEN** a aresta o contorna
- Teste: `e2e/18-foreign-node-detour.spec.js`, `e2e/22-mvp-edit-and-detour.spec.js`, `tests/routing/modes.test.js`

#### Scenario: Desvio desligado
- **WHEN** a configuração usa `collision.avoidNodes: false`
- **THEN** nenhuma aresta desvia
- Teste: `tests/layout/collision.test.js`, `tests/routing/modes.test.js`

### Requirement: Camada de sobreposição libera a aresta
Uma aresta com `overlap` SHALL poder passar por cima dos nós dessa camada, e continua desviando dos outros.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Aresta e nó na mesma camada
- **WHEN** a aresta e o nó do meio têm uma camada de sobreposição em comum
- **THEN** a aresta passa por cima dele
- Teste: `e2e/18-foreign-node-detour.spec.js`, `tests/integration.test.js`, `tests/layout/collision.test.js`

### Requirement: O desvio é curto e tem folga
A rota de desvio SHALL ser a de menor custo de cabo que mantém a folga `collision.nodePad` em volta dos nós. Em `manhattan`, procura só entre trechos horizontais e verticais; em `straight` e `curved`, em qualquer direção. MUST NOT voltar sobre si mesma.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24; em qualquer direção, autor, 2026-12-27; custo do cabo e não voltar sobre si, proposta do agente aceita em 2026-12-29.

#### Scenario: Vários obstáculos
- **WHEN** há muitos nós entre as pontas
- **THEN** a rota tem o custo mínimo, de comprimento e dobras, e não atravessa nenhum
- Teste: `tests/routing/modes.test.js`, `tests/routing/search.test.js`

#### Scenario: Reto com um nó no caminho
- **WHEN** uma aresta `straight` contorna um nó
- **THEN** ela dobra junto à folga dele e segue inclinada, e não em degraus
- Teste: `tests/routing/modes.test.js`, `tests/routing/search.test.js`

#### Scenario: Corredor entre o toco e o nó
- **WHEN** o caminho mais curto chega ao nó por dentro do toco
- **THEN** a rota não passa do toco para voltar sobre ele
- Teste: `tests/routing/search.test.js`

#### Scenario: Folga zero
- **WHEN** a config usa `collision.nodePad: 0`
- **THEN** a aresta ainda contorna os nós, rente a eles
- Teste: `tests/routing/modes.test.js`

#### Scenario: Bordas quase na mesma altura
- **WHEN** a rota acompanha dois nós desalinhados por menos do que se vê
- **THEN** ela segue reta, sem degrau
- Teste: `tests/routing/modes.test.js`, `tests/routing/search.test.js`

### Requirement: O desvio acompanha o movimento
As arestas SHALL ser refeitas a cada passo, a partir da posição dos nós naquele passo. Quando o desvio não cabe no orçamento do quadro (12 ms), ele SHALL ser refeito assim que o motor assenta.

Fonte: autor, 2026-12-05 (bake-off das arestas).

#### Scenario: Arrastar um nó para cima de uma aresta
- **WHEN** o usuário arrasta um nó até o caminho de uma aresta
- **THEN** ela desvia antes de o diagrama assentar
- Teste: `e2e/22-mvp-edit-and-detour.spec.js`

#### Scenario: Quadro acima do orçamento
- **WHEN** o desvio de uma cena grande passa de 12 ms por quadro
- **THEN** ele é refeito quando o motor assenta
- Teste: sem teste

### Requirement: Ninguém cruza o título de um container
O título de um container aberto SHALL se comportar como um nó para as arestas: elas o contornam com a folga de um nó, nos três modos, também quando o container contém uma das suas pontas. O título é o texto escrito; ao lado dele, a aresta MAY passar pelo cabeçalho.

Fonte: autor, 2026-12-30 («O titulo do container deve se comportar como um nó: nenhuma aresta deve poder cruza-lo»); o título é o texto, proposta do agente aceita em 2026-12-30.

#### Scenario: Aresta que sai de um container
- **WHEN** uma aresta liga um nó de dentro de um container a um nó acima dele, e o caminho reto passa pelo título
- **THEN** ela sai ao lado do título, nos três modos
- Teste: `tests/routing/titles.test.js`

#### Scenario: Título curto num container largo
- **WHEN** o caminho reto passa pelo cabeçalho, longe do texto
- **THEN** a aresta segue reta
- Teste: `tests/routing/titles.test.js`

#### Scenario: Camada de sobreposição em comum
- **WHEN** a aresta e o container têm uma camada de `overlap` em comum
- **THEN** ela pode passar sobre o título
- Teste: `tests/routing/titles.test.js`
