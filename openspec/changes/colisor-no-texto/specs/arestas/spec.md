# arestas Specification

## MODIFIED Requirements

### Requirement: Texto na aresta
Uma aresta SHALL poder ter um texto, que é um corpo do tamanho do seu retângulo, no lugar em que aparece. A aresta passa por ele, com a linha escondida sob o texto. O texto não é um nó da descrição: não tem id, não recebe ligação e não entra em região.

Fonte: autor, 2026-12-24; o corpo no lugar em que o texto aparece, autor, 2026-12-31 e 2027-01-01.

#### Scenario: Aresta com `label`
- **WHEN** a aresta declara `label`
- **THEN** o texto aparece sobre a linha, que não passa por trás dele
- Teste: `tests/renderer/edges.test.js`

#### Scenario: Um lugar só
- **WHEN** a cena assenta
- **THEN** nenhum texto está fora do seu colisor, e nenhum nó foi afastado por um texto que está em outro lugar
- Teste: `tests/bench/dsl-pares.test.js`, `tests/layout/edge-texts.test.js`

#### Scenario: Texto mais largo que a distância
- **WHEN** o texto não cabe em nenhum lugar da linha entre os dois nós na folga padrão
- **THEN** os nós livres se afastam até ele caber
- Teste: `tests/layout/edge-texts.test.js`

## REMOVED Requirements

### Requirement: O texto desliza na própria linha
**Reason**: a linha sem lugar passava por um espaço reservado, e o espaço ficava aberto mesmo quando o texto ia para outro lugar. Substituído por «O texto fica na própria linha» e «Os nós abrem espaço só para o texto que não cabe».
**Migration**: nenhuma; a descrição não muda.

Fonte: proposta do agente aceita em 2026-12-29 (deslizar na linha); a retirada, autor, 2026-12-31 («Essa reserva não faz sentido»).

## ADDED Requirements

### Requirement: O texto fica na própria linha
O texto SHALL ficar sobre a linha da sua aresta, no lugar livre mais perto do meio dela: sem cobrir nó, título, outro texto, outra linha nem as próprias setas. Se nenhum lugar serve, vale o espaço que os nós abrem para ele. No laço, fica no arco, do lado de fora do nó.

Fonte: autor, 2026-12-24 (o texto ocupa espaço; no laço, proposta do agente aceita); deslizar na linha, proposta do agente aceita em 2026-12-29, no lugar da rejeição de 2026-12-24.

#### Scenario: Linha com lugar livre
- **WHEN** a rota mais barata de uma aresta tem um trecho livre em que o texto cabe
- **THEN** o texto fica nele, a aresta não ganha dobra por causa do texto, e nenhum nó se afasta por ele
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
- **WHEN** uma aresta com texto liga um nó ao container em que ele está, e o texto não cabe na linha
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

### Requirement: Os nós abrem espaço só para o texto que não cabe
Quando a cena para e um texto não cabe na sua linha, os dois nós da aresta SHALL se afastar até ele caber entre eles, e a linha passa por ele ali. Em cada nó, um texto pede espaço por vez, o de linha mais curta primeiro. O pedido MUST NOT depender do modo de roteamento, e a cena SHALL parar depois dele.

Fonte: proposta do agente, no texto da regra que o autor mandou escrever em 2027-01-01; a ordem dos pedidos e a independência do modo, proposta do agente, a confirmar.

#### Scenario: Os nós andam depois do pedido
- **WHEN** os nós já abriram espaço para um texto, e os dois se deslocam
- **THEN** o texto anda com eles, e a linha não faz degrau para alcançá-lo
- Teste: `tests/layout/edge-texts.test.js`

#### Scenario: Linha sem lugar livre
- **WHEN** o texto não cabe livre em nenhum ponto da linha
- **THEN** os nós abrem espaço, a linha passa por ele, e o texto fica legível
- Teste: `tests/layout/edge-texts.test.js`, `tests/routing/texts.test.js`

#### Scenario: Vários textos no mesmo nó
- **WHEN** duas arestas do mesmo nó têm textos que não cabem, e abrir espaço para o primeiro deixa o segundo caber na linha
- **THEN** os nós se afastam só pelo primeiro
- Teste: `tests/layout/edge-texts.test.js`

#### Scenario: Troca de modo com textos
- **WHEN** o usuário troca `router.mode` num diagrama com textos e o arruma do zero
- **THEN** os nós ficam nos mesmos lugares
- Teste: `tests/layout/edge-texts.test.js`

#### Scenario: Editar depois do pedido
- **WHEN** os nós já abriram espaço para um texto e o usuário edita outra parte da descrição
- **THEN** o espaço continua aberto
- Teste: `tests/layout/edge-texts.test.js`

#### Scenario: Durante o arrasto
- **WHEN** o usuário arrasta um nó
- **THEN** os textos deslizam nas linhas, e os nós só abrem espaço depois que ele solta e a cena para
- Teste: `tests/layout/edge-texts.test.js`
