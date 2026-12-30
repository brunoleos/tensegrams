# Proposal: o título do container é um nó

## Why

O autor, em 2026-12-29, concordou que linhas riscando o título de um container não ficam boas. Em 2026-12-30, deu a regra: «O titulo do container deve se comportar como um nó: nenhuma aresta deve poder cruza-lo, mas pode se conectar a ele.»

## What Changes

- **BREAKING**: nenhuma aresta cruza o título de um container, nos três modos. Ela o contorna como contorna um nó alheio, com a mesma folga.
- **BREAKING**: a aresta que termina no container pode terminar no título. Por fora, na borda do container, onde o título encosta. Por dentro, na aresta entre um membro e o próprio container, no lado de dentro do título: ela não passa por cima dele para chegar à borda.
- O título é o texto escrito, e não o cabeçalho inteiro. Ao lado do texto, a linha passa pelo cabeçalho.
- O que libera uma aresta de desviar de um nó vale igual para o título: `overlap` em comum com o container, e `collision.avoidNodes: false`.
- Os nós não mudam de lugar: a regra é só da rota.

## O que quebra

- **DSL, configuração e exemplos:** nada muda na escrita.
- **Bancada:** as medidas de rota da prova e dos gerados mudam. As de posição, não.
- **Testes:** entram os da spec e a regra «ninguém cruza um título» na suíte da DSL.
- **Comportamento visível:** arestas que riscavam um título passam ao lado dele. A que liga um membro ao próprio container por cima pode parar no título, e não na borda.

## Medidas

Sem navegador, em `manhattan`, antes → depois:

| | Doze da prova | 24 gerados |
| :--- | ---: | ---: |
| Títulos riscados | 3 → 0 | 1 → 0 |
| Dobras | 477 → 480 | 549 → 559 |
| Comprimento, em linhas de texto | 3.418 → 3.438 | 3.888 → 3.895 |
| Cruzamentos | 126 → 123 | 67 → 72 |

- Na suíte da DSL, 10 das 282 cenas de uma possibilidade por vez e de pares cruzavam um título; agora, nenhuma. Nas 5.461 de container × região, nos três modos, também nenhuma.
- Com a folga de um nó, são 8 dobras a mais, em 36 cenas, que com a folga de um texto.
- O tempo da rota não muda.
- Imagens: [A3](esbocos/A3.png) e [A2](esbocos/A2.png).

## Origem

| Item | Origem |
| :--- | :--- |
| O título se comporta como um nó: ninguém o cruza, e dá para se conectar a ele | autor, 2026-12-30 |
| O título é o texto, e não o cabeçalho inteiro | proposta do agente, no texto e na imagem de A3 que o autor viu antes de aprovar |
| Onde a aresta pousa no título, por dentro e por fora | proposta do agente, a confirmar |

## Capabilities

### New Capabilities

### Modified Capabilities
- `desvio-de-nos`: a aresta contorna o título de container.
- `pontas-de-aresta`: a ponta pode pousar no título.

## Impact

`src/routing/route-all.js`, `src/routing/ends.js`; `bench/dsl/regras.mjs`; README; prova.

## Aprovação

- 2026-12-30, autor: «sim, faça commit e push dos consertos e implemente o título. O titulo do container deve se comportar como um nó: nenhuma aresta deve poder cruza-lo, mas pode se conectar a ele.»
- 2026-12-30, autor, sobre a versão implementada e às perguntas «o título é só o texto?» (recomendação: sim), «posso publicar e arquivar?»: «Aprovo suas recomendações. Continue.» Com isso, os itens «a confirmar» ficam aceitos.
- O custo de cruzar, que fazia parte da primeira versão deste change, não foi aprovado e saiu daqui. As medidas estão no [design](design.md).
