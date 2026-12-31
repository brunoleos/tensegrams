# arestas Specification

## Purpose

Ligar nós por arestas sem direção, com estilo de traçado, pontas, texto, paralelas e laços.

## Requirements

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

### Requirement: Aresta não tem direção
`[a, b]` e `[b, a]` SHALL ser a mesma ligação. A ordem só diz qual ponta é `start:` e qual é `end:`.

Fonte: ADR-0003, reafirmado pelo autor em 2026-12-15.

#### Scenario: Decoração na ordem inversa
- **WHEN** a conexão é `[a, b]` e os atributos são dados a `[b, a]`
- **THEN** os atributos valem para a mesma aresta
- Teste: `tests/dsl/ir.test.js`, `tests/dsl/parser.test.js`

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
Uma aresta SHALL poder ter um texto, que ocupa espaço como um nó e afasta os outros. A aresta passa por ele, com a linha escondida sob o texto. O texto não é um nó da descrição: não tem id, não recebe ligação e não entra em região.

Fonte: autor, 2026-12-24.

#### Scenario: Aresta com `label`
- **WHEN** a aresta declara `label`
- **THEN** o texto aparece sobre a linha, que não passa por trás dele
- Teste: `tests/renderer/edges.test.js`

#### Scenario: Texto mais largo que a distância
- **WHEN** o texto não cabe entre os dois nós na folga padrão
- **THEN** os nós livres se afastam até ele caber
- Teste: `tests/layout/edge-texts.test.js`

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

#### Scenario: Laço num container
- **WHEN** um container tem um laço
- **THEN** o laço fica na folga dele e não alcança os vizinhos
- Teste: `tests/routing/loops.test.js`

#### Scenario: Vários laços no mesmo nó
- **WHEN** um nó tem mais de um laço
- **THEN** os quatro primeiros vão para cantos diferentes, primeiro os que não encostam em outro nó; os seguintes crescem em volta
- Teste: `tests/routing/loops.test.js`

#### Scenario: Laço num vão apertado
- **WHEN** há um vizinho mais perto que o tamanho do laço, em todos os cantos
- **THEN** o laço encolhe para caber no vão, e não passa por cima de ninguém
- Teste: `tests/routing/loops.test.js`

### Requirement: O texto desliza na própria linha
O texto SHALL ficar sobre a linha da sua aresta, no lugar livre mais perto do meio dela: sem cobrir nó, outro texto, outra linha nem as próprias setas. Se nenhum lugar serve, a linha passa pelo espaço que o motor reservou para o texto entre os dois nós. No laço, fica no arco, do lado de fora do nó.

Fonte: autor, 2026-12-24 (o texto ocupa espaço; no laço, proposta do agente aceita); deslizar na linha, proposta do agente aceita em 2026-12-29, no lugar da rejeição de 2026-12-24.

#### Scenario: Linha com lugar livre
- **WHEN** a rota mais barata de uma aresta tem um trecho livre em que o texto cabe
- **THEN** o texto fica nele, e a aresta não ganha dobra por causa do texto
- Teste: `tests/routing/texts.test.js`

#### Scenario: Linha sem lugar livre
- **WHEN** o texto não cabe livre em nenhum ponto da rota mais barata
- **THEN** a linha passa pelo espaço reservado, e o texto fica legível
- Teste: `tests/routing/texts.test.js`, `tests/routing/lanes.test.js`

#### Scenario: Espaço reservado coberto por outro texto
- **WHEN** outro texto cobre o espaço reservado, e a linha tem um lugar livre perto dali
- **THEN** o texto desliza até ele
- Teste: `tests/routing/texts.test.js`

#### Scenario: Aresta grossa com pouca folga
- **WHEN** a seta de uma aresta com texto é maior que a folga dos nós
- **THEN** o vão ao lado do texto a deixa à vista
- Teste: `tests/layout/edge-texts.test.js`

#### Scenario: Seta grossa ao lado do texto
- **WHEN** a linha de outra aresta passa ao lado do texto, e a seta dela, mais larga, o alcançaria
- **THEN** o texto fica onde não cobre a seta
- Teste: `tests/routing/texts.test.js`

#### Scenario: Entre um nó e o próprio container
- **WHEN** uma aresta com texto liga um nó ao container em que ele está
- **THEN** o texto fica ao lado do nó, à vista, e o container cresce para ele caber
- Teste: `tests/layout/edge-texts.test.js`

#### Scenario: Decisão com duas saídas
- **WHEN** um losango de uma região ordenada de cima para baixo tem as saídas «sim» e «não», para nós à esquerda e à direita
- **THEN** cada texto fica sobre a sua linha, e um não encosta no outro
- Teste: `tests/layout/edge-texts.test.js`

#### Scenario: Laço com texto
- **WHEN** um nó tem um laço com texto
- **THEN** o texto fica junto ao arco, e nenhum nó o cobre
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

### Requirement: Linhas no mesmo corredor se separam
Em `manhattan`, trechos paralelos de arestas diferentes que se sobreporiam SHALL ficar lado a lado, a `endpoints.spacing` um do outro, na ordem em que saem do corredor. Onde não há lugar para todos, a distância diminui. Com `spacing: 0`, podem se sobrepor.

Fonte: autor, 2026-12-24 («setas e arestas se cruzando, pouco espaço para arestas») e 2026-12-26 (o usuário escolhe se as arestas se sobrepõem); a regra, proposta do agente aceita em 2026-12-29.

#### Scenario: Duas arestas no mesmo corredor
- **WHEN** duas arestas passam pelo mesmo vão, em que as duas cabem
- **THEN** correm paralelas a `endpoints.spacing`, e não uma sobre a outra
- Teste: `tests/routing/lanes.test.js`

#### Scenario: Saídas para lados opostos
- **WHEN** duas arestas dividem um corredor e saem dele uma para cada lado
- **THEN** cada uma corre do lado para onde sai, e elas não se cruzam por causa da separação
- Teste: `tests/routing/lanes.test.js`

#### Scenario: Sobreposição permitida
- **WHEN** a configuração usa `endpoints: { spacing: 0 }`
- **THEN** as linhas ficam onde a rota as pôs
- Teste: `tests/routing/lanes.test.js`
