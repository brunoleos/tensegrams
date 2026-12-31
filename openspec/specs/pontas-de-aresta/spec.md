# pontas-de-aresta Specification

## Purpose

Fazer cada ponta de aresta tocar o contorno do nó num ângulo legível e sem cobrir outras pontas.

## Requirements

### Requirement: A ponta toca o contorno da forma
Cada ponta SHALL tocar o contorno desenhado do nó, não a caixa, contando os cantos arredondados do retângulo. Ela pode pousar numa quina, e ali a perpendicular é o eixo da quina: no losango, a aresta chega ao vértice na horizontal ou na vertical.

Fonte: autor, 2026-12-15; a quina, autor, 2026-12-26; o eixo da quina, proposta do agente aceita em 2026-12-28.

#### Scenario: Nó com forma
- **WHEN** a aresta chega a um círculo, losango, polígono ou estrela
- **THEN** a ponta toca o contorno desenhado, nos três modos
- Teste: `e2e/29-node-shapes.spec.js`, `tests/routing/endpoints.test.js`

#### Scenario: Seta num losango
- **WHEN** uma aresta chega por cima de um losango
- **THEN** a seta fica de pé, com a ponta no vértice de cima
- Teste: `tests/routing/endpoints.test.js`, `e2e/30-endpoints.spec.js`

#### Scenario: Canto de um retângulo
- **WHEN** um retângulo usa `snap: outerVertex`
- **THEN** a seta encosta no arco do canto, sem vão
- Teste: `tests/shapes/snap-points.test.js`

### Requirement: Ângulo de chegada
A ponta SHALL chegar a no máximo `angle` graus da perpendicular do contorno: `0`, o padrão, é a própria perpendicular, e `90` aceita qualquer chegada. O ângulo vale igual nos três modos, mesmo que o toco fique inclinado numa rota `manhattan`.

Fonte: autor, 2026-12-15; igual em todos os modos, autor, 2026-12-27.

#### Scenario: Perna fora do ângulo
- **WHEN** com `angle: 0`, a rota viria inclinada em relação à face
- **THEN** a ponta chega por um toco perpendicular
- Teste: `tests/routing/endpoints.test.js`, `e2e/30-endpoints.spec.js`

#### Scenario: Manhattan numa face inclinada
- **WHEN** uma aresta `manhattan` chega ao meio de uma face inclinada de um hexágono com `angle: 0`
- **THEN** o toco é perpendicular à face, e o resto da rota é horizontal e vertical
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Qualquer ângulo
- **WHEN** a mesma ponta usa `angle: 90`
- **THEN** a rota chega na horizontal ou na vertical, sem toco inclinado
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Troca de modo
- **WHEN** o usuário troca `router.mode`
- **THEN** cada ponta continua dentro do seu `angle`
- Teste: `tests/routing/endpoints.test.js`

### Requirement: Sem lugar livre, a sobreposição é aceita
Quando a fila não cabe no lado, as pontas SHALL se apertar por igual dentro dele, e a sobreposição é aceita, sem aviso.

Fonte: proposta do agente, aceita pelo autor em 2026-12-15; o aperto por igual, proposta do agente aceita em 2026-12-28.

#### Scenario: Contorno lotado
- **WHEN** há mais pontas do que cabem num lado com o `spacing` pedido
- **THEN** elas se distribuem pelo lado, na mesma ordem, e nenhum aviso aparece
- Teste: `tests/routing/endpoints.test.js`

### Requirement: Pontos de contato
Toda forma SHALL ter pontos de contato: `midpoint`, o meio de cada lado; `outerVertex`, cada vértice saliente; `innerVertex`, cada vértice reentrante. `snap` diz quais a ponta usa: `shape`, o padrão da forma; um tipo ou uma lista de tipos; pontos por ângulo; ou `any`, qualquer lugar do contorno.

Fonte: autor, 2026-12-26; os nomes `snap`, `shape` e `any`, proposta do agente aceita em 2026-12-28.

#### Scenario: Lista de tipos
- **WHEN** um hexágono usa `snap: [midpoint, outerVertex]`
- **THEN** as pontas pousam em qualquer dos doze pontos
- Teste: `tests/shapes/snap-points.test.js`

#### Scenario: Qualquer lugar
- **WHEN** um círculo usa `snap: any`
- **THEN** a ponta pousa onde a rota fica mais curta
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Valor inválido
- **WHEN** `snap` traz um tipo que não existe
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/endpoint-params.test.js`

### Requirement: Contato padrão de cada forma
O padrão SHALL ser `midpoint` no retângulo e no container, `outerVertex` no losango e na estrela, os dois no polígono e quatro pontos em cruz no círculo. O tipo que a forma não tem é ignorado; se não sobra nenhum, vale o padrão dela.

Fonte: autor, 2026-12-26 (cada forma tem o seu; estrela, retângulo e losango); polígono, círculo e tipo ausente, proposta do agente aceita em 2026-12-28.

#### Scenario: Config comum a todas
- **WHEN** a config usa `snap: outerVertex` e há um círculo
- **THEN** o círculo usa os seus quatro pontos, sem aviso
- Teste: `tests/shapes/snap-points.test.js`

#### Scenario: Tipo ausente escrito no nó
- **WHEN** um retângulo declara `snap: innerVertex`
- **THEN** sai um aviso e vale `midpoint`
- Teste: `tests/dsl/ir.test.js`

### Requirement: Pontos por ângulo
`snap` SHALL aceitar `{ count, from }`, com `count` pontos igualmente espaçados a partir do ângulo `from` (0, se faltar), e `{ angles: [...] }`, com cada ângulo de 0 a 359. O 0 é o topo, o sentido é horário, e o ângulo estica junto com a forma.

Fonte: autor, 2026-12-26; origem no topo, sentido e esticamento, proposta do agente aceita em 2026-12-28.

#### Scenario: Igualmente espaçados
- **WHEN** um círculo usa `snap: { count: 3 }`
- **THEN** há um ponto no topo e dois embaixo, a 120 graus um do outro
- Teste: `tests/dsl/endpoint-params.test.js`, `tests/shapes/snap-points.test.js`

#### Scenario: Cantos de um retângulo largo
- **WHEN** um retângulo usa `snap: { count: 4, from: 45 }`
- **THEN** os pontos são os quatro cantos, seja qual for a proporção
- Teste: `tests/shapes/snap-points.test.js`

#### Scenario: Ângulo fora do intervalo
- **WHEN** a lista traz `400`
- **THEN** sai um aviso e esse ângulo é ignorado
- Teste: `tests/dsl/endpoint-params.test.js`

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

### Requirement: Toco
Toda aresta SHALL sair e chegar por um trecho reto de comprimento `stub`, `2 * arrow` por padrão, em que cabem a seta e um pouco de linha. `arrow` é o tamanho da seta daquela aresta. Se os dois tocos não cabem entre os nós, encolhem juntos. O arredondamento MUST NOT alcançar a seta.

Fonte: autor, 2026-12-24; chave, medida `arrow` e valor padrão, proposta do agente aceita em 2026-12-28.

#### Scenario: Dobra perto do nó
- **WHEN** a aresta dobra antes de chegar ao nó
- **THEN** a dobra fica antes da base da seta, com linha à vista entre as duas
- Teste: `tests/routing/endpoints.test.js`, `tests/routing/finish.test.js`

#### Scenario: Corredor estreito
- **WHEN** a linha dobra num corredor em que o toco inteiro não cabe
- **THEN** o toco encolhe até a base da seta, e a dobra não entra nela
- Teste: `tests/routing/endpoints.test.js`, `tests/routing/lanes.test.js`

#### Scenario: Aresta grossa
- **WHEN** a aresta tem o dobro da espessura
- **THEN** a seta e o toco têm o dobro do tamanho
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Toco zero
- **WHEN** a ponta usa `stub: 0`
- **THEN** fica só o bastante de linha para ela chegar no ângulo pedido
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Comprimento sem referência
- **WHEN** `stub` é escrito só com um número maior que zero
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/endpoint-params.test.js`

### Requirement: Espaçamento entre pontas
Pontas no mesmo lado SHALL ficar a `spacing` uma da outra, `1.5 * arrow` por padrão; se os valores diferem, vale a média. Com `spacing: 0`, caem no mesmo ponto. Uma ponta que cairia sob um nó vizinho usa outro lugar, e nenhum nó se move por causa de uma ponta.

Fonte: autor, 2026-12-15 e 2026-12-26 (o usuário escolhe se as pontas se separam); chave, padrão e média, proposta do agente aceita em 2026-12-28.

#### Scenario: Arestas paralelas
- **WHEN** duas arestas ligam o mesmo par de retângulos
- **THEN** as pontas ficam lado a lado, a `spacing` uma da outra
- Teste: `tests/routing/endpoints.test.js`, `e2e/30-endpoints.spec.js`

#### Scenario: Mesmo ponto
- **WHEN** o nó declara `endpoints: { spacing: 0 }`
- **THEN** as pontas daquela face pousam no mesmo ponto
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Nó vizinho colado
- **WHEN** uma ponta cairia sob um nó vizinho
- **THEN** ela usa outro lugar, e nenhum nó se move
- Teste: `tests/routing/endpoints.test.js`

### Requirement: Onde se configura a ponta
O padrão SHALL vir do bloco `endpoints` da config, com `start:` e `end:` para o que difere entre as duas pontas. O nó sobrescreve com um bloco igual, para as pontas que o tocam, e a aresta, em `start:` e `end:`. Vale o mais específico. O bloco MUST NOT depender do modo de roteamento.

Fonte: autor, 2026-12-26 e 2026-12-27; o bloco igual nos dois lugares, proposta do agente aceita em 2026-12-28.

#### Scenario: Exceção num nó
- **WHEN** a config usa `angle: 0` e um nó declara `endpoints: { angle: 90 }`
- **THEN** só as pontas que tocam aquele nó chegam em qualquer ângulo
- Teste: `tests/routing/endpoints.test.js`, `tests/dsl/endpoint-params.test.js`

#### Scenario: Sobrescrita numa ponta
- **WHEN** a aresta declara `end: { angle: 90 }`
- **THEN** só aquela ponta muda, mesmo que o nó diga outra coisa
- Teste: `tests/routing/endpoints.test.js`, `e2e/30-endpoints.spec.js`

#### Scenario: Chave ou valor inválido
- **WHEN** a config, o nó ou a aresta traz chave ou valor inválido, como `collide`
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/config.test.js`, `tests/dsl/ir.test.js`

### Requirement: A ponta pode pousar no título
A aresta que termina num container SHALL poder pousar no título dele. Por fora, ela toca a borda do container, também onde o título encosta. Por dentro, onde o título está no caminho até a borda, ela pousa nele, e MUST NOT passar por cima.

Fonte: autor, 2026-12-30 («mas pode se conectar a ele»); onde ela pousa, proposta do agente aceita em 2026-12-30.

#### Scenario: De fora, por cima
- **WHEN** uma aresta chega por cima a um container pequeno, em que o título ocupa o meio do lado
- **THEN** ela toca a borda do container ali, com a seta à vista
- Teste: `tests/routing/titles.test.js`

#### Scenario: De dentro, por baixo do título
- **WHEN** um membro liga ao próprio container pelo lado de cima, e o título está no caminho
- **THEN** a seta para no lado de baixo do título
- Teste: `tests/routing/titles.test.js`
