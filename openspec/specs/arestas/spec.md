# arestas Specification

## Purpose

Ligar nós por arestas sem direção, com estilo de traçado, pontas, texto, paralelas e laços.

## Requirements

### Requirement: Aresta liga dois nós pelo contorno
Uma aresta SHALL ligar exatamente dois terminais, cada um preso ao contorno de um nó. MUST NOT haver aresta solta nem aresta presa a outra aresta.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Conexão com número errado de pontas
- **WHEN** uma conexão cita um só nó ou nós demais
- **THEN** sai um erro naquela conexão
- Teste: `tests/dsl/parser.test.js`

#### Scenario: Aresta com um container
- **WHEN** uma conexão liga uma folha a um container
- **THEN** a aresta é desenhada até o contorno do container
- Teste: `e2e/11-unified-model.spec.js`

#### Scenario: Nós desencontrados
- **WHEN** um nó está abaixo do outro, deslocado para o lado, sem vão na horizontal
- **THEN** a aresta sai por baixo e chega por cima, sem trecho nem ponta atrás dos dois
- Teste: `tests/routing/routers/orthogonal.test.js`, `tests/routing/routers/curved.test.js`

### Requirement: Aresta não tem direção
`[a, b]` e `[b, a]` SHALL ser a mesma ligação. A ordem só diz qual ponta é `start:` e qual é `end:`.

Fonte: ADR-0003, reafirmado pelo autor em 2026-12-15.

#### Scenario: Decoração na ordem inversa
- **WHEN** a conexão é `[a, b]` e os atributos são dados a `[b, a]`
- **THEN** os atributos valem para a mesma aresta
- Teste: `tests/dsl/ir.test.js`, `tests/dsl/parser.test.js`

### Requirement: Estilos de ponta
Cada ponta SHALL aceitar os estilos `none`, `filledArrow`, `outlineArrow`, `crowfoot`, `diamond` e `circle`. O padrão é `none` no início e `filledArrow` no fim.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Sem estilo declarado
- **WHEN** a aresta não declara pontas
- **THEN** só o fim tem seta cheia
- Teste: `tests/dsl/ir.test.js`

#### Scenario: Estilo desconhecido
- **WHEN** uma ponta declara um estilo que não existe
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/ir.test.js`

#### Scenario: Estilos desenhados
- **WHEN** uma ponta declara um dos estilos
- **THEN** a ponta é desenhada com ele
- Teste: `tests/renderer/edge-end-styles.test.js`, `tests/renderer/edges.test.js`

### Requirement: Arestas paralelas
SHALL poder haver várias arestas entre o mesmo par de nós, distinguidas por um discriminador.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Duas paralelas com discriminador
- **WHEN** a descrição tem `[a, b, 1]` e `[a, b, 2]`
- **THEN** são duas arestas, com atributos próprios
- Teste: `tests/dsl/ir.test.js`

#### Scenario: Repetição sem discriminador
- **WHEN** a descrição repete `[a, b]`
- **THEN** sai um erro
- Teste: `tests/dsl/ir.test.js`

### Requirement: Texto na aresta
Uma aresta SHALL poder ter um texto, desenhado sobre ela, com a linha escondida sob o texto.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Aresta com `label`
- **WHEN** a aresta declara `label`
- **THEN** o texto aparece sobre a linha, que não passa por trás dele
- Teste: `tests/renderer/edges.test.js`

### Requirement: Estilo do traçado
O usuário SHALL escolher entre `orthogonal` (padrão), `straight` e `curved`, e o estilo escolhido é respeitado em toda aresta, inclusive nas desviadas.

Fonte: autor, 2026-12-05 (modelo de arestas do MVP).

#### Scenario: Qualquer estilo
- **WHEN** o usuário escolhe um dos três
- **THEN** toda aresta da cena é desenhada
- Teste: `e2e/05-layouts-and-routers.spec.js`, `e2e/01-bootstrap.spec.js`

#### Scenario: Ortogonal com desvio
- **WHEN** uma aresta ortogonal desvia de um nó
- **THEN** todos os trechos são horizontais ou verticais, menos o toco da ponta
- Teste: `tests/routing/obstacle-route.test.js`

### Requirement: Curva com tangentes para fora
Com `curved`, a aresta SHALL sair e chegar com as tangentes para fora, na direção que o ângulo da ponta permite (perpendicular, por padrão), e o desvio SHALL ser uma curva sem quinas.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Nós desalinhados
- **WHEN** dois nós desalinhados são ligados com `curved`
- **THEN** a aresta é uma curva, não uma reta
- Teste: `e2e/05-layouts-and-routers.spec.js`, `tests/routing/routers/curved.test.js`

#### Scenario: Curva desviada
- **WHEN** uma curva contorna um nó
- **THEN** ela passa sem quina nem gancho
- Teste: `tests/renderer/edges.test.js`

### Requirement: Cantos arredondados
`router.cornerRadius` SHALL arredondar as dobras das arestas; sem ele, os cantos são vivos.

Fonte: autor, 2026-12-05 (modelo de arestas do MVP).

#### Scenario: Raio declarado
- **WHEN** a configuração define `router.cornerRadius`
- **THEN** as dobras do ortogonal viram arcos desse raio, limitados pela metade do trecho vizinho
- Teste: `e2e/05-layouts-and-routers.spec.js`, `tests/renderer/edges.test.js`

### Requirement: Laço
Uma aresta de um nó para ele mesmo SHALL sair e voltar ao contorno por um arco do lado de fora, sem cruzar o nó, nos três estilos.

Fonte: autor, 2026-12-07.

#### Scenario: Um laço
- **WHEN** a descrição tem `[a, a]`
- **THEN** o arco fica fora do nó, com texto e ponta
- Teste: `e2e/27-loop.spec.js`, `tests/routing/loops.test.js`

#### Scenario: Vários laços no mesmo nó
- **WHEN** um nó tem mais de um laço
- **THEN** os quatro primeiros vão para cantos diferentes, primeiro os que não encostam em outro nó; os seguintes crescem em volta
- Teste: `tests/routing/loops.test.js`
