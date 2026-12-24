# Design: Aviso de regras que não podem valer juntas

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Por que ler no repouso

O aviso de conflito (ESPECIFICACAO R7, T4, seção 9) é lido depois que o
motor assenta (`layout/conflicts.js`), não previsto na descrição: o motor já
aplica as regras por precedência, e o que fica de fora é o que ele não
conseguiu cumprir, inclusive combinações que só aparecem com a geometria
(uma ordem contra uma região, dois nós fixados no mesmo lugar). Com o motor
andando quase toda regra está "a caminho", por isso só no repouso. Folga de
2 unidades.

A detecção expôs um defeito da âncora `scene`: ela era o centro de todos os
nós a cada passo, o que inclui o próprio nó que a regra posiciona, e
deslocamentos diferentes a partir dela se contradiziam (dois nós em x 0 e
x 300 da cena saíam a 600 um do outro; todo diagrama com `scene` avisaria).
Naquele dia `scene` passou a ser o centro da cena como nasceu na sessão, o
mesmo alvo parado do atrator central (R6a). Saiu no mesmo dia (abaixo).
