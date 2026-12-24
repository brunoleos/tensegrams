# Design: Nenhuma posição absoluta (P7)

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### P7 no motor

- **Sem posição absoluta (2026-12-12, premissa do autor).** Nada na
  descrição é coordenada do plano: toda região tem âncora (nó, container,
  camada, outra região, `members`) e `x`/`y` são deslocamentos (`scene`
  saiu em 2026-12-13, ver abaixo).
  Sem âncora, avisa e flutua com os membros. O ponto rígido deixou de fixar
  o nó no mundo; fixar num lugar é só estado de sessão (arrasto). O atrator
  central puxa para o centro da cena no início da sessão, parado até a
  próxima edição: tentei o centro acompanhando os corpos a cada passo e a
  cena inteira deslizava (forças sem reação: peso desigual na colisão,
  regra rígida presa a uma âncora); corrigir isso recentrando a cena a cada
  passo quebrava "o nó de peso maior não cede". Numa edição, o centro vem
  da sessão anterior (`live.sceneCenter`, estado de sessão como as
  sementes): recalculá-lo a cada edição somava uma deriva por edição
  (bancada: `ex:containers` 8 → 13,5 px, `ex:intro` 2,5 → 0,6; com o centro
  repassado voltam a 8,3 e 2,6). Bancada antes/depois (`9eeacd8` × esta
  mudança, `syn:100` × 5 seeds): 0 sobreposições, cruzamentos e deslocamento
  após edição iguais dentro do ruído (2,2–5,9 px nos dois). Conferido por
  `tests/layout/translation-invariance.test.js`.

### Decisões do autor em 2026-12-12

1. **Sem posição absoluta (P7).** Região sem âncora avisa e flutua com os
   membros. Corte seco: `x`/`y` de região passam a ser deslocamentos.
2. **Sem pixels (P8).** `1` = espessura da borda mais fina; `line` = altura
   de uma linha de texto, referência pronta. Referências entre elementos e
   variáveis entram desde já. Revista em 2026-12-13 (autor): número solto
   num comprimento é pixel disfarçado; o número só entra como coeficiente de
   uma referência, na descrição e na config. O tamanho de um nó não pode referenciar o
   tamanho do próprio container (ciclo).
3. **Zoom (P9, P11).** O zoom não muda o layout; sem porcentagem; um nó pode
   ter conteúdo extra que só aparece de perto.
4. **Escala aninhada (P10)** agora, em corte seco.
5. Critério para o que é configuração: o que muda o significado da descrição
   é fixo; o que muda só a forma de ver é configuração.
