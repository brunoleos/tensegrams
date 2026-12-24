# Design: Pontas de aresta com colisor

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Regras, propostas aceitas e medidas

Cada ponta toca o contorno, chega dentro de um ângulo da normal (`angle`, 0
a 90 graus; 0 = rígida) e tem um colisor circular do tamanho da seta (cresce
com a espessura; `size` é coeficiente). O colisor colide com as outras
pontas e com os nós vizinhos, e a ponta só desliza pelo contorno do próprio
nó: as arestas continuam passivas. Perna fora do ângulo ganha um toco do
diâmetro do colisor. Cada roteador tem sua configuração: o reto desliza
antes de pôr toco; o curvo mexe no ponto de controle; o ortogonal tem
`mode: stub` (padrão, decisão do autor: toco quebrado na normal) e `rigid`.
Padrões em `router.endpoints` e `router.<roteador>.endpoints`; a aresta
sobrescreve por ponta em `start:`/`end:`, blocos que absorveram
`startStyle`/`endStyle` (opção (a) do autor). Saíram
`options.snapContainerAnchor`, `snap` na aresta e o passo
`snap-container-anchors`. Propostas minhas aceitas pelo autor: o toco tem o
diâmetro do colisor; sem lugar livre, as pontas se distribuem e a
sobreposição é aceita, sem aviso; precedência nó > ponta > texto.
Proposta minha, não confirmada: os dois deslizamentos (o do reto até caber
no ângulo e o dos colisores) entram no orçamento do desvio — durante o
movimento, se o quadro passa de ROUTE_BUDGET_MS, ficam para quando o motor
assenta; contato, ângulo e toco valem em todo quadro. Medido no syn:300: o
quadro cai de 228 ms para 3 ms (reto) e o passe completo assentado leva
~80 ms.
