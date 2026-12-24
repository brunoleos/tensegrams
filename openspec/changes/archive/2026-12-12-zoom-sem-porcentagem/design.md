# Design: Zoom sem porcentagem e detalhe de perto

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### O que mudou na navegação

- **Zoom sem porcentagem e detalhe de perto (2026-12-12, decisão do
  autor).** Sem "100%" global: o HUD mostra o lugar (caminho de containers
  que dominam a tela), "Ajustar" não passa do tamanho de leitura (antes
  ampliava até 2×) e inclui as regiões desenhadas; "Aa" leva ao tamanho de
  leitura do lugar; o limite de aproximação acompanha o subdiagrama mais
  fundo. O texto some ou aparece por elemento, pelo tamanho na tela. `detail`
  no nó é o conteúdo extra que só aparece de perto e não entra no tamanho.
  Ficou de fora: enquadrar a seleção; laço (A7) continua sem desenho.
