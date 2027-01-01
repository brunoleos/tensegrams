# Proposal: números na config

## Why

O autor, em 2026-12-31: «Não quero números mágicos, quero regras simples e claras sem exceções e ramificações e casos especiais» e «Nao deve haver nenhum numero magico fixo no codigo. Transporte tudo para a config, antes de tudo.» E, sobre a depuração: «Nos proximos diagramas que você mostrar, quero ver o debug visual. Garanta que existe debug para cada elemento de espaçamento».

A config tinha 24 chaves. O motor, a rota e o desenho usavam mais de cem números escritos no código, que ninguém via nem podia mudar.

## What Changes

- Todo número que decide o desenho vira chave da config, com o padrão e um comentário: 140 chaves em 17 blocos. Os 13 blocos novos são `cost`, `lanes`, `curve`, `loop`, `edge`, `node`, `container`, `text`, `region`, `rules`, `seed`, `view` e `debug`; `router`, `collision` e `live` ganham chaves.
- Números que diziam a mesma coisa em lugares diferentes viram um só. Alguns casos especiais somem.
- Um teste lê o código e recusa número novo fora da config. O que sobra (tolerância de arredondamento, conta de geometria, medidas da fonte, moldura do app) está numa lista, cada um com o motivo.
- A depuração ganha a camada «Espaços», com cotas em linhas de texto, e toda chave de espaçamento da config tem uma marca. Outro teste confere.
- O painel recolhe e abre cada bloco, e edita listas de números.

## O que quebra

- **DSL:** nada.
- **Configuração:** nenhuma chave some nem muda de nome. A config salva ou aberta de um arquivo se completa sozinha.
- **Desenho:** os mesmos, salvo dois consertos. O canto de uma linha apertada perto de um nó fica com o maior raio que cabe, como a spec já dizia; antes encolhia de 25% em 25%. E a caixa automática de um `polygon` perde 2 unidades (1/8 de linha) em alguns textos: era erro de arredondamento.
- **Texto:** uma linha de base só para nó, título e aresta. O rótulo do nó sobe 0,3 unidade, e o título do container desce 1, para o meio do cabeçalho.
- **Edição:** o nó novo procura lugar em voltas que crescem por igual, até achar. Antes, a quarta volta pulava uma, e a quinta o punha ali mesmo ocupado.
- **Cena com mais de 400 nós:** a partida faz as mesmas 60 iterações das outras, e demora mais.
- **Aresta grossa:** a seta deixa de sair cortada nas bordas do recorte da linha. É defeito que volta à spec.
- **Exemplos:** nada muda.
- **Bancada:** a suíte da DSL ganha uma cena para o menor e outra para o maior valor de cada chave nova. Os números de referência são os mesmos.
- **Testes:** os que chamavam funções do motor passam a dar a config a elas.

## Origem

| Item | Origem |
| :--- | :--- |
| Nenhum número mágico no código; tudo na config; antes da regra do toco | autor, 2026-12-31 |
| Uma marca na depuração para cada elemento de espaçamento | autor, 2026-12-31 |
| Nomes, blocos, comentários e limites das chaves | proposta do agente, a confirmar |
| O que fica fora da config, e a lista com os motivos | proposta do agente, a confirmar |
| Números repetidos viram um só; os dois consertos do desenho | proposta do agente, a confirmar |
| Blocos que se recolhem no painel | proposta do agente, a confirmar |

## Capabilities

### New Capabilities

### Modified Capabilities
- `configuracao`: nenhum número fora dela; o painel com blocos.
- `depuracao`: a camada «Espaços», e todo espaçamento à vista.

## Impact

`src/dsl/` (config, medidas de texto, leitura da descrição), `src/layout/`, `src/physics/`, `src/routing/`, `src/shapes/`, `src/renderer/`, `src/app/`, `src/controls/config-editor.js`, `style.css`, `bench/`, testes, README.

## Aprovação

- 2026-12-31, autor: «Nao deve haver nenhum numero magico fixo no codigo. Transporte tudo para a config, antes de tudo.» e «Garanta que existe debug para cada elemento de espaçamento».
- 2027-01-01, autor: «sim, publique os números na config», depois do resumo do que entrou, do que ficou no código e do que muda no desenho.
- Os itens «a confirmar» são detalhes do agente e esperam o autor ver a versão publicada.
