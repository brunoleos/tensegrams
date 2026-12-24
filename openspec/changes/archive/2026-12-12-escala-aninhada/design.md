# Design: Container é um subdiagrama com escala própria

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Consequências aceitas e custo medido

- **Escala aninhada (2026-12-12, decisão do autor; corte seco).** Um
  container com filhos é um subdiagrama: `src/layout/nested.js` roda o motor
  uma vez por nível, com os filhos diretos como corpos simples, e enquadra
  cada conteúdo dentro do contorno do container (fator ≤ 1, centrado). O
  container deixou de ser o envoltório dos filhos: tem o `size` declarado ou
  um automático que cresce com a raiz do número de filhos diretos. Saíram o
  corpo composto (`container-bodies.js`), a regra de cobertura, a coesão de
  container e a semente por hierarquia. Motivo do autor: cada subsistema é
  um diagrama com seu "100%" local. Consequências aceitas: (a) membros de
  dois containers sobrepostos podem ficar uns sobre os outros (S3a revista);
  (b) mudar o número de filhos de um container automático o redimensiona;
  (c) durante o arrasto de um filho o enquadramento do nível fica congelado
  e se reajusta ao soltar; (d) uma aresta que sai de um container é
  desenhada na escala de fora, maior que o nó de dentro. Regra rígida e
  ordem passaram a valer para containers (são corpos).
  **Custo medido (bancada, 5 sementes):** cada nível se arruma sem enxergar
  os outros, e os cruzamentos sobem nos sintéticos, onde as arestas ligam
  nós ao acaso através dos containers: syn:100, média 432 → 660. Virar a
  semente do conteúdo para os vizinhos de fora (`orientSeeds`, rotação ou
  espelho) recupera parte: 557 (+29% sobre antes); syn:30, 28 → 31;
  syn:300, 4781 → 5935; `ex:containers`, 1 → 0. Em troca: sobreposição
  segue 0, o deslocamento após edição cai (syn:100: 3,7 → 1,8 px em média)
  e o tempo cai ~8× (syn:100: 193 → 26 ms; syn:300: 1657 → 147 ms). O
  critério M2 fica registrado como piorado nos sintéticos; diagramas reais
  têm a maioria das arestas dentro do container.
