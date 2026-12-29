# Design: a aresta é um cabo

## Context

Motivo no [proposal](proposal.md). Hoje o motor posiciona os nós por distância no grafo, atrator central, regiões e colisão, e o texto da aresta é um corpo no vão entre os dois nós. As pontas e a rota vêm depois e não voltam ao motor.

## Goals / Non-Goals

**Goals:** um custo só para posição, contato, rota e texto; nenhuma regra a mais; o motor continua iterativo, visível e parando sozinho.

**Non-Goals:** mínimo global; cabo que puxe o nó de dentro de um container para o vizinho de fora; separação de linhas em `straight` e `curved`.

## Como se mede

Medir só comprimento e dobras premia a própria regra. Por isso há dois grupos: o que o **cabo** otimiza, e o que o **leitor** sente e o cabo não otimiza diretamente.

| Grupo | Medidas |
| :--- | :--- |
| Cabo | comprimento, dobras |
| Leitor, na linha | cruzamentos, linha sobre linha, textos ruins (encobertos, riscados ou fora da linha), títulos de container riscados, a aresta mais difícil de seguir |
| Leitor, nos nós | nós em grade, compacidade, simetria, regularidade dos trechos, distância no papel contra distância no grafo |

As medidas dos nós vêm do HOLA (Kieffer, Dwyer, Marriott e Wybrow, 2016, [artigo](https://skieffer.info/publications/kieffer2016hola.pdf)): 17 pessoas arrumaram à mão oito diagramas ortogonais, e outras 65 escolheram os melhores. Compacidade e grade acompanharam a preferência nos oito; dobras e simetria, em sete; cruzamentos, em quatro.

A nota de cada grupo é a melhora média contra hoje, por cena e por medida, com peso igual. **É uma bússola, não um veredito**: os pesos são arbitrários, diferenças de até uns três pontos são ruído, e quem aprova é o autor.

## Decisions

### O cabo puxa por eixo, com força constante
Força igual em cada eixo, a qualquer distância, que só afrouxa no último quarto de linha. Vários vizinhos levam o nó ao alinhamento com um deles, e não à média, onde não ficaria alinhado com ninguém. Afrouxando já na última linha, a grade ia só a 38%, e não a 60%. Tração e atração central variaram quatro vezes ou mais sem a nota mudar muito: o que importa é a firmeza no fim.

Rejeitada: a mola com comprimento de repouso, hoje escondida no motor. Ela tem um comprimento em pixel e não alinha.

### O texto desliza; se não couber, a linha vai até ele
Roteia-se sem o texto e procura-se na linha o lugar livre mais perto do meio. Quem não acha volta ao lugar que o motor reservou, e a rota é refeita, em até oito voltas. Com a cena em movimento são duas, partindo dos textos do quadro anterior.

- **Linha sempre pelo texto, como hoje:** um terço das dobras existe só por isso.
- **Só deslizar:** de 38 a 50 dos 158 textos ficavam ruins. Com a volta ao lugar reservado, um.
- **Texto preso à rota dentro do motor:** a cena levou de duas a quatro vezes mais passos para parar, e os nós pioraram.

### Linhas no mesmo corredor se separam depois da rota
Os trechos sobrepostos se afastam por `endpoints.spacing`, limitados pelos nós ao lado, na ordem em que saem do corredor, para não se cruzarem. É a lei da colisão entre nós, aplicada a trechos. Onde não cabe, só aquele par se aperta.

Medido nas doze cenas: 136 cruzamentos com essa ordem, 147 com a ordem dos nomes, 163 com a inversa. Antes de separar, havia 110 à vista e ao menos 27 escondidos sob outra linha; separadas, 127. A separação não cria cruzamento no total: mostra os que já existiam.

### A ponta desliza quando custa menos que a dobra
O limite deixa de ser «meia seta» e passa a ser a dobra: uma linha de texto, somando os dois lados. O resultado é igual ao da regra provisória, sem número próprio.

### Uma partida só
Girar a posição de partida e ficar com a cena de menor custo leva a nota do cabo de 25% para 40%, e a do leitor de 24% para 27%. Custa quatro vezes o tempo e esconde passos que a spec manda mostrar. Fica para depois, se o autor quiser.

## O que cada parte vale

Medido no protótipo, para decidir. Os cruzamentos eram contados a menos, igualmente em todas as linhas. Doze cenas da prova, melhora média contra hoje. Medido com separação de 13,5 unidades; com o `spacing` da config (18), o conjunto dá 24% e 22%.

| Variante | Cabo | Leitor |
| :--- | ---: | ---: |
| Tudo | 25% | 24% |
| Sem a força nos nós | 12% | 9% |
| Sem separar as linhas | 25% | 15% |
| Com a linha presa ao texto e sem separar as linhas | 5% | 6% |
| Sem deslizar a ponta | 13% | 22% |

**Regras provisórias retiradas**, em cinco partidas por cena:
- **«De costas»:** a nota do leitor foi melhor sem ela em quatro das cinco.
- **«Pender para o destino»:** empate.

**Em 24 diagramas gerados**, fora do ajuste: cabo 30%, leitor 29%, dobras menores nos 24, e nenhum pior na nota do leitor.

**O custo do cabo prevê o que o leitor sente?** Em parte. Entre sete partidas da mesma cena, a correlação de postos com os cruzamentos é 0,37 e com as arestas difíceis, 0,39. Com grade e compacidade, quase zero. Por isso os dois grupos continuam separados.

## Na versão implementada

**Nota contra antes**, com a medição corrigida: na prova, cabo 28% e leitor 16%; nos 24 gerados, 33% e 25%. As dobras caem nos 24 gerados e em 11 das 12 cenas.

**Tempo da rota**, por quadro em movimento, mediana das cenas de 1 a 21 ms, e 54 ms em A4: o mesmo de antes (1 a 27 ms, e 70 ms). Ao parar, até 41 ms, e 106 ms em A4 (antes, 29 e 37).

**Edição:** tirar uma ligação quase não move os nós em onze das doze cenas. Em A2, eles andam cerca de uma linha.

**Um defeito do motor apareceu e foi consertado:** o texto de um laço e outro texto se empurravam no eixo em que nenhum dos dois podia andar. E2 passa a assentar em 269 passos, em vez de bater no limite de 482.

**Proibir o gancho quebrou uma premissa da busca.** Ela monta a grade só com as coordenadas das pontas e dos nós, que sempre continha um caminho. Sem poder voltar sobre si, dois tocos que passam um do outro por uma ou duas unidades ficavam sem rota, e a linha saía inclinada em `manhattan`. A grade ganhou o meio entre as pontas, e os tocos encurtam até se encontrarem. As medidas não viam isso; a imagem de E4, sim. Agora há teste com cenas inteiras.

**Não foi preciso refazer só as rotas que mudaram.** O desenho previa isso para caber num quadro; partir dos textos do quadro anterior bastou.

## Risks / Trade-offs

- [A4 ganha cruzamentos] → vêm do lugar dos nós, não da separação. Só um cabo que soubesse dos cruzamentos os evitaria; fica para quando o autor julgar a cena.
- [Ajuste às doze cenas] → os 24 diagramas gerados entram na bancada e são medidos junto.
- [O cabo não atravessa container] → em A2, componentes ficam longe do vizinho de fora. Fica para um change próprio, se o autor vir problema.
- [Linha sobre o título de um container] → a prova passa a medir; o título como obstáculo fica em `openspec/PENDENCIAS.md`.
- [Linhas sobrepostas em `straight` e `curved`] → não se separam; em `straight`, a sobreposição não cai (207 → 212). Fica no `concurso-de-roteamento`.

## Migration Plan

Corte seco. Protótipo, medidas e folhas ficam em `~/docs/tensegrams/aresta-e-um-cabo-2026-12-29/`, na máquina do autor.
