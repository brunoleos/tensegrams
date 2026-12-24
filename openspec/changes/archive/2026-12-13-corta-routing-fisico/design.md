# Design: Corte do routing físico antigo

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### O que saiu e por quê

Saiu `src/routing/physics/` e o que só ele usava: `snap-endpoints`,
`snap-resolver`, `face-select` e `crossings` (cruzamentos entre arestas de
mesma `edgeLayer`); na colisão, os pares aresta × aresta. Na DSL,
`options.routing`, `snap`/`snapGroups` no nó e `edgeLayers`/`style`/
`endpoints` na aresta viram aviso de migração; na config, `routing` também.
Sem o motor antigo, as bandeiras `options.routing.algebraic` (que desligavam
o recorte de pontas em containers e o encaixe na face externa) não tinham
mais motivo: os dois passos valem sempre. Arestas não têm regra entre si.

Por quê: o MVP fixou o roteamento algébrico com desvio A*, e o motor antigo
custava manutenção sem ser usado. A hipótese C (arestas como corpos) pode
partir do histórico: o último commit com ele é `933567f`.
