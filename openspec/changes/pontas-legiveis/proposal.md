# Proposal: pontas legíveis

## Why

O autor reprovou F5 em 2026-12-24 por setas «a pontos estranhos na forma e com inclinação estranha» e porque «arestas da decisão deveriam sair uma de cada lado». As duas primeiras coisas saem de regras de dezembro: a ponta não pousa em quina e chega na perpendicular do lado. No losango o lado é inclinado, e por isso a seta sai do vértice e entorta.

## What Changes

- **BREAKING**: a ponta pode pousar numa quina, em qualquer forma. No losango, a aresta chega reta ao vértice, na horizontal ou na vertical.
- As saídas de um losango vão para lados diferentes: um vértice para cada uma, enquanto houver vértice livre.
- **BREAKING**: o toco da ponta passa a ter o tamanho da seta mais um trecho visível de aresta. Hoje tem só o da seta.

## O que quebra

- **DSL:** nada.
- **Configuração:** nada. `angle` continua contado a partir da perpendicular do lado; numa quina, conta a partir do eixo dela.
- **Exemplos:** os que têm losango mudam de desenho.
- **Bancada:** nada; ela não mede a rota desenhada.
- **Testes:** são reescritos os de losango em `tests/routing/endpoints.test.js` e `e2e/30-endpoints.spec.js`.
- **Comportamento visível:** toda aresta que toca um losango muda de lugar.

## Origem

| Item | Origem |
| :--- | :--- |
| As saídas da decisão vão uma para cada lado | autor, 2026-12-24 |
| A seta precisa de espaço para ela «e uma pequena aresta» | autor, 2026-12-24 |
| A quina recebe ponta. Desfaz «não pousa em quina», de 2026-12-15 | autor, 2026-12-26 |
| Na quina, a perpendicular é o eixo dela; a menos de meia seta do vértice, a ponta pousa nele | proposta do agente, a confirmar |
| Mais saídas que vértices: as que sobram dividem o vértice do lado do seu destino | proposta do agente, a confirmar |

## Capabilities

### New Capabilities

### Modified Capabilities
- `pontas-de-aresta`: onde a ponta pousa no losango, saídas em lados diferentes, tamanho do toco.

## Impact

`src/routing/endpoints.js`, `src/shapes/perimeter.js`, os roteadores e os testes citados. Vem depois de `legivel-primeiro`, que muda o espaço entre os nós.

## Aprovação

Em parte. 2026-12-26, autor: «Desfaça a regra incorreta que diz **«quina não recebe ponta»**». Vale para a quina (tarefa 1.1).

Pendente: saídas em lados diferentes e tamanho do toco (tarefas 1.2 e 1.3).
