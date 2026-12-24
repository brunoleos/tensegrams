# Design: Região pertence a um container

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Pertinência

Uma região pertence a **um** container, declarado com `parent:` na região
(sem ele, à raiz); a escrita dentro do nó é do container do nó. Um nó
pertence a um container e pode ser restringido por várias regiões, todas do
seu container (a grade continua sendo linha ∩ coluna). Âncora e `targets`
valem dentro do container. Antes, uma região com membros em subdiagramas
diferentes virava uma cópia por subdiagrama, sem aviso: nas raias, a ordem
dos passos valia dentro de cada raia e ninguém sabia. Agora o membro de
outro container avisa e fica fora. Consequência aceita: raias com passos
ordenados através delas não são cobertas (fica para depois).
