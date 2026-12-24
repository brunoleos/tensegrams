# Design: A forma desenhada é a forma declarada

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Forma e caixa

A forma (`shape`, ESPECIFICACAO N2) fica inscrita na caixa do nó e encosta
nos quatro lados dela: a caixa continua sendo o que o nó ocupa para
sobreposição e desvio (N4), então nada no motor nem no roteamento muda. Os
roteadores levam a ponta à caixa; um passo final (hoje
`routing/endpoints.js`, antes `shape-anchors.js`) a leva até o contorno, o que mantém a chegada
perpendicular no ortogonal e no curvo. O tamanho automático cresce a caixa
até o retângulo do texto caber dentro da forma (fator calculado por forma;
o círculo é quadrado). Polígono e estrela são regulares, com `sides`. Os
stubs antigos de `src/shapes/` (do routing físico, sem leitor) saíram.
