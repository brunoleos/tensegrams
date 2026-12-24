# Candidatos da coleção de prova

Reunidos em 2026-12-24, antes de qualquer tentativa de desenho no Tensegrams. O autor escolhe quatro por família. Nós e
ligações contados na fonte: nos textos em Mermaid, DSL ou Python, por script; nos RFCs e nas figuras, à mão.

Critérios: público, com link e licença; de 8 a 30 nós; feito por outra pessoa para uso real, sem pensar no Tensegrams;
origens e dificuldades variadas.

## Fluxogramas

| Id | Diagrama | Nós | Ligações | O que ele testa | Licença |
| :--- | :--- | ---: | ---: | :--- | :--- |
| F1 | [Que token usar para acessar a API](https://docs.gitlab.com/development/access_tokens_for_gitlab_project/) (GitLab) | 20 | 19 | árvore larga com nove decisões e textos longos | CC BY-SA 4.0 |
| F2 | [Perguntas sobre tabagismo numa avaliação de risco de pulmão](https://github.com/NHSDigital/prototype-lung-health-check/blob/main/app/views/risk-assessment/v4_2/docs/question-flow.md) (NHS, saúde pública britânica) | 13 | 18 | volta ao início, junções e saídas com texto | MIT |
| F3 | [Revisão de uma API nova](https://github.com/dotnet/aspnetcore/blob/main/docs/APIReviewProcess.md) (.NET) | 12 | 16 | três voltas para o mesmo passo | MIT |
| F4 | [Recuperação de identificador do cliente](https://github.com/mozilla/glean/blob/main/docs/dev/core/internal/client_id_recovery.md) (Mozilla Glean) | 20 | 26 | denso: sete decisões e muitas junções | MPL-2.0 |
| F5 | [Execução semanal que atualiza princípios](https://docs.gitlab.com/development/agent_principles/distillation_flow/) (GitLab) | 18 | 20 | um trecho dentro de um container, com entradas e saídas | CC BY-SA 4.0 |
| F6 | [A quem atribuir uma contribuição importada](https://docs.gitlab.com/development/user_contribution_mapping/) (GitLab) | 12 | 13 | três caminhos que se juntam; o mais simples | CC BY-SA 4.0 |

## Arquiteturas

| Id | Diagrama | Nós | Ligações | O que ele testa | Licença |
| :--- | :--- | ---: | ---: | :--- | :--- |
| A1 | [Componentes de um cluster](https://kubernetes.io/docs/concepts/architecture/) (Kubernetes) | 14 | 13 | containers em três níveis, ligações entre níveis | CC BY 4.0 |
| A2 | [Componentes da API de um banco](https://github.com/structurizr/structurizr/blob/main/structurizr-dsl/src/test/resources/dsl/big-bank-plc.dsl) (exemplo canônico do modelo C4) | 11 | 13 | texto em toda ligação, dois containers aninhados | Apache-2.0 |
| A3 | [Airflow distribuído](https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/overview.html) | 11 | 16 | um nó ligado a cinco, dois containers, duas cores de papel | Apache-2.0 |
| A4 | [Loja de demonstração do OpenTelemetry](https://opentelemetry.io/docs/demo/architecture/) | 26 | 44 | o mais denso: um nó recebe doze ligações | CC BY 4.0 |
| A5 | [GitLab simplificado](https://docs.gitlab.com/development/architecture/#simplified-component-overview) | 11 | 15 | sem containers, com ida e volta entre dois nós | CC BY-SA 4.0 |
| A6 | [Airflow com várias equipes](https://github.com/apache/airflow/blob/main/airflow-core/docs/img/diagram_multi_team_airflow_architecture.png) | 27 | 28 | duas metades iguais, muitos containers aninhados | Apache-2.0 |

## Máquinas de estados

| Id | Diagrama | Nós | Ligações | O que ele testa | Licença |
| :--- | :--- | ---: | ---: | :--- | :--- |
| E1 | [Conexão TCP](https://www.rfc-editor.org/rfc/rfc9293.html#figure-5) (RFC 9293) | 11 | 20 | o clássico: idas e voltas, textos com evento e ação | IETF Trust |
| E2 | [Cliente DHCP](https://www.rfc-editor.org/rfc/rfc2131.html#page-35) (RFC 2131) | 8 | 17 | três laços e duas ligações paralelas | IETF Trust |
| E3 | [Vida de uma PEP](https://peps.python.org/pep-0001/#pep-review-resolution) (Python) | 9 | 11 | sem texto nas ligações, ida e volta, um nó solto | domínio público |
| E4 | [Vida de um pull request](https://github.com/python/bedevere/blob/main/README.md) (Python) | 8 | 12 | um laço, textos repetidos em ligações diferentes, uma nota solta | Apache-2.0 |
| E5 | [Servidor TLS 1.3](https://www.rfc-editor.org/rfc/rfc8446.html#appendix-A.2) (RFC 8446) | 9 | 13 | caminhos que se abrem e se juntam, textos longos | IETF Trust |
| E6 | [Transferência de contribuições](https://docs.gitlab.com/development/user_contribution_mapping/) (GitLab) | 8 | 11 | textos longos em quase toda ligação | CC BY-SA 4.0 |
| E7 | [Vizinho OSPF](https://www.rfc-editor.org/rfc/rfc2328.html#page-84) (RFC 2328) | 8 | 10 | duas figuras que formam uma só | IETF Trust |

## Escolha

Autor, 2026-12-24: «Os doze recomendados». F1, F2, F3 e F5; A1, A2, A3 e A4; E1, E2, E3 e E4. São nove origens, com um
caso difícil de propósito em cada família (F1, A4 e E2). Nenhum sai daqui em diante, dê bom ou ruim. Os originais estão
em `originais/`, gravados antes de existir qualquer descrição em DSL.

## Ficaram de fora

- **[Manejo clínico da dengue](https://www.gov.br/saude/pt-br/composicao/svsa/resposta-a-emergencias/coes/arboviroses/publicacoes/fluxograma-do-manejo-clinico-da-dengue.pdf/@@download/file)** (Ministério da Saúde): passa de 30 nós e tem parágrafos dentro das caixas. Um bom desafio para depois.
- **Proposta de funcionalidade do Django** e **cadastro na Mozilla:** os repositórios não declaram licença.
