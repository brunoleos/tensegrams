# Design: Corte de `anchor: scene`

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Motivo e consequências

`anchor: scene` saiu, em corte seco (sem aviso de migração desde o corte
do P8: `scene` é só um id que não é nó, e cai no aviso genérico de âncora
que não é nó). O autor apontou que pontos `x`/`y` a partir da cena violam P7:
toda posição é relativa a OUTRO ELEMENTO, e o centro da cena não é um
elemento — deslocamentos a partir dele são coordenadas disfarçadas. A
âncora `scene` tinha sido proposta minha, não decisão do autor. "Fixo em
relação a outro nó" continua: `{ shape: point, x: 1.5 * a.width, anchor: a, k: rigid }`.

Duas consequências:
- Região sem elemento onde se apoiar neste desenho (members sem membros,
  camada vazia, nó escondido ou recolhido) não vale, em vez de cair no
  centro da cena.
- Dentro de um container, a âncora no próprio container vale: o subdiagrama
  é o container, e o centro dele é o centro parado do nível (o mesmo do
  atrator central daquele nível). Antes isso era escrito com `scene`.

O atrator central fica: é interno, não é descrição.

### Propostas registradas como decisão, por engano

- A âncora `scene` (2026-12-12) e a equivalência unidade = px foram
  propostas minhas registradas como decisão; ambas contrariavam P7/P8.
