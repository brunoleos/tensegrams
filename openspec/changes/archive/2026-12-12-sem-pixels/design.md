# Design: Nenhuma dimensão em pixels, primeira versão

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### O que foi feito e o erro

- **Sem pixels (2026-12-12, premissa do autor).** Toda medida é um número
  na unidade do diagrama (`1` = a borda mais fina; `line` = uma linha de
  texto = 16) ou uma expressão com `vars:` e com o tamanho de outro nó
  (`a.width`). **Erro meu (2026-12-13):** implementei com a unidade valendo
  numericamente o que o "px" valia, "sem conversão" — o número solto
  continuou sendo pixel com outro nome, e não atende a premissa. A versão
  que vale está em "P8 de verdade" (abaixo). O nó sem `size` se ajusta ao
  texto, com mínimo de 9 × 3 linhas (rótulos curtos dão nós iguais). No
  navegador o texto é medido com a fonte real; fora dele (testes, bancada),
  por uma tabela fixa, para o resultado ser o mesmo em qualquer máquina. O
  tamanho de um nó não cita container com filhos nem fecha ciclo. A borda
  padrão passou de 1,5 para 1 (é a unidade); `border` e `thickness` são
  desenhados.
