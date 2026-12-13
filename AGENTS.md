---
schema_version: 2
project: tensegrams
stack:
  language: javascript (ES modules vanilla, sem bundler)
  architecture: SPA DSL→diagrama; layout adapters + edge routers pluggáveis
  runtime_dep: yaml
  test: node --test (unit) + Playwright (E2E, chromium + mobile-chromium)
  deploy: GitHub Pages (build dist/ sem bundler, SHA carimbado em src/version.js)
constraints:
  - id: C1
    severity: hard
    rule: "Nunca git push sem, nesta ordem: suíte completa verde (unit + E2E nos 2 projetos) e code review do diff"
  - id: C2
    severity: hard
    rule: "Todo git push exige verificação do deploy: SHA curto do HEAD deve aparecer em src/version.js no Pages"
  - id: C3
    severity: hard
    rule: "Sempre caminhos absolutos; nunca confiar na cwd herdada entre comandos"
  - id: C4
    severity: hard
    rule: "Pipe nunca pode mascarar exit code em testes/build/lint; conferir conteúdo do output, não só o código de saída"
references:
  manifest_index: ./.agent-memory/manifest/INDEX.md
  state: ./.agent-memory/STATE.md
  decisions_index: ./.agent-memory/decisions/INDEX.md
  methodology: https://github.com/brunoleos/agent-memory/blob/v0.13.0/METHODOLOGY.md
  skills: ./skills/
budgets:
  resumption_max_bytes: 12288
  state_max_bytes: 4096
  feature_file_max_bytes: 6144
---

# AGENTS.md

Arquivo canônico de instruções para agentes (Claude Code, Cursor, Aider e
outras ferramentas), seguindo a convenção `AGENTS.md`. Ferramentas que
procuram um arquivo próprio (`CLAUDE.md`, `.cursorrules`, …) devem apenas
importar/apontar para este.

**O projeto** é uma SPA standalone de DSL→diagrama (ES modules vanilla, sem
bundler; única dep de runtime é `yaml`). Visão geral de arquitetura, DSL, como
rodar e como testar em [README.md](README.md).

## Fase de POC — regras do autor (valem acima de qualquer outra)

1. **Tudo é corte seco.** Não há diagrama de usuário a manter. Nada de
   compatibilidade com o passado: sem alias, sem período de transição, sem
   aviso de migração para chave que saiu (chave desconhecida cai no aviso
   genérico de chave desconhecida).
2. **Antes de implementar qualquer alteração, dizer ao autor o que vai
   quebrar e esperar a aprovação.** A lista cobre DSL, config, exemplos,
   bancada (números de referência), testes e comportamento visível. Sem
   aprovação explícita do corte, não começar.
3. **Testes acompanham o corte.** Teste afetado é reescrito para a regra
   nova; teste de comportamento que saiu é apagado. Nunca manter teste
   velho, nem escrever teste de compatibilidade.
4. **Premissas inegociáveis da descrição** (ESPECIFICACAO P7 e P8):
   - *P7 — nenhuma posição absoluta.* Toda posição é relativa a OUTRO
     ELEMENTO (nó, container, camada, região, membros). O centro da cena,
     a origem do mundo e "a tela" não são elementos.
   - *P8 — nenhuma dimensão em pixels, nem disfarçada.* Um número solto
     numa medida de comprimento é um pixel com outro nome. Comprimento se
     escreve citando uma referência de tamanho; o número só entra como
     coeficiente dela. Vale para a descrição E para a config.
5. **Toda DSL que sai da sessão é conferida contra P7 e P8** antes de ir
   ao autor, ao README, a exemplo ou a teste — pelo checador automático
   quando houver, e lida à mão. "Não deu aviso nem conflito" não basta:
   a ferramenta só pega o que já foi programada para pegar.
6. **Decisão é do autor; proposta é minha.** Nos registros (DECISOES,
   ESPECIFICACAO, REQUISITOS), escrever como decisão só o que o autor
   decidiu; o que eu propus e ele não confirmou fica marcado como proposta.
   Ao retomar a sessão, a intenção do autor vale mais que o meu próprio
   registro: se os dois divergem, perguntar, não seguir o registro.
7. **Cumprir o requisito na substância, não na letra.** Renomear uma coisa
   proibida (px → "unidade", coordenada → "deslocamento da cena") não a
   torna permitida. Antes de marcar um requisito como **[existe]**,
   perguntar: o autor, olhando o resultado, reconheceria o requisito
   atendido?

## Gate obrigatório antes de qualquer push

**Nunca dê `git push` sem, nesta ordem:**

1. **Suíte completa verde.** Rodar unit **e** E2E — não basta o unit:
   - `node --test $(find tests -name '*.test.js')`
   - `npx playwright test` (os dois projetos: `chromium` **e**
     `mobile-chromium`).

   Conferir o conteúdo do output, não só o exit code (ver lição 3). E2E é
   sensível a timing/snapshot e roda sequencial — re-rodar specs que
   falharem isoladas antes de concluir que há regressão.
2. **Code review do diff.** Revisar tudo que entra no push, inclusive
   mudanças "triviais" (rename, doc, config) — é por elas que bug passa.
3. Só então `git push` — que ainda exige **verificar o deploy** (ver lição 5).

Pular qualquer etapa = a entrega NÃO está "pronta". Vale para todo push, sem
exceção.

## Lições operacionais — erros a nunca repetir

Registro de falhas cometidas em sessões anteriores. Ler antes de rodar
comandos de verificação ou de fechar uma tarefa.

1. **Code review e testes ANTES do push, nunca depois.** A definição de
   "pronto" inclui suíte de testes verde **mais** revisão do diff. O push
   é o último passo. Já fechei uma entrega pulando o code review e tive
   que revisar depois do push — não repetir.

2. **Sempre caminhos absolutos; nunca confiar na cwd herdada.** O
   diretório de trabalho pode resetar entre comandos. Usar
   `cd /caminho/absoluto && comando` no mesmo comando, ou caminhos
   absolutos. Já rodei uma suíte E2E inteira a partir do diretório
   errado por confiar num `cd` de um comando anterior — rodada
   desperdiçada e diagnóstico falso. Os artefatos do Playwright
   (`playwright-report/`, `test-results/`) já estão no `.gitignore`.

3. **Pipe nunca pode mascarar o exit code.** `cmd | tail` reporta o
   status do `tail`, não do `cmd`. Em testes/build/lint: rodar sem pipe,
   ou usar `${PIPESTATUS[0]}`, e sempre conferir o conteúdo do output —
   não só o código de saída.

4. **Comportamento estranho de paths → checar `pwd` primeiro.** Antes de
   culpar dependências ou ambiente (ex.: "node_modules quebrado"),
   confirmar o diretório de trabalho. Já dei diagnóstico errado e quase
   reinstalei dependências quando a causa real era só a cwd resetada.

5. **Todo `git push` exige verificação do deploy.** Push NÃO é o passo
   final — o passo final é confirmar que o deploy chegou no destino.
   Para este projeto (workflow `.github/workflows/deploy-tensegrams.yml`):

   - Push na branch `main` dispara `test` → `e2e` → `deploy` → `smoke` no
     GitHub Actions. O `smoke` espera o Pages servir o SHA do commit e roda
     `e2e-prod/` contra produção; job `smoke` verde = deploy conferido.
   - O job `deploy` carimba o SHA curto do commit em `src/version.js`
     antes de publicar.
   - Validação:
     `curl -s "https://brunoleos.github.io/tensegrams/src/version.js?cb=$(date +%s)"`
     deve devolver o SHA curto do `HEAD` empurrado. A query
     `?cb=…` é cache-buster — sem ela o CDN serve versão velha por
     ~10 min.
   - Se o ambiente não tiver token do GitHub (api.github.com fica
     rate-limited sem auth), poll a cada 30s até o SHA bater com
     `git rev-parse --short HEAD`.
   - Falha persistente do poll (>10 min sem mudança) = algum job
     quebrou. Investigar antes de fechar a tarefa.

6. **Requisito cumprido só no nome (P8, 2026-12-13).** Implementei "sem
   pixels" declarando que a unidade valia numericamente o px; nenhum
   diagrama mudou, e continuei mandando regiões com `x: -300`. O autor
   apontou. Ver a regra 7 da fase de POC.

7. **Proposta minha registrada como decisão (`anchor: scene`,
   2026-12-13).** Propus a âncora na cena, registrei e depois a tratei como
   estabelecida, contra P7. Ver a regra 6 da fase de POC.

8. **Exemplo copiado da era anterior sem conferir as premissas novas.**
   Mandei ao autor uma DSL com números da época dos px porque ela "não
   dava aviso". Ver a regra 5 da fase de POC.

## Objetivo e decisões

Objetivo do projeto, critérios do MVP, modelo de arestas, ordem de trabalho e
decisões que valem: [docs/DECISOES.md](docs/DECISOES.md). Critérios de aceite
das funcionalidades: [docs/REQUISITOS.md](docs/REQUISITOS.md). Ler antes de mudar o
motor ou a DSL; registrar ali decisão nova ou revista (curta, com o motivo).
