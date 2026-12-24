# Design: Regiões e ordem unificam cinco mecanismos

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Sintaxe, medidas e alcance do atrator

- **Ordem** é propriedade do nó dentro de uma região ordenável; alinhar é
  região reta rígida. **No código desde 2026-12-09** (regiões e ordem
  juntas), com sintaxe `regions:` no topo + `region:`/`order:` no nó (região
  anônima inline permitida, para não exigir um nome só para fixar um nó);
  `pin`, `constraint`, `attractTo`, `repelFrom` saíram em corte seco.
  Bancada antes (508e95a) e depois: exemplos e syn:30/100 iguais dentro do
  ruído (0 sobreposições; syn:100 382→374 cruzamentos, Δ após edição
  9,3→9,9 px). O alcance do atrator central ficou em 2000 px: com 600 px a
  cena de 100 nós (raio maior que 600) ficava frouxa e inserir um nó a
  deslocava 166 px em vez de 31 px.

### Por que um conceito só, e por que o perfil linear

Um conceito só substitui cinco mecanismos que hoje existem separados
(atrator central, forças por tag, coesão de container, `constraint`, `pin`).
O perfil de força é o da **zona de força** do ADR-0011, medido no playground
de física (cenários C1–C5): entre perfis constante, barreira 1/d, potência e
linear, o linear foi o único sem tremor, estável e de um parâmetro só.

### O que as zonas simples resolvem

| Zona | Atraindo | Repelindo |
|---|---|---|
| Ponto | reunir em torno de um lugar (o centro, um nó) | afastar de um lugar |
| Reta | alinhar numa linha (nível, raia, eixo do tempo) | separar dois lados |
| Círculo cheio / retângulo / polígono | manter numa área | área proibida |
| Anel / moldura | distribuir ao redor (radial, borda) | — |

### O que já era uma região

| Hoje | Como região |
|---|---|
| Atrator central | ponto no mundo, alvo todos, atrai |
| `attractTo` / `repelFrom` por tag | ponto derivado de cada membro do grupo, alvo o nó que declara |
| Coesão de container | ponto derivado do centro dos membros, alvo os membros, atrai |
| `constraint: axis-x / axis-y` | reta rígida |
| `constraint: rect / circle` | retângulo ou círculo rígido |
| `constraint: parent-bounds` | retângulo rígido preso ao container |
| `pin` | ponto rígido |
| Container (C2) | região desenhada, de zona derivada dos membros |
