# Design: Auditoria dos testes por mutação

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Achados e efeito na bancada

`scripts/mutate.mjs` (174 mutantes, sem dependência; uso no cabeçalho) achou
52 sobreviventes e dois bugs, ambos corrigidos:

- **Ortogonal atravessava o nó** (M4): o passe de perpendicularidade desfazia
  o desvio do A*. Agora a rota parte de stubs perpendiculares às faces e o
  passe saiu da `obstacle-route`; com obstáculo colado à face, desviar vence
  chegar perpendicular.
- **Container × folha com pesos iguais não dividia 50/50** (ADR-0021): a força
  composta era dividida entre os n descendentes (o container tinha massa n e
  absorvia 1/(n + 1)). Agora cada descendente recebe a força inteira.
  Bancada (ex: + syn:30 + syn:100, 3 seeds), antes → depois: 0 sobreposição e
  0 contenção nos dois; cruzamentos syn:100 1352 → 1241, syn:30 84 → 85;
  deslocamento após uma edição (Δ warm final, média) syn:100 4,4 → 6,5 px,
  syn:30 14,7 → 19,4 px; reaquecimento final ≤ 0,8 px. Aceito: a divisão
  certa é o requisito; a perda em M3 fica dentro das faixas medidas antes.

Mutação não é gate (custa ~15 min); rodar ao mexer no motor ou no routing.
