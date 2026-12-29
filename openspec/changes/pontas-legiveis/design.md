# Design: pontas legíveis

## Context

Hoje o roteador liga centro a centro, o desvio refaz a rota se há um nó no caminho, e `placeEndpoints` corrige as pontas por último, movendo-as para o ângulo, para longe das vizinhas e para o toco. Cada correção emenda uma rota que já estava pronta. Num losango com duas saídas, a segunda ponta sai do vértice e a rota ganha um gancho; com o colisor desligado, o gancho some.

Medido em 2026-12-26 nas doze cenas da prova, em `67f9b33`:

| O que | Resultado |
| :--- | :--- |
| Pontas em retângulos, no `orthogonal` | 365 |
| Sozinhas na sua face | 182, das quais 164 já no meio dela |
| Dividem a face com outras | 183, com até 5 na mesma face |
| Losangos | 20: 17 com três ligações, 2 com quatro, 1 com seis |
| Pontas em losangos já num vértice | 46 de 65 |
| Arestas no `straight`, com `angle: 0` | 215, das quais 41 são uma linha só, todas horizontais ou verticais |
| No `straight`, com `angle: 90` | 47 são uma linha só, 27 delas inclinadas; 85 têm dobras e só trechos horizontais e verticais, por causa do desvio |

Os padrões vivem em três lugares (motor, painel e texto de exemplo) e já divergem: o painel promete meia linha em `cornerRadius`, e o app desenha canto vivo.

## Goals / Non-Goals

**Goals:** ponta e rota independentes, com um contrato só entre as duas; todo padrão num texto só.

**Non-Goals:** separar arestas que correm juntas, limitar o ângulo de cruzamento e dar portas a containers, que ficam no `concurso-de-roteamento`; formas novas, como o paralelogramo; pôr na config os padrões de atributos que não são de aresta (pergunta em `PENDENCIAS.md`).

## Decisions

### A ponta vem antes da rota

```
nó --[ contato + toco ]--( rota )--[ contato + toco ]-- nó
```

Cada ponta entrega à rota os seus candidatos: contato, direção permitida e fim do toco. A rota liga fim de toco a fim de toco e não conhece a forma do nó. A busca já aceita várias saídas e chegadas de uma vez (as quatro faces, em `portsOf`); passa a receber os pontos de `snap`. Com `angle` maior que zero, a direção do toco é a da rota, limitada ao ângulo.

A ordem: escolher os pontos de todas as arestas, montar as filas, rotear com os contatos finais. Nada move uma ponta depois.

- **Rejeitado pelo autor:** `manhattan` pular os pontos em lado inclinado. Punha o modo mandando na ponta.
- **Rejeitado:** deslizar a ponta até o reto virar uma linha só. Existia para compor `angle: 0` com o centro a centro; com pontos de contato, perde o sentido.

### A exceção é por forma e por nó, sem «grupo»
A primeira ideia era filtrar por container ou camada de visão. Com o padrão na forma e a exceção no nó, nenhum nó recebe duas respostas, e a linguagem não ganha conceito novo.

### Fila no lado, vértice sem fila
Metade das pontas em retângulos divide a face, então pôr todas no mesmo ponto empilharia metade das setas. Mandar a segunda para outra face faria a aresta dar a volta no nó. No vértice, a fila deixaria a seta inclinada, que foi a queixa de F5.

### O modo é uma guia; o raio é acabamento
`straight` e `manhattan` produzem uma guia de vértices, e o raio arredonda cada um. `manhattan` busca na grade de hoje. `straight` busca no grafo de visibilidade, cujos vértices são os cantos das caixas com folga. `curved` usa a guia do `straight` e a troca por uma curva contínua, conferida contra os nós contornados.

Um quarto modo, piecewise, foi rejeitado: com `angle: 0` e raio, o `straight` já sai em curva, segue reto e chega em curva. Se um dia for preciso curvar no meio de um trecho, entra como mais um valor de `mode`.

![Modos, na mesma cena](esbocos/modos.png)

![O mesmo ângulo em cada modo; espaçamento e toco](esbocos/pontas.png)

Os esboços foram feitos fora do produto. No primeiro, o reto ainda não tem fila.

### `arrow` como medida
`stub` e `spacing` só fazem sentido em relação à seta, que cresce com a espessura e com a escala do subdiagrama. Escritos em `line`, uma aresta grossa teria a seta maior que o toco. Um número puro, como o `size` de hoje, esconderia que é um comprimento. `arrow` vale só no bloco `endpoints`; `line` também é aceito nele. Com os padrões, dois tocos somam 3 linhas, exatamente o vão entre dois nós com a folga de 1,5 linha de cada lado.

### `angle: 0` para todos
Escolha do autor. A alternativa era `90` no reto, que daria uma linha só de ponto a ponto, com a seta às vezes deitada na face.

### A config é um texto só

```yaml
router:
  mode: manhattan            # straight | manhattan | curved
  radius: 0.5 * line         # 0 = canto vivo
endpoints:
  snap: shape                # o padrão de cada forma
  angle: 0                   # 0 = perpendicular, 90 = livre
  stub: 2 * arrow
  spacing: 1.5 * arrow       # 0 = todas no mesmo ponto
  start: { style: none }
  end: { style: filledArrow }
```

Esse texto, com `live` e `collision`, é exportado por um módulo. O motor lê os padrões dele, o painel mostra os valores dele, e o app novo abre com ele. O esquema do painel fica só com tipo, limites e ajuda. As chaves que faltam entram pela árvore do `yaml`, que preserva comentários e ordem.

Os `snap` de cada forma ficam na definição da forma, e não na config, que diz `shape`.

### O que a implementação acrescentou

Cinco regras não estavam no desenho aprovado. Vieram das imagens das doze cenas. São **provisórias**, por decisão do autor (2026-12-29): «Mantenha as regras como provisórias. Nao quero endurecer o framework com regras ad hoc. A solução deve ser a mais genérica, simples e elegante possível.» Ficam até um princípio geral as substituir, e o change não é arquivado com elas:

- **Uma dobra conta como uma linha de texto.** «A mais curta» ao pé da letra trocava um Z por três dobras para poupar poucas unidades. Com o peso, os cruzamentos caíram de 8 para 5 em A2 e de 3 para 1 em E1, na mesma posição de nós.
- **O contato se mede sempre pela rota `manhattan`.** Medido pela rota de cada modo, trocar o modo mudava o ponto de contato, contra a separação pedida pelo autor.
- **O texto pende para o destino.** O motor o deixava no meio dos dois nós, debaixo da decisão, e a saída pelo vértice do lado tinha de voltar para buscá-lo.
- **Quase alinhados ficam alinhados.** A ponta sai do meio da face até meia seta, para não haver um degrau de poucas unidades.
- **Sair de costas para o destino custa mais.** A linha faria um gancho junto ao nó. O custo cresce aos poucos, porque de uma vez a ponta oscilava no limite.

Tempo de CPU por rota completa, com o código quente, na mesma máquina carregada (antes, em `67f9b33`):

| Cena | Antes | Depois |
| :--- | ---: | ---: |
| E3 | 0,6 ms | 0,7 ms |
| E1 | 7,5 ms | 7,8 ms |
| A2 | 3,8 ms | 12 ms |
| F1 | 8,2 ms | 16 ms |
| F5 | 6,4 ms | 19 ms |
| F2 | 3,0 ms | 22 ms |
| A4 | 66 ms | 41 ms |

Bancada, antes e depois (os quatro exemplos e 30 nós ao acaso): todas assentam, sem sobreposição e com os mesmos cruzamentos. Na de 30 nós, 3 pares de setas ficam a menos de uma seta um do outro, em lados com mais pontas do que cabem; antes o colisor as espalhava por outras faces.

As cenas de decisão ficam mais caras, porque cada saída compara os vértices livres. Acima de 12 ms, o desvio espera o motor assentar, como já valia.

### Os nove parâmetros que o painel não mostra

| Parâmetro | Proposta | Motivo |
| :--- | :--- | :--- |
| `textGap` | entra em `live` | muda o desenho: folga em volta do texto |
| `substeps`, `restSpeed`, `restTicks`, `velocityCap` | constante do motor | integração e parada; mexer só desestabiliza |
| `seed` | constante do motor | só a bancada troca a semente |
| `connectivitySpring`, `edgeSpring`, `edgeRestLength` | constante do motor | experimento desligado; a bancada passa direto ao motor |

## Risks / Trade-offs

- [A escolha do ponto oscila com o diagrama em movimento] → a ponta só troca de ponto se o ganho passa de uma linha de comprimento; teste com o nó tremendo no limite entre dois pontos.
- [Mais candidatos e grafo de visibilidade custam tempo; A4 já leva cerca de 240 ms por rota] → medir antes e depois, com obstáculos sob demanda, como hoje; acima do orçamento, a rota espera assentar, como já vale.
- [O laço entre meios de face fica maior que o de hoje] → a prova tem laço em E2 e E4; levar as duas imagens ao autor.
- [O `curved` corta por dentro da folga] → conferir a curva contra os nós e apertar onde encosta.
- [É grande para um change só] → os grupos de tarefas são independentes na ordem dada, cada um com a suíte verde e o seu commit.
