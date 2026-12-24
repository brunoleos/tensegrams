# Design: Laço: aresta de um nó para ele mesmo

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Como o laço é roteado

O laço (`[a, a]`, ESPECIFICACAO A7) é roteado à parte (`routing/loops.js`),
depois do desvio: os roteadores e o A* não o veem, porque não há direção
entre um nó e ele mesmo, e o motor também não (cada nível já descartava
arestas com as duas pontas no mesmo corpo). Forma: sai pela face horizontal
e volta pela vertical, contornando um canto por fora; spline no reto e no
curvo, polilinha no ortogonal. As medidas são frações do menor lado do nó,
então o laço acompanha a escala do subdiagrama sem consultá-la. Ele não
reserva espaço no layout: o canto é escolhido entre os que não encostam em
outro nó, mas um nó pode chegar depois e encostar.
