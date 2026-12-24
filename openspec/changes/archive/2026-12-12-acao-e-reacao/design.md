# Design: Regra rígida com ação e reação

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Achado e correção

- **Regra rígida com ação e reação (2026-12-12).** Achado ao montar um
  diagrama com todas as configurações: nós presos rigidamente a uma âncora
  e espremidos contra ela por um nó grande empurravam a âncora pela colisão
  e eram repostos de graça pela regra — a cena fugiu 6800 unidades em 480
  passos, e o atrator central (força limitada) não segurava. Agora a
  correção é repartida entre o nó e a âncora (ESPECIFICACAO R3b) e as
  constraints rodam em 6 passes por passo quando há mais de uma. Custo: a
  âncora de peso normal recua metade da correção (antes, nada); âncora com
  `weight: 1` mantém o comportamento antigo. Força de região (k numérico)
  segue sem reação: é limitada, e o atrator central a equilibra.
