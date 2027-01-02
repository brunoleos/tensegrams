# Proposal: a ponta e a linha da aresta têm corpo, como o texto

## Why

Quando o vão entre dois nós é menor que a seta, a base dela fica atrás do outro nó. Com folga compacta e setas grossas, são 163 setas escondidas em 55 cenas. O texto da aresta já resolveu o mesmo problema: ele é um corpo, e os nós se afastam quando não há lugar para ele. Só a ponta ainda não tem lugar garantido.

Ao testar a primeira versão com setas grossas, o autor viu mais três defeitos da mesma família: linhas uma em cima da outra, dobras em bico junto da seta e textos sobre as caixas das pontas. Todos são falta de lugar que ninguém pedia.

## What Changes

- Cada ponta tem um corpo, um retângulo que ninguém cobre: nem nó, nem título, nem parede de container, nem texto, nem ponta de outro nó.
- No comprimento, ele tem o desenho da ponta e um pedaço de linha atrás dela, o `neck`. Na largura, tem o `spacing`, ou o desenho, se for mais largo. Cada ponta tem o seu: a que não tem desenho ocupa pouco, mesmo com uma seta do outro lado.
- A linha de uma aresta vai por fora do corpo das pontas das outras, nos três modos.
- Um lado do nó recebe só as pontas que cabem nele; quem sobra vai para outro. Se nenhum tem lugar, o nó cresce.
- Cada trecho de linha tem um colisor: horizontais se separam de horizontais, e verticais, de verticais. Se não cabem num corredor, os dois lados dele se afastam, só naquele eixo.
- Entre a seta e a primeira dobra cabe sempre o arco, com o raio da configuração.
- O texto guarda distância da caixa das pontas, como já guardava das linhas.
- A ponta procura primeiro outro lugar no seu nó, como já faz. Quando a cena para e ela ainda está sobre alguém, os dois se afastam só o que falta. O container cresce só do lado em que a ponta está.
- O toco nunca encolhe para dentro do corpo.
- O texto e o laço guardam o corpo da ponta, no lugar das contas próprias com o tamanho da seta.
- Entra `endpoints.neck: 0.25 * arrow`, na config, no nó e na ponta da aresta, e `live.roomEvery`, os passos entre dois pedidos de lugar. Saem `router.stubHead` e `router.stubLeast`, que ele substitui.
- `endpoints.spacing` passa de `1.5 * arrow` a `head + 0.5 * arrow`, e `head` é o que se desenha naquela ponta: a seta ou, sem ela, a linha.
- Na depuração, «Caixas» mostra o corpo de cada ponta, «Pontas» diz para quais delas alguém se afastou, e a cota entre dois nós diz quando o vão é o de uma ponta ou de um corredor de linhas. «Caixas» mostra também o colisor de cada trecho e o tamanho que um nó tinha antes de crescer.

Substitui o change `dois-tocos`, que não chegou a ser implementado.

## O que quebra

- **DSL:** nada sai. `neck` entra em `endpoints:`, `start:` e `end:`, e `head` vale em `stub`, `neck` e `spacing`.
- **Configuração:** `router.stubHead` e `router.stubLeast` deixam de existir; quem os escreveu recebe um aviso. Entram `endpoints.neck` e `live.roomEvery`, e muda o padrão de `endpoints.spacing`.
- **Linhas:** as pontas sem desenho e as linhas no mesmo corredor ficam mais juntas, a 7,5 unidades e não a 18. Muitas rotas mudam, para ir por fora das setas, e algumas pontas trocam de lado.
- **Área:** em média, cresce 1,6% com tudo padrão, 3,0% com folga compacta, 11% com setas grossas (`thickness: 4`) e 15% com as duas coisas. Algumas cenas crescem bem mais: com tudo padrão, A4, E1, E2 e `05-maquina-de-estados` crescem cerca de um terço.
- **Tamanho dos nós:** um nó sem `size` cresce quando as suas pontas não cabem em volta dele.
- **`stub: 0`:** o toco fica do tamanho do corpo, e a dobra não entra mais na seta.
- **Regiões:** o lugar da ponta vence uma região rígida, como o do texto, com aviso. Nas 146 cenas de pares, nenhum aviso a mais.
- **Movimento:** depois que a cena para, os nós podem se afastar por uma ponta ou por uma linha, como já fazem por um texto.
- **Exemplos:** muda `configs/01-padrao.yaml`, que traz todas as chaves, e entra `configs/21-setas-grossas.yaml`, para testar o corpo.
- **Bancada:** `07-pontas` com `12-compacta` passa a cumprir todas as regras. A suíte ganha o eixo `corpo` e duas regras: um trecho não corre em cima de outro, e a dobra é arredondada. As cenas que ainda as descumprem estão em `limites.json`. O placar da prova é refeito quando o autor for julgar as cenas.
- **Testes:** os que falam de `stubHead`, do toco menor que a seta, do pedido de espaço e da distância entre pontas sem desenho são reescritos.

## Origem

| Item | Origem |
| :--- | :--- |
| A ponta tem uma região de colisão retangular, como os textos que afastam nós | autor, 2027-01-01 |
| O tamanho: o desenho mais um toquinho mínimo; sem desenho, o toquinho pelo espaço mínimo entre arestas paralelas | autor, 2027-01-01 |
| As caixas das duas pontas de uma aresta são independentes | autor, 2027-01-01 |
| A linha respeita a caixa das pontas | autor, 2027-01-01 |
| Um colisor para o segmento horizontal e outro para o vertical, que não colidem entre si | autor, 2027-01-01 |
| A dobra junto do toco é curva, como a config pede | autor, 2027-01-01 |
| O texto respeita o colisor das pontas | autor, 2027-01-01 |
| O nó cresce quando as pontas não cabem | autor, 2027-01-01 |
| Elementos de depuração e parâmetros novos na config | autor, 2027-01-01 |
| Sem lugar no corredor, os dois lados dele se afastam, só naquele eixo | proposta do agente, aceita em 2027-01-02 |
| O nó cresce só no lado cheio; com `size` declarado, não cresce | proposta do agente, aceita em 2027-01-02 |
| O nome `roomEvery` e o padrão de 30 passos | proposta do agente, aceita em 2027-01-02 |
| O nome `neck` e o padrão `0.25 * arrow` | proposta do agente, aceita em 2027-01-02 |
| Com desenho, a largura também não é menor que o `spacing` | proposta do agente, aceita em 2027-01-02 |
| O nome `head` e o padrão `head + 0.5 * arrow` | proposta do agente, aceita em 2027-01-02 |
| Um lado recebe só as pontas que cabem nele | proposta do agente, aceita em 2027-01-02 |
| Quem afasta, e quando: só se não há outro lugar no nó, e só o que falta | proposta do agente, aceita em 2027-01-02; é o que o texto já faz |
| O corpo vence a região rígida | proposta do agente, aceita em 2027-01-02; é o que o texto já faz |
| A camada de sobreposição libera, e o nó alheio também se afasta | proposta do agente, aceita em 2027-01-02 |
| Num container de `size` declarado, a aresta que vem de fora não pede espaço | proposta do agente, aceita em 2027-01-02 |

## Capabilities

### New Capabilities

### Modified Capabilities
- `pontas-de-aresta`: o corpo da ponta, a linha que o contorna e o pedido de espaço; o arco junto dela; quantas pontas cabem num lado, e o nó que cresce; o padrão do `spacing`; o toco não encolhe para dentro do corpo; sai «nenhum nó se move por causa de uma ponta».
- `precedencia`: o lugar da ponta e o da linha entram junto do lugar do texto.
- `medidas`: o nó sem `size` cresce também pelas pontas.
- `containers`: o container automático guarda o lugar da ponta e da linha que estão entre um nó e a parede.
- `depuracao`: o corpo da ponta e o colisor de cada trecho se veem.
- `arestas`: cada trecho tem um colisor; a distância é a de duas linhas, e não a de duas setas; sem lugar, os nós abrem espaço.

## Impact

`src/routing/` (`end-body.js` e `crowded.js`, novos; `ends.js`, `connect.js`, `search.js`, `loops.js`, `lanes.js`, `texts.js`, `finish.js`, `route-all.js`; sai `assign.js`), `src/layout/` (`room.js` no lugar de `text-room.js`, `corridor.js`, novo; `nested.js`, `compile-world.js`, `separation.js`, `edge-texts.js`), `src/physics/collision.js`, `src/app/pipeline.js`, `src/dsl/`, `src/renderer/debug.js`, testes, `bench/`, exemplos e README. Vem depois de `colisor-no-texto`. Responde à pergunta 10 de `PENDENCIAS.md`.

## Aprovação

Autorizado em 2027-01-01, com uma condição: «Quero testar uma nova proposta para os tocos. […] Só implemente se a especificação fizer sentido.» O agente concluiu que faz, pelas medidas do design. No mesmo dia, depois de testar, o autor pediu duas correções: «As caixas dos endpoints devem ser independentes entre si na mesma aresta» e «Uma aresta deve respeitar a caixa dos endpoints».

Depois da segunda versão, disse «sim» ao nó crescer e pediu mais três: a dobra curva junto do toco, colisores separados para trechos horizontais e verticais e o texto respeitar os colisores das pontas.

Em 2027-01-02, perguntado se podia publicar, se as linhas vizinhas ficam a 7,5 unidades e se confirma os detalhes escolhidos pelo agente: «sim para tudo, pode publicar».
