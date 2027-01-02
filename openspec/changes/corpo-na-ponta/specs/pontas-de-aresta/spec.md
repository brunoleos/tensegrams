# pontas-de-aresta — delta

## ADDED Requirements

### Requirement: A ponta tem um corpo
Cada ponta SHALL ter um corpo, no lugar em que aparece: um retângulo. O comprimento é o do desenho, se há, mais `neck`, o pedaço de linha que entra nele, `0.25 * arrow` por padrão. A largura é o `spacing`, ou a do desenho, se for maior. O corpo MUST NOT depender do desenho da outra ponta da aresta.

Fonte: autor, 2027-01-01 (o tamanho; «As caixas dos endpoints devem ser independentes entre si»); a largura com desenho, o nome e o padrão de `neck`, agente, aceito em 2027-01-02.

#### Scenario: Ponta com desenho
- **WHEN** a ponta tem uma seta
- **THEN** o corpo tem o comprimento da seta mais o `neck`, e a largura do `spacing`
- Teste: `tests/routing/end-body.test.js`

#### Scenario: Ponta sem desenho
- **WHEN** a ponta usa `style: none`, e a outra ponta da aresta tem uma seta
- **THEN** o corpo tem o comprimento do `neck` e a largura que separa duas linhas, e não duas setas
- Teste: `tests/routing/end-body.test.js`

### Requirement: Ninguém cobre o corpo de uma ponta
Nó, título, parede de container, texto e ponta de outro nó MUST NOT ficar sobre o corpo de uma ponta; o texto guarda dele a distância `text.fromLine`. A camada de sobreposição libera: dois nós que podem se sobrepor não se afastam por uma ponta, nem um nó sobre o qual a aresta pode passar. Entre pontas do mesmo nó vale o `spacing`.

Fonte: autor, 2027-01-01 («uma região de colisão retangular»; os textos respeitam os colisores das pontas); a licença da camada, agente, aceito em 2027-01-02.

#### Scenario: Texto de outra aresta
- **WHEN** o texto de uma aresta cairia sobre o corpo de uma ponta
- **THEN** ele fica em outro lugar da linha
- Teste: `tests/routing/texts.test.js`

#### Scenario: Nós que podem se sobrepor
- **WHEN** dois nós ligados têm uma camada de sobreposição em comum
- **THEN** eles não se afastam por causa da ponta
- Teste: `tests/layout/room.test.js`

### Requirement: A linha vai por fora do corpo de ponta alheia
A linha de uma aresta MUST NOT passar sobre o corpo da ponta de outra, nos três modos: dobra antes dele ou o contorna, mais perto se o lugar é apertado. Ficam de fora as pontas apertadas no mesmo lado ou vértice, as arestas com uma camada de sobreposição em comum e `collision.avoidNodes: false`.

Fonte: autor, 2027-01-01 («Uma aresta deve respeitar a caixa dos endpoints»); o que fica de fora, agente, aceito em 2027-01-02.

#### Scenario: Dois nós de frente
- **WHEN** uma seta chega num nó, e do nó em frente sai outra aresta ao lado dela
- **THEN** a linha dobra antes do corpo da seta
- Teste: `tests/routing/end-body.test.js`

#### Scenario: Linhas separadas num corredor
- **WHEN** duas linhas se afastam uma da outra no mesmo corredor
- **THEN** nenhuma vai parar sobre uma ponta
- Teste: `tests/routing/end-body.test.js`

#### Scenario: Camada de sobreposição em comum
- **WHEN** as duas arestas declaram a mesma camada de sobreposição
- **THEN** a linha de uma pode passar sobre a ponta da outra
- Teste: `tests/routing/end-body.test.js`

### Requirement: Os nós abrem espaço para a ponta que não cabe
Quando a cena para e o corpo de uma ponta está sobre alguém, os dois SHALL se afastar o que falta, e só isso. Vale para qualquer nó, não só os da aresta. Antes, a ponta procura outro contato livre no seu nó. O pedido da ponta MUST NOT depender do modo de roteamento, e a cena SHALL parar depois dele.

Fonte: autor, 2027-01-01 («como os textos que afastam nós»); procurar antes, afastar só o que falta e a independência do modo, agente, aceito em 2027-01-02.

#### Scenario: Seta grossa com folga pequena
- **WHEN** a folga dos nós é menor que os corpos das duas pontas de uma aresta grossa
- **THEN** os dois nós se afastam até a soma dos dois corpos
- Teste: `tests/layout/room.test.js`

#### Scenario: Folga que já basta
- **WHEN** os corpos das pontas cabem na folga dos nós
- **THEN** nenhum nó se move por causa deles
- Teste: `tests/layout/room.test.js`

#### Scenario: Um terceiro nó
- **WHEN** todos os contatos de um nó dão para vizinhos perto demais
- **THEN** o vizinho que está sobre a ponta se afasta
- Teste: `tests/layout/room.test.js`

#### Scenario: Exceção numa ponta
- **WHEN** uma aresta declara `end: { neck: 2 * arrow }`
- **THEN** só os nós dela se afastam mais
- Teste: `tests/layout/room.test.js`

#### Scenario: Laço com um vizinho perto
- **WHEN** um vizinho deixa para o laço menos que o corpo das pontas dele
- **THEN** o vizinho se afasta, e o laço não dobra dentro da seta
- Teste: `tests/layout/room.test.js`

#### Scenario: Laço perto da ponta de outro nó
- **WHEN** a linha de um laço, que não tem outro caminho, passaria sobre a seta que chega no nó vizinho
- **THEN** os dois nós se afastam
- Teste: `tests/routing/crowded.test.js`

#### Scenario: Troca de modo com setas grossas
- **WHEN** o usuário troca `router.mode` e arruma do zero
- **THEN** os nós ficam nos mesmos lugares
- Teste: `tests/layout/room.test.js`

#### Scenario: De fora para dentro de um container de tamanho declarado
- **WHEN** a aresta vem de fora de um container com `size`, que encolhe o conteúdo para caber
- **THEN** os nós de dentro não se afastam por ela, e a cena para
- Teste: `tests/layout/room.test.js`

#### Scenario: Editar depois de abrir espaço
- **WHEN** os nós já se afastaram por uma ponta e o usuário edita outra parte da descrição
- **THEN** o vão continua aberto
- Teste: `tests/layout/room.test.js`

### Requirement: A dobra junto da ponta tem o arco inteiro
Entre o corpo da ponta e a primeira dobra da linha SHALL haver lugar para o arco, com o raio da configuração, sem passar do toco. Se não há, pede-se espaço como para a própria ponta.

Fonte: autor, 2027-01-01 («fica um bico reto, em vez de curvado, que não respeita a config de roteamento»); o toco como limite, agente, aceito em 2027-01-02.

#### Scenario: Arco junto da seta
- **WHEN** a linha dobra logo atrás da seta
- **THEN** a dobra tem o raio da configuração, e os nós se afastam se ele não cabe
- Teste: `tests/layout/corridor.test.js`, `tests/routing/end-body.test.js`

### Requirement: O nó cresce para as pontas caberem
Quando as pontas não cabem em nenhum lado do nó, ele SHALL crescer até caberem, só na dimensão do lado cheio; a forma que não é retângulo cresce por igual. Só cresce a dimensão sem `size` declarado, e depois que os vãos pedidos foram abertos. Quantas cabem num lado conta o tamanho de antes de crescer.

Fonte: autor, 2027-01-01 (o nó cresce); em que dimensão, em que ordem e a exceção do `size`, agente, aceito em 2027-01-02.

#### Scenario: Quatro setas grossas num lado
- **WHEN** quatro setas grossas só podem chegar ao lado direito de um retângulo
- **THEN** ele fica mais alto até as quatro caberem, e a largura não muda
- Teste: `tests/layout/corridor.test.js`

#### Scenario: Outro lado livre
- **WHEN** as pontas podem usar outro lado, e há lugar nele
- **THEN** o nó não cresce
- Teste: `tests/layout/corridor.test.js`

#### Scenario: Editar depois de crescer
- **WHEN** o usuário edita outra parte da descrição
- **THEN** o nó continua do tamanho que tem, enquanto a aresta que pediu existir
- Teste: `tests/layout/corridor.test.js`

## MODIFIED Requirements

### Requirement: Toco
Toda aresta SHALL sair e chegar por um trecho reto de comprimento `stub`, `2 * arrow` por padrão, em que cabem a seta e um pouco de linha. `arrow` é o tamanho da seta daquela aresta. Se os dois tocos não cabem entre os nós, encolhem juntos, até o corpo de cada ponta. A dobra MUST NOT entrar nesse corpo.

Fonte: autor, 2026-12-24; chave, medida `arrow` e padrão, proposta do agente aceita em 2026-12-28; o corpo como limite, agente, aceito em 2027-01-02.

#### Scenario: Dobra perto do nó
- **WHEN** a aresta dobra antes de chegar ao nó
- **THEN** a dobra fica antes da base da seta, com linha à vista entre as duas
- Teste: `tests/routing/endpoints.test.js`, `tests/routing/finish.test.js`

#### Scenario: Corredor estreito
- **WHEN** a linha dobra num corredor em que o toco inteiro não cabe
- **THEN** o toco encolhe até o corpo da ponta, e a dobra não entra nele
- Teste: `tests/routing/endpoints.test.js`, `tests/routing/lanes.test.js`

#### Scenario: Aresta grossa
- **WHEN** a aresta tem o dobro da espessura
- **THEN** a seta e o toco têm o dobro do tamanho
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Toco zero
- **WHEN** a ponta usa `stub: 0`
- **THEN** o toco tem o tamanho do corpo
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Comprimento sem referência
- **WHEN** `stub` é escrito só com um número maior que zero
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/endpoint-params.test.js`

### Requirement: Sem lugar livre, a sobreposição é aceita
Quando os lugares do nó acabam e ele não pode crescer, as pontas SHALL se apertar por igual no lado em que estão, e a sobreposição é aceita, sem aviso. É o caso de um vértice, em que cabe uma só, e de um nó com `size` declarado.

Fonte: proposta do agente, aceita pelo autor em 2026-12-15; o aperto por igual, proposta do agente aceita em 2026-12-28; procurar outro lado antes e quem não cresce, agente, aceito em 2027-01-02.

#### Scenario: Contorno lotado
- **WHEN** há mais pontas do que cabem num nó de `size` declarado, e elas só podem usar aquele lado
- **THEN** elas se distribuem pelo lado, na mesma ordem, e nenhum aviso aparece
- Teste: `tests/routing/endpoints.test.js`, `tests/layout/corridor.test.js`

### Requirement: Escolha do ponto e fila
A aresta SHALL usar o par de pontos em que o cabo custa menos na rota `manhattan`, seja qual for o modo. No meio de um lado, as pontas formam fila centrada nele, na ordem dos seus destinos. Num vértice cabe uma ponta; num lado, as que ficam nele a `spacing` uma da outra. Quem sobra procura outro ponto com lugar, e só divide quando eles acabam.

Fonte: autor, 2026-12-26 (uma por vértice; fila); ordem e custo do cabo, agente, aceito em 2026-12-29; quantas cabem, em 2027-01-02.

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

#### Scenario: Duas setas grossas num lado curto
- **WHEN** duas setas grossas chegam ao lado curto de um retângulo, em que só cabe uma
- **THEN** a segunda usa outro lado
- Teste: `tests/routing/endpoints.test.js`

### Requirement: Espaçamento entre pontas
Pontas no mesmo lado SHALL ficar a `spacing` uma da outra, `head + 0.5 * arrow` por padrão: `head` é a seta daquela ponta ou, sem ela, a espessura da linha. Se os valores diferem, vale a média. Com `spacing: 0`, caem no mesmo ponto. Uma ponta cujo corpo cairia sob um nó vizinho usa outro lugar, se há um livre.

Fonte: autor, 2026-12-26 (o usuário escolhe se as pontas se separam) e 2027-01-01 (cada ponta pelo seu desenho); `head` e `0.5 * arrow`, agente, aceito em 2027-01-02.

#### Scenario: Arestas paralelas
- **WHEN** duas arestas ligam o mesmo par de retângulos, com seta só de um lado
- **THEN** as pontas ficam lado a lado, e as duas linhas são retas
- Teste: `tests/routing/endpoints.test.js`, `e2e/30-endpoints.spec.js`

#### Scenario: Mesmo ponto
- **WHEN** o nó declara `endpoints: { spacing: 0 }`
- **THEN** as pontas daquela face pousam no mesmo ponto
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Nó vizinho colado
- **WHEN** uma ponta cairia sob um nó vizinho, e há outro contato livre
- **THEN** ela usa o outro, e nenhum nó se move
- Teste: `tests/routing/endpoints.test.js`
