# Design

## Context

Motivo no [proposal](proposal.md). As medidas são do código deste change contra o publicado (`6ab9d9a`), em 55 cenas: as doze da prova, as 24 geradas e os 19 diagramas de `exemplos/`. O autor testou duas versões em 2027-01-01. A «primeira» não tinha as caixas independentes nem a linha que contorna a ponta alheia; a «segunda» não tinha os colisores de trecho, a dobra com arco nem o nó que cresce. As tabelas dizem de que versão são.

## Goals / Non-Goals

**Goals:** a ponta inteira à vista, com uma regra só e o mesmo mecanismo do texto; nenhuma linha sobre ela, nem sobre outra linha; nenhuma dobra em bico.

**Non-Goals:** mudar o tamanho da seta ou do toco; separar linhas em `straight` e `curved`, que não têm trechos paralelos.

## Decisions

### O corpo no lugar em que a ponta está, e não uma soma no vão
O corpo só pede espaço onde a ponta de fato ficou sobre alguém, e só o que falta. A regra anterior (`dois-tocos`) reservava os dois tocos entre todo par de nós ligados.

Medido na segunda versão:

| 55 cenas | Setas escondidas: hoje | dois tocos | corpo | Área: dois tocos | corpo |
|---|---|---|---|---|---|
| Tudo padrão | 1 | 0 | 0 | +0,3% | +0,8% |
| Folga compacta | 1 | 1 | 0 | +11,1% | +0,1% |
| Setas grossas | 1 | 0 | 0 | +41,2% | +5,4% |
| Compacta e grossas | 163 | 7 | 0 | +47,4% | +3,8% |

Folga compacta é `nodePad: 0.75 * line`, e setas grossas, `edge: { thickness: 4 }`. As cenas que mais crescem: 20% no padrão (E2, por causa dos textos), 24%, 30% e 46% nas outras. Nas 146 cenas de pares da DSL, a área cresce 6,6%, e os avisos não mudam.

### Cada ponta pelo seu desenho
Na primeira versão, `spacing` valia `1.5 * arrow` também na ponta sem seta, e a caixa dela ficava tão larga quanto a outra. Agora o padrão é `head + 0.5 * arrow`, e `head` é o que se desenha ali: com seta, dá o mesmo 1,5 de antes; sem seta, 0,63. `spacing: 0` continua a pôr todas no mesmo ponto, e um valor escrito em `arrow` continua a valer igual para as duas pontas. Longe das pontas só há a linha, e por isso duas linhas no mesmo corredor guardam a distância de duas pontas sem desenho.

### A linha contorna o corpo como contorna um texto
Depois de decididas as pontas, a linha que passaria sobre o corpo de outra é refeita com ele como obstáculo. Linhas sobre o corpo de ponta alheia, antes e depois:

| 55 cenas | Primeira versão | Segunda | Cruzamentos, fora o A4: publicado | segunda |
|---|---|---|---|---|
| Tudo padrão | 44 | 11 | 151 | 144 |
| Folga compacta | 94 | 6 | 170 | 176 |
| Setas grossas | 260 | 30 | 175 | 178 |
| Compacta e grossas | 235 | 27 | 214 | 156 |

Todos os casos que sobram são de pontas do mesmo nó, que não cabem lado a lado ou dividem um vértice. Nos três modos, nenhuma linha passa sobre a ponta de outro nó.

Três regras menores vieram junto, cada uma por um defeito visto nas cenas:

- **Um lado recebe só as pontas que cabem nele.** Antes, só o vértice tinha limite, e três setas grossas se empilhavam num lado curto com os outros vazios.
- **Duas paralelas guardam nos dois nós a maior das distâncias.** Sem isso, a seta só de um lado as deixaria com um degrau.
- **A linha pode dobrar antes do fim do toco**, se isso poupa mais do que ele perde. Sem isso, o toco passava da seta alheia, e a linha voltava.

### Cada trecho tem um colisor, e quem aperta o corredor se afasta
É a proposta do autor: horizontal contra horizontal, vertical contra vertical. As linhas já se separavam, mas entre dois nós perto demais a distância encolhia até elas se juntarem. Agora a falta vira um pedido, como o da ponta: a rota diz quem está de cada lado do corredor e quanto falta, e o motor mantém aquele vão **no eixo do corredor** (`corridor.js`). A folga comum não serve para isso, porque vale em qualquer eixo: dois nós em diagonal já a cumprem, e o corredor entre eles continua estreito.

O que se mede entre a segunda versão e esta, em 54 cenas (sem A4):

| | Padrão | Folga compacta | Setas grossas | Compacta e grossas |
|---|---|---|---|---|
| Trechos um em cima do outro | 6 → 4 | 15 → 7 | 31 → 13 | 26 → 10 |
| Dobras em bico | 28 → 15 | 127 → 41 | 260 → 23 | 245 → 24 |
| Caixa de texto sobre caixa de ponta | 112 → 0 | 160 → 1 | 202 → 3 | 179 → 5 |
| Cruzamentos | 144 → 150 | 176 → 203 | 178 → 175 | 156 → 199 |
| Área | +0,9% | +2,7% | +5,2% | +10,4% |
| Passos até parar, cena do meio | 270 → 277 | 358 → 352 | 364 → 374 | 462 → 416 |
| Passos, a mais demorada | 1.176 → 741 | 1.421 → 1.399 | 2.226 → 1.126 | 3.000 → 1.818 |

Em A4, a maior cena, os trechos sobrepostos caem de 17 para 2 no padrão; a área cresce 26%, e os cruzamentos vão de 69 a 105.

Quatro cuidados, cada um por um defeito visto:

- **Só faz corredor quem está de frente, ou quase:** até `lanes.window` distâncias de linha ao longo dele. Sem esse limite, dois nós longe um do outro se afastavam, escapavam do corredor e eram pedidos outra vez; em A4, quatro nós fugiram da cena, e a área dobrou. Exigir que estejam exatamente de frente deixa mais linhas juntas: 13 trechos sobrepostos no padrão, e não 4.
- **O corredor tem uma sobra de `rules.tolerance`.** Sem ela, um passo ao longo dele o fechava, e as linhas se juntavam de novo.
- **O corredor que ninguém usa mais se fecha**, uma vez só. As linhas mudam de caminho com os nós, e ele abriria e fecharia sem fim.
- **Três linhas que pedem uma volta** (a primeira antes da segunda, a segunda antes da terceira, a terceira antes da primeira) entram numa fila só. Antes, empilhavam-se.

### A dobra junto da ponta tem o arco inteiro
O pedido de espaço passa a contar o corpo mais o raio, sem passar do toco. Antes, a linha podia dobrar rente à seta, e o arco encolhia até virar bico.

### O nó cresce, e é o último recurso
Primeiro a ponta procura outro lado; depois os vãos se abrem; só então o nó cresce, na dimensão do lado cheio. Quantas pontas cabem num lado conta o tamanho de antes: contando o novo, o lado maior atraía mais pontas, e o nó inchava.

### Pedir de novo sem esperar a cena parar
Enquanto alguém é atendido, pede-se outra vez a cada 30 passos (`live.roomEvery`). Esperar a cena parar entre um pedido e outro custava três vezes mais passos.

### `neck` de um quarto de seta
É o valor do antigo `stubLeast`. Medido na primeira versão, em 19 das cenas com setas grossas, a área cresce 6% com `0.25`, 14% com `0.5` e 31% com `1`.

### O mesmo pedido do texto
A rota de medida diz quem está sobre quem, e o motor abre o vão: `room.js` cuida dos dois. As pontas vão antes, porque a linha muda com elas; só quando nenhuma pede mais é a vez dos textos. Trocar o modo não move nó. O vão aberto fica aberto numa edição, enquanto a aresta que o pediu existir.

O contato entre dois corpos é uma mola e cede um pouco. Para uma folga isso não se vê; para um corpo, falta. Por isso o vão pedido entra no afastamento final do passo, que é exato.

### Num container de `size` declarado, a aresta de fora não pede
O conteúdo dele encolhe para caber, e a aresta que vem de fora não encolhe junto. Afastar os nós de dentro por ela os encolheria mais, e ela pediria de novo, sem fim: em duas cenas de pares a cena não parava. Dentro de um container automático, e entre nós da mesma escala, o pedido vale.

### `stubHead` e `stubLeast` saem
Diziam até onde o toco encolhe: 0,8 de seta com desenho, 0,25 sem. O corpo diz as duas coisas.

### Dois consertos que a regra pediu
Uma linha presa entre duas paredes ficava em cima de uma delas, porque só uma das distâncias cedia; agora cedem as duas. E uma ponta rente ao texto da própria aresta ficava de fora da busca de caminho.

## Rejeitado

- **A caixa da ponta já com o arco dentro:** a escolha de contato ficaria presa a uma caixa maior, e mais pontas trocariam de lado à toa.
- **Abrir e fechar corredores livremente:** a cena não parava.
- **Repartir os contatos pelo arranjo ótimo (método húngaro, `assign.js`):** ele supunha uma ponta por lugar. Agora um lado recebe várias, e num lado cheio muda a ponta que perde menos com isso.
- **Três exceções no contorno das pontas** (não contornar a vizinha de fila, nem aquela em que a linha já está, e ir rente à caixa na menor folga): sem elas as medidas ficam iguais ou melhores. Saíram.
- **Somar os dois tocos no vão (`dois-tocos`):** a tabela acima. Também não via um terceiro nó sobre a ponta.
- **O texto guardar só o desenho, sem o `neck`:** seriam 14 textos a menos pedindo espaço no padrão (111 em vez de 125, numa medida do protótipo), mas o texto encostaria na base da seta, e a regra teria duas caixas para a mesma ponta.
- **Abrir espaço para pontas e textos de uma vez:** os passos até parar quase não mudam.
- **Tentar outro contato para a linha que não acha caminho:** nenhuma das cenas mudou com isso.
- **O padrão do `spacing` ser só o vão entre dois desenhos:** `spacing: 0` deixaria de pôr as pontas no mesmo ponto.
- **O corpo apertar como a folga, até `collision.tight`:** um corpo não se cobre nem um quarto. Como nenhum aviso a mais apareceu, não há o que ganhar.

## Risks / Trade-offs

- **Algumas cenas crescem bem mais que a média.** Contra o código publicado, com tudo padrão, são A4 (35%), E1 e E2 (33%) e `05-maquina-de-estados` (30%); com folga compacta e setas grossas, E2 e E3 dobram de área.
- **Cruzamentos.** Contra o publicado, ficam iguais no padrão (151 e 150) e com setas grossas (175), sobem com folga compacta (170 → 203) e caem com as duas coisas (214 → 199). Em A4, no padrão, vão de 48 a 105. O cabo não conta cruzamento no custo (pergunta 9 de `PENDENCIAS.md`).
- **Ainda sobram trechos juntos e dobras em bico,** quase sempre em laços, em vértices e em trechos de ponta, que não andam. Um caso novo fica fora da conta do corredor: duas pontas frente a frente, alinhadas, com os tocos um dentro do outro.
- **O nó que cresceu não encolhe** se depois as pontas mudam de lado, até a aresta que pediu sair da descrição.
- **Degraus pequenos.** Linhas com um desvio de menos de meia linha de texto vão de 61 a 77 em 54 cenas, no padrão.
- **Mais movimento depois que a cena para.** Na cena do meio, os passos até o repouso vão de 233 a 277 no padrão e de 375 a 416 com as duas coisas. A4 vai de 827 a 2.484.
- **A rota custa mais.** Só em A4 com tudo padrão, de 29 para 79 ms; em E2 e na rede de 25 nós fica perto do que era, e com setas grossas chega ao dobro. Com a cena em movimento, a aresta deixa de desviar quando a conta passa de `live.routeBudget`, como antes.
- **Duas linhas no mesmo corredor ficam mais juntas:** 7,5 unidades no padrão, e não 18. O vão entre elas é de quatro espessuras.
- **Textos que pedem espaço, fora o A4:** de 96 a 120 no padrão.
