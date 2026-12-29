# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Estilo do traçado`
- TO: `### Requirement: Modo de roteamento`
- FROM: `### Requirement: Curva com tangentes para fora`
- TO: `### Requirement: Modo curvo`

## MODIFIED Requirements

### Requirement: Aresta liga dois nós pelo contorno
Uma aresta SHALL ligar exatamente dois terminais, cada um preso ao contorno de um nó. MUST NOT haver aresta solta nem aresta presa a outra aresta.

Fonte: especificação aprovada em 2026-12-07; por que face ela sai, `pontas-de-aresta`, «Escolha do ponto e fila».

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
- **THEN** nenhum trecho nem ponta da aresta fica atrás dos dois
- Teste: `tests/routing/modes.test.js`

### Requirement: Modo de roteamento
O modo SHALL dizer só como a aresta dobra entre os seus dois tocos: `straight`, trechos retos em qualquer ângulo, com vértices onde precisa dobrar; `manhattan`, o padrão, o mesmo só com trechos horizontais e verticais; `curved`, uma curva sem vértices. MUST NOT mudar onde nem como a ponta toca o nó.

Fonte: autor, 2026-12-27; `manhattan` como padrão, autor, 2026-12-05.

#### Scenario: Qualquer estilo
- **WHEN** o usuário escolhe um dos três
- **THEN** toda aresta da cena é desenhada nele
- Teste: `e2e/05-layouts-and-routers.spec.js`, `e2e/01-bootstrap.spec.js`

#### Scenario: Reto entre nós desalinhados
- **WHEN** dois nós desalinhados, sem nada entre eles, são ligados com `straight`
- **THEN** um só trecho, inclinado, liga os dois tocos
- Teste: `tests/routing/modes.test.js`

#### Scenario: Ortogonal com desvio
- **WHEN** uma aresta `manhattan` desvia de um nó
- **THEN** todos os trechos entre os tocos são horizontais ou verticais
- Teste: `tests/routing/modes.test.js`

### Requirement: Modo curvo
Com `curved`, a aresta SHALL continuar cada toco na mesma direção e ligar os dois por uma curva sem quina nem trecho reto, também quando desvia de um nó.

Fonte: autor, 2026-12-27.

#### Scenario: Nós desalinhados
- **WHEN** dois nós desalinhados são ligados com `curved`
- **THEN** a aresta é uma curva, não uma reta
- Teste: `e2e/05-layouts-and-routers.spec.js`, `tests/routing/modes.test.js`

#### Scenario: Curva desviada
- **WHEN** uma curva contorna um nó
- **THEN** ela passa sem quina, sem gancho e sem ondular
- Teste: `tests/routing/modes.test.js`, `tests/routing/finish.test.js`

### Requirement: Cantos arredondados
`router.radius` SHALL arredondar os vértices em `straight` e `manhattan`, com `0.5 * line` por padrão; `0` deixa o canto vivo. O raio diminui onde o trecho é curto ou o arco encostaria num nó. Em `curved` não se aplica.

Fonte: autor, 2026-12-05 e 2026-12-27; valor padrão e redução, proposta do agente aceita em 2026-12-28.

#### Scenario: Raio declarado
- **WHEN** a configuração define `router.radius`
- **THEN** os vértices viram arcos desse raio, nos dois modos
- Teste: `tests/routing/modes.test.js`, `tests/routing/finish.test.js`, `e2e/05-layouts-and-routers.spec.js`

#### Scenario: Raio grande junto a um nó
- **WHEN** o raio pedido faria o arco passar sobre o nó contornado
- **THEN** o arco usa o maior raio que não encosta nele
- Teste: `tests/routing/finish.test.js`

### Requirement: Estilos de ponta
Cada ponta SHALL aceitar os estilos `none`, `filledArrow`, `outlineArrow`, `crowfoot`, `diamond` e `circle`. O padrão vem da config: `none` em `endpoints.start` e `filledArrow` em `endpoints.end`.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24; o padrão na config, autor, 2026-12-27.

#### Scenario: Sem estilo declarado
- **WHEN** a aresta não declara pontas
- **THEN** só o fim tem seta cheia
- Teste: `tests/dsl/endpoint-params.test.js`, `tests/dsl/ir.test.js`

#### Scenario: Outro padrão na config
- **WHEN** a config usa `endpoints: { end: { style: none } }`
- **THEN** só as arestas que declaram seta têm seta
- Teste: `tests/dsl/endpoint-params.test.js`

#### Scenario: Estilo desconhecido
- **WHEN** uma ponta declara um estilo que não existe
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/ir.test.js`

#### Scenario: Estilos desenhados
- **WHEN** uma ponta declara um dos estilos
- **THEN** a ponta é desenhada com ele
- Teste: `tests/renderer/edge-end-styles.test.js`, `tests/renderer/edges.test.js`

### Requirement: Laço
Uma aresta de um nó para ele mesmo SHALL sair e voltar por dois pontos de contato vizinhos, por fora, sem cruzar o nó. O traçado segue o modo, e as pontas, as mesmas regras das outras.

Fonte: autor, 2026-12-07; pontos de contato, proposta do agente aceita em 2026-12-28.

#### Scenario: Um laço
- **WHEN** a descrição tem `[a, a]`
- **THEN** o arco fica fora do nó, com texto e ponta
- Teste: `e2e/27-loop.spec.js`, `tests/routing/loops.test.js`

#### Scenario: Laço num losango
- **WHEN** um losango tem um laço
- **THEN** as duas pontas tocam vértices vizinhos
- Teste: `tests/routing/loops.test.js`

#### Scenario: Vários laços no mesmo nó
- **WHEN** um nó tem mais de um laço
- **THEN** os quatro primeiros vão para cantos diferentes, primeiro os que não encostam em outro nó; os seguintes crescem em volta
- Teste: `tests/routing/loops.test.js`

## ADDED Requirements

### Requirement: Texto junto do destino
Entre dois nós, o texto SHALL pender para o que tem menos arestas daquele lado. Assim as saídas de uma decisão se abrem, cada texto na linha do seu destino, e não todos debaixo dela.

Fonte: autor, 2026-12-24 («arestas da decisão deveriam sair uma de cada lado»); para que lado o texto pende, proposta do agente, substituída no change aresta-e-um-cabo.

#### Scenario: Sim e não sob uma decisão
- **WHEN** uma decisão tem duas saídas com texto, para nós à esquerda e à direita
- **THEN** cada texto fica mais perto da vertical do seu destino que da decisão
- Teste: `tests/layout/edge-texts.test.js`

### Requirement: Modo de uma só aresta
Uma aresta SHALL poder declarar `mode` e `radius`, que valem só para ela no lugar dos da config.

Fonte: autor, 2026-12-26 (exceção na DSL do diagrama); as chaves, proposta do agente aceita em 2026-12-28.

#### Scenario: Uma curva entre retas
- **WHEN** a config usa `mode: manhattan` e uma aresta declara `mode: curved`
- **THEN** só ela é curva
- Teste: `tests/routing/modes.test.js`

#### Scenario: Modo inválido
- **WHEN** a aresta declara um modo que não existe
- **THEN** sai um aviso e vale o da config
- Teste: `tests/dsl/ir.test.js`
