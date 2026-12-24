# AGENTS.md

Instruções canônicas para agentes (Claude Code, Cursor, Aider e outros).
Ferramentas que procuram um arquivo próprio (`CLAUDE.md`, `.cursorrules`, …)
devem apenas apontar para este.

**O projeto** é pesquisa: dá para descrever diagramas reais só com relações
entre elementos, sem coordenada nem pixel, e um motor físico achar um bom
arranjo? O app é uma SPA de DSL→diagrama (ES modules vanilla, sem bundler; a
única dependência de runtime é `yaml`).

| O que | Onde |
|---|---|
| Meta, prova e a regra das regras | [openspec/config.yaml](openspec/config.yaml) |
| O que vale hoje | `openspec/specs/` |
| O que vem a seguir, perguntas ao autor e defeitos | [openspec/PENDENCIAS.md](openspec/PENDENCIAS.md) |
| O que se propõe | `openspec/changes/` |
| Motivos e medidas de decisões passadas | `openspec/changes/archive/` |
| Sintaxe da DSL, arquitetura, como rodar e testar | [README.md](README.md) |

## Seis regras

1. **O autor decide.** Mudança de regra, linguagem, configuração ou
   comportamento visível vira change com a seção «O que quebra» e espera o sim
   dele, que fica escrito em «## Aprovação». O resto (defeito que volta à spec,
   refactor, teste, texto) é só fazer.
2. **Só é decisão o que o autor disse.** O que o agente propôs fica marcado
   como proposta. Se a intenção do autor e um registro divergem, perguntar.
3. **Corte seco.** Sem alias, sem transição, sem aviso de migração. O teste
   afetado é reescrito; o de comportamento que saiu é apagado. Regra sem teste
   ganha teste quando se mexe nela.
4. **P7 e P8 valem em toda DSL e configuração escrita aqui.** P7: nenhuma
   posição absoluta; o centro da cena, a origem e a tela não são elementos.
   P8: nenhuma dimensão em pixels, nem disfarçada; número solto num
   comprimento é pixel. `tests/docs/p8-guard.test.js` confere, e não dispensa
   ler.
5. **Na substância, não na letra.** Renomear uma coisa proibida não a torna
   permitida. Antes de dar uma regra por cumprida, perguntar: o autor, olhando
   o desenho, concordaria?
6. **Push direto na `main`**, com a suíte unit verde e o diff revisado. O CI
   roda o E2E e só publica se passar. Se falhar, consertar vem antes de
   qualquer outra coisa.

## Ao rodar comandos

- Caminho absoluto, ou `cd` no mesmo comando: a pasta atual pode ser resetada.
- Pipe esconde o código de saída (`cmd | tail` devolve o do `tail`): conferir
  a saída, não só o código.
- `node scripts/mutate.mjs` mostra se um teste falharia com a regra quebrada.
  É ferramenta para a dúvida, não etapa obrigatória.
