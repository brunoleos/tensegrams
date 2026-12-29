# Proposal: a aresta é um cabo

## Why

O autor viu `bcdfcbe` em 2026-12-29: «ainda temos um caminho a respeito da legibilidade, roteamento de arestas e posicionamento dos nós». No mesmo dia, pediu que a solução fosse «a mais genérica, simples e elegante possível», no lugar das cinco regras provisórias de `pontas-legiveis`.

Há duas causas. Depois da posição de partida, o motor não olha as arestas ao mover os nós. E a linha é obrigada a passar pelo lugar em que o texto parou.

## What Changes

Um princípio: **a aresta é um cabo esticado**. O custo dela é o comprimento mais uma linha de texto por dobra. Tudo cede para baixar esse custo, e nada ocupa o lugar de outro.

- **BREAKING**: a aresta puxa os dois nós que liga, na horizontal e na vertical, com a mesma força a qualquer distância. É isso que os alinha.
- **BREAKING**: o texto desliza pela própria linha até um lugar livre. Se nenhum serve, a linha vai até o lugar que o motor reservou para ele, como hoje.
- **BREAKING**: arestas que dividem um corredor ficam lado a lado, com o mesmo `spacing` das pontas.
- A ponta desliza pelo lado do nó quando isso custa menos que a dobra que evita.
- A linha não volta sobre si mesma.
- A prova passa a medir a legibilidade em dois grupos: o que o cabo otimiza e o que só o leitor sente.

O que acontece com as cinco regras provisórias:

| Regra | Destino |
| :--- | :--- |
| Uma dobra vale uma linha de texto | vira a definição do custo do cabo |
| O contato se mede pela rota `manhattan` | vira a definição do custo do cabo |
| Quase alinhados ficam alinhados | sai como regra; é consequência do custo |
| O texto pende para o destino | sai |
| Sair de costas custa mais | sai |

## O que quebra

- **Decisões anteriores do autor:**
  - «Por padrão, as arestas são passivas» (2026-12-05 e 07). Passam a puxar os nós.
  - Em 2026-12-24, «deslizar sobre a rota» foi uma alternativa rejeitada para o texto. Passa a valer. Ele continua sem cobrir nem ser coberto.
- **DSL:** nada muda.
- **Configuração:** entra `live.tension`, a força do cabo; `0` devolve a aresta passiva. O padrão de `live.center` cai de 0,012 para 0,004. `endpoints.spacing` passa a valer também entre linhas no mesmo corredor; `0` deixa que se sobreponham. Uma config já salva guarda o seu `live.center` antigo até alguém mudá-lo.
- **Exemplos:** todos mudam de desenho.
- **Bancada:** saem a mola de conectividade e a variante `live+spring`; os números de cruzamento e estabilidade mudam. Mede-se antes e depois.
- **Testes:** reescritos `tests/layout/spec-rules.test.js` (aresta passiva), `tests/layout/compile-world.test.js` (mola), `tests/layout/edge-texts.test.js` e `tests/routing/endpoints.test.js`. Os que fixam posições exatas são ajustados.
- **Comportamento visível:** quase todo nó e quase toda aresta mudam de lugar.

## Medidas

Na versão implementada, sem navegador, em `manhattan`. Primeiro desenho; antes → depois. O protótipo que o autor aprovou tinha os cruzamentos contados a menos, por um erro da medição, corrigido aqui.

| | Doze cenas da prova | 24 diagramas gerados, nunca usados no ajuste |
| :--- | ---: | ---: |
| Dobras | 671 → 476 | 889 → 549 |
| Comprimento, em linhas de texto | 3.821 → 3.417 | 4.480 → 3.888 |
| Linha sobre linha, em linhas de texto | 501 → 190 | 260 → 27 |
| Nós em grade | 34% → 55% | 20% → 58% |
| Cruzamentos à vista | 112 → 124 | 97 → 67 |
| Cruzamentos, com os escondidos sob outra linha | 137 → 124 | – |
| Textos ruins | 3 → 1 | 0 → 0 |

Em `straight` e `curved`, que também mudam porque os nós mudam, a nota sobe nos dois grupos. O protótipo está nos [fluxogramas](esbocos/fluxogramas.png), [arquiteturas](esbocos/arquiteturas.png) e [estados](esbocos/estados.png); a versão implementada, no [placar](../../../../bench/prova/placar.md).

**O que piora ou não melhora:**
- **A4**, a cena mais densa: cruzamentos de 43 para 80, ou de 59 para 80 contando os escondidos. Vêm do lugar dos nós; a separação das linhas não os cria. Ao lado de `flagd`, oito linhas dividem um corredor em que não cabem.
- Os trechos ficam menos uniformes, e a área do desenho quase não muda.
- **Título de container** riscado por uma linha: 3 → 6. Já acontecia e não é resolvido aqui.
- Em A1, os `pod`, sem ligação entre si, ficam desalinhados.

## Origem

| Item | Origem |
| :--- | :--- |
| Trocar as regras provisórias por um princípio geral, simples e elegante | autor, 2026-12-29 |
| Escrever este change | autor, 2026-12-29: «sim, pode escrever o change aresta-e-um-cabo» |
| Mais métricas, e otimizar por elas | autor, 2026-12-29 |
| Pesquisar se a linha é passiva ou empurra os nós | autor, dezembro de 2026 |
| O usuário escolhe se as arestas podem se sobrepor | autor, 2026-12-26 |
| O cabo, o texto que desliza, a separação das linhas, os dois grupos de medidas | proposta do agente, a confirmar |
| O nome `live.tension` e os valores padrão | proposta do agente, a confirmar |

## Capabilities

### New Capabilities

### Modified Capabilities
- `posicionamento`: a aresta puxa os nós; legibilidade medida na prova.
- `arestas`: o texto desliza na linha; linhas no mesmo corredor se separam.
- `pontas-de-aresta`: a ponta desliza conforme o custo do cabo.
- `desvio-de-nos`: o custo da rota deixa de ser provisório; a linha não volta sobre si.
- `configuracao`: `live.tension`.

## Impact

`src/layout/compile-world.js`, `src/layout/edge-texts.js`, `src/routing/` (rota, pontas, busca e um passo novo de separação), `src/dsl/config-default.js`, `bench/`, README e os testes citados. Sai `src/physics/contributors/connectivity-spring.js`.

Depende de `legivel-primeiro` e `pontas-legiveis`, que são arquivados antes. Do `concurso-de-roteamento`, resolve as pistas do Manhattan, a linha passiva ou ativa e a sobreposição. Ficam lá o ângulo de cruzamento do reto, a curva com pistas e a porta do container.

## Aprovação

- 2026-12-29, autor: «sim, pode implementar o aresta-e-um-cabo. não se preocupe com o que quebra: estou em prova de conceito». Com isso, os itens «a confirmar» deste change ficam aceitos.
- 2026-12-29, autor, sobre a versão implementada: «Concordo voce sobre o que não ficou bom, mas em geral está melhorando. pode fazer commit e push».
