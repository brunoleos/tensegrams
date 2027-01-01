# Design

## Context

Motivo no [proposal](proposal.md). Hoje cada texto é um corpo do motor, preso entre os dois nós da aresta. A rota vem depois: o texto desliza na linha e, se não cabe, a linha passa pelo lugar do corpo. Foi `aresta-e-um-cabo` que soltou o texto do corpo, em 2026-12-29, sem levar o corpo junto.

## Goals / Non-Goals

**Goals:** um texto, um colisor, um lugar; nenhum número novo; os nós no mesmo lugar nos três modos.

**Non-Goals:** rota dentro do motor; desfazer o espaço aberto no meio de um arrasto; mudar o laço, cujo texto já fica onde o corpo está.

## Decisions

### Os nós abrem espaço a pedido
O motor arruma os nós sem os textos. Quando a cena para, a rota põe cada texto na sua linha. Quem não coube vira corpo entre os seus dois nós, o nível dele segue de onde está, com o menor calor em que ainda anda, e a rota é refeita. Quem pediu fica no lugar do seu corpo, e a linha passa por ali. Um pedido nunca é retirado na mesma arrumação: a conta só cresce, e por isso termina. Com um nó na mão da pessoa, ninguém pede.

Medido em 44 cenas com texto (as reais, as geradas e os exemplos), folga padrão. As colunas do meio são de protótipos; a última é o código final, com o texto entrando em containers, a parede como linha e o calor de `roomKick`:

| | Antes | Sem corpo | Todos pedem juntos | Um por vez em cada nó | Final |
|---|---|---|---|---|---|
| Textos que afastam os nós | 426 | 10 | 142 | 118 | 108 |
| Longe do seu colisor | 181 | – | 0 | 0 | 0 |
| Sem lugar na linha | 0 | 117 | 0 | 0 | 0 |
| Em cima de uma parede | 6 | – | – | 0 | 0 |
| Arestas a menos de 1/4 de linha de uma parede | 9 | – | – | 8 | 1 |
| Área | – | −19% | −5,6% | −8,1% | −10,5% |
| Comprimento das linhas | – | −24% | −6,7% | −9,0% | −11,7% |
| Dobras | 1.094 | 817 | 1.129 | 1.077 | 990 |
| Cruzamentos | 196 | 195 | 191 | 180 | 183 |
| Cruzamentos sem A4, que varia à toa | 120 | – | 133 | 128 | 135 |
| Passos até parar, mediana | 171 | – | 224 | 227 | 233 |
| Passos, a cena mais lenta | 417 | – | 714 | 1.389 | 1.216 |

Os 10 corpos que sobram sem pedido são textos de laço.

Com folga compacta (`nodePad: 0.75 * line`), o código final dá área +0,9%, linhas −1,1%, cruzamentos de 219 para 260 e 262 textos com corpo. Os casos que descumprem uma regra caem de seis para um, o de `07-pontas`, que espera a pergunta 10 de `PENDENCIAS.md`.

Nas medidas da prova (`bench/prova/medir.mjs`), as doze cenas dão +11% no que o motor otimiza e −1% no que o leitor sente; as 24 geradas, +7% e +1%.

Rejeitado:
- **Nenhum corpo:** 117 textos ficam sem lugar.
- **Deixar o texto que pediu sair do corpo:** 41 voltam a ficar longe dele, que é o erro de antes.
- **Pedir metade por vez, ou um quarto:** resultado parecido, com um número a mais.
- **Pedir um só por vez na cena inteira:** área −8,7%, mas até 3.310 passos na folga compacta.
- **Devolver o corpo para onde o texto foi parar e seguir:** os nós fecham o vão, e o texto pode perder o lugar de novo. Não há garantia de que pare.
- **Abrir espaço com o menor calor possível:** os nós afastados não voltavam a se alinhar. E1, E2 e E4 perdiam todo o alinhamento, e a nota de leitura da prova caía 8%.
- **Com o calor de uma reorganização (`reflowKick`, 0,1):** alinha igual, mas A4 não para em 3.000 passos. De 0,02 a 0,1, 0,04 deu a melhor leitura com menos passos, e virou `live.roomKick`.

### O texto anda com os seus dois nós
Uma força que esfria puxava o texto para o meio do vão. Quando outro pedido empurrava os dois nós, ele ficava para trás, e a linha descia até ele e voltava: foi o que o autor viu em «devolve», na máquina de estados. Agora o que o meio dos dois nós anda, o texto anda. No protótipo, as dobras caíram de 1.077 para 1.035.

### Quem pede sai da rota de medida
As pontas já são escolhidas por uma rota `manhattan`, seja qual for o modo. O pedido usa a mesma. Em `straight` e `curved`, o texto desliza na linha desenhada; se não cabe nela, fica onde coube na rota de medida, e a linha passa por ele. Com isso os nós ficam idênticos nos três modos, conferido em 35 cenas. Decidir pelo modo da linha também cumpria as regras, mas trocar o modo moveria nós.

### A parede é uma linha
O roteador não enxergava a parede de um container aberto. Ela entra no cálculo como uma linha que não anda. Quem está bem em cima dela sai para o lado em que tem mais lugar. O texto guarda dela a distância que guarda de outra linha, e as arestas ficam ao lado dela como ficam ao lado umas das outras. Não há número nem regra à parte. Vale em `manhattan`, o único modo que separa linhas vizinhas; em `straight` e `curved`, uma linha rente à parede continua possível, como duas linhas rentes uma à outra.

### Em que containers o texto entra
O texto vive no menor container que contém as duas pontas. A primeira versão o deixava fora de todos os outros. O autor viu o custo na cena A2: os nós se afastavam para o texto ficar do lado de fora, e a área crescia 27%. Com o texto entrando, cresce 4%. `text.enter: false` guarda a primeira versão.

### O que se guarda entre um arranjo e outro
Os textos com corpo passam para a sessão seguinte junto com o lugar deles, como já acontece. Refazer os pedidos a cada arrasto foi medido em nove cenas: o arranjo final é parecido, e a mediana para assentar sobe de 193 para 315 passos. Com os pedidos mantidos, o código final assenta em 189, contra 188 antes, e os outros nós andam 6,3 linhas na mediana, contra 3,6.

## Risks / Trade-offs

- **Demora mais para parar.** O pedido parte da cena assentada, com pouco calor. Se incomodar no app, a saída é pedir antes de parar de vez.
- **Os cruzamentos sobem de 120 para 135 sem a cena A4, e de 219 para 260 na folga compacta.** Com menos vão entre os nós, mais linhas dão a volta por fora. Cruzar não custa nada para o cabo (pergunta 9 de `PENDENCIAS.md`).
- **Espaço aberto que deixou de ser preciso** fica até a cena ser arrumada do zero. A regra das regras põe compacto antes de estável; se aparecer na prática, os pedidos se refazem ao editar.
- **Reabrir uma cena parada a move um pouco mais.** Sem mudar nada, o nó que mais anda em cada cena passa de 1,9 para 2,8 unidades na mediana de 54 cenas, e 15 cenas passam de meia linha de texto, contra 8 antes. Em cinco, um ou dois textos que cabiam por pouco passam a pedir espaço.
- **Durante o arrasto, um texto pode ficar sobre um nó por alguns quadros:** 220 de 4.440 textos medidos quadro a quadro, contra 162 antes.
- **Uma região pode deixar de valer por causa do texto:** dois nós da mesma camada presos ao mesmo ponto se separam se a aresta entre eles tem texto, com aviso. É a precedência de antes.
