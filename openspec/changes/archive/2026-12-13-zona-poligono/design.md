# Design: Zona de contorno livre

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Contorno e regra rígida

`shape: polygon, points: [[x, y], …]`: os vértices são deslocamentos a partir
da âncora (P7) e aceitam medidas e variáveis. Dentro é o que a regra
par-ímpar diz (côncavo vale; um contorno que se cruza tem buracos). A regra
rígida de atrair leva o centro do nó para dentro, sem encolher a zona para o
nó inteiro caber: no círculo e no retângulo o encolhimento é exato e barato;
num polígono côncavo seria uma soma de Minkowski, que fica para quando um
diagrama pedir. O ponto de referência (para `anchor: { region }`) é a média
dos vértices.
