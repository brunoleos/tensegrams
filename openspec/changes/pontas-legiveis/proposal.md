# Proposal: pontas legíveis

## Why

O autor reprovou F5 em 2026-12-24 por setas «a pontos estranhos na forma e com inclinação estranha» e porque «arestas da decisão deveriam sair uma de cada lado». As duas primeiras coisas saem de regras de dezembro: a ponta não pousa em quina e chega na perpendicular do lado. No losango o lado é inclinado, e por isso a seta sai do vértice e entorta.

## What Changes

- **BREAKING**: no losango, a ponta pousa no vértice, e a aresta chega nele na horizontal ou na vertical. A quina continua proibida no retângulo.
- As saídas de um losango vão para lados diferentes: um vértice para cada uma, enquanto houver vértice livre.
- **BREAKING**: o toco da ponta passa a ter o tamanho da seta mais um trecho visível de aresta. Hoje tem só o da seta.

## O que quebra

- **DSL:** nada.
- **Configuração:** nada. `angle` continua contado a partir da perpendicular do lado; no vértice do losango, conta a partir do eixo dele.
- **Exemplos:** os que têm losango mudam de desenho.
- **Bancada:** nada; ela não mede a rota desenhada.
- **Testes:** são reescritos os de losango em `tests/routing/endpoints.test.js` e `e2e/30-endpoints.spec.js`.
- **Comportamento visível:** toda aresta que toca um losango muda de lugar.

## Origem

| Item | Origem |
| :--- | :--- |
| As saídas da decisão vão uma para cada lado | autor, 2026-12-24 |
| A seta precisa de espaço para ela «e uma pequena aresta» | autor, 2026-12-24 |
| A ponta pousa no vértice do losango. Revê «não pousa em quina», de 2026-12-15 | proposta do agente, a confirmar |
| Mais saídas que vértices: as que sobram dividem o vértice do lado do seu destino | proposta do agente, a confirmar |

## Capabilities

### New Capabilities

### Modified Capabilities
- `pontas-de-aresta`: onde a ponta pousa no losango, saídas em lados diferentes, tamanho do toco.

## Impact

`src/routing/endpoints.js`, `src/shapes/perimeter.js`, os roteadores e os testes citados. Vem depois de `legivel-primeiro`, que muda o espaço entre os nós.

## Aprovação

Pendente.
