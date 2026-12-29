# Proposal: pontas legíveis

## Why

O autor reprovou F5 em 2026-12-24 por setas «a pontos estranhos na forma e com inclinação estranha», sem espaço para «a seta e uma pequena aresta», e porque «arestas da decisão deveriam sair uma de cada lado». A causa é a mesma nos três casos: a rota é desenhada primeiro, e a ponta é corrigida depois.

Ao explorar o conserto, em 2026-12-26 e 27, o autor separou duas coisas que hoje se misturam: a **ponta**, que é a interação entre a aresta e o nó, e o **modo de roteamento**, que só diz como a aresta dobra. Pediu também que todo padrão fique explícito na config, com a exceção escrita na DSL.

## What Changes

**Ponta**
- **BREAKING**: a ponta toca o nó num ponto de contato da forma (`snap`), e não onde a linha cruza o contorno. Cada forma tem os seus pontos e o seu padrão.
- As saídas de um losango vão cada uma para um vértice. É consequência de `snap`, sem regra própria para a decisão.
- **BREAKING**: as pontas ganham um bloco próprio, `endpoints`, com `snap`, `angle`, `stub`, `spacing` e `style`, igual na config e no nó. Não depende do modo de roteamento.
- Toda aresta termina num trecho reto (`stub`) em que cabem a seta e um pouco de linha.

**Rota**
- **BREAKING**: os modos são `straight`, `manhattan` e `curved`. A rota só liga o fim de um toco ao fim do outro.
- **BREAKING**: `straight` passa a ir em qualquer ângulo, também quando desvia de um nó. Hoje o desvio dele é horizontal e vertical.
- `radius` arredonda os vértices em `straight` e `manhattan`. O traçado que mistura retas e curvas é o `straight` com raio, e não um quarto modo.
- O modo e o raio podem ser trocados numa aresta, na DSL.

**Config**
- **BREAKING**: a config está sempre completa. Nasce com todas as chaves e seus valores, e a chave apagada volta com o padrão.
- O seletor de estilo da tela passa a escrever em `router.mode`.

## O que quebra

- **DSL:** em `start:` e `end:`, saem `collide`, `size` e `mode`; entram `snap`, `stub` e `spacing`. Entram `endpoints:` no nó e `mode:` e `radius:` na aresta. As chaves que saem passam a dar aviso e são ignoradas.
- **Configuração:**

  | Sai | Entra |
  | :--- | :--- |
  | `router.endpoints` e `router.<estilo>.endpoints` | `endpoints` |
  | `collide`, `size` | `spacing` |
  | `mode: stub` ou `rigid` | nada: `angle` resolve |
  | `router.cornerRadius` | `router.radius` |
  | estilo `orthogonal`, guardado fora da config | `router.mode: manhattan` |

  Numa configuração já salva, as chaves antigas avisam e são ignoradas, e as que faltam são completadas.
- **Exemplos:** todos mudam de desenho. O que usa `end: { angle: 30 }` continua válido.
- **Bancada:** ela mede as arestas em `straight`, então os números de cruzamento e de aresta sobre nó mudam. Mede-se antes e depois.
- **Testes:** são reescritos `tests/routing/endpoints.test.js`, `tests/routing/routers/`, `tests/routing/obstacle-route.test.js`, `tests/routing/loops.test.js`, `tests/dsl/config.test.js`, `tests/dsl/config-schema.test.js`, `tests/store.test.js`, `e2e/10-structured-config.spec.js` e `e2e/30-endpoints.spec.js`. Os que escolhem o estilo pelo nome `orthogonal` são ajustados.
- **Comportamento visível:** quase toda aresta muda de lugar, e os cantos passam a ser arredondados. No painel da Config, some o `+ chave`, e o × vira «voltar ao padrão».

## Origem

| Item | Origem |
| :--- | :--- |
| As saídas da decisão vão uma para cada lado; a seta precisa de espaço para ela «e uma pequena aresta» | autor, 2026-12-24 |
| A quina recebe ponta. Desfaz «não pousa em quina», de 2026-12-15 | autor, 2026-12-26 |
| Padrão explícito na config, exceção na DSL do diagrama | autor, 2026-12-26 |
| Pontos de contato por forma (`midpoint`, `outerVertex`, `innerVertex`), padrão por forma, pontos por ângulo ou igualmente espaçados, exceção por nó | autor, 2026-12-26 |
| Fila em volta do ponto quando chegam mais pontas que pontos | proposta do agente, aceita pelo autor em 2026-12-26 |
| O modo é como a aresta dobra; `straight` tem vértices em qualquer ângulo; `manhattan` é a versão dele em ângulo reto; raio configurável nos dois; `curved` é livre | autor, 2026-12-27 |
| O modo não interfere na ponta: `manhattan` pode chegar normal a uma face inclinada | autor, 2026-12-27 |
| `angle: 0` como padrão único, para todos os modos | autor, 2026-12-27 |
| O piecewise é o `straight` com raio | proposta do agente, aceita pelo autor em 2026-12-27 |
| Nomes `snap`, `stub`, `spacing`, `any`; medida `arrow`; padrões `2 * arrow` e `1.5 * arrow` | proposta do agente, a confirmar |
| Padrões de `polygon` (os dois tipos) e `circle` (quatro pontos em cruz); 0 grau no topo, em sentido horário | proposta do agente, a confirmar |
| Na quina, a perpendicular é o eixo dela | proposta do agente, a confirmar |
| O laço segue as mesmas regras de ponta | proposta do agente, a confirmar |
| Config sempre completa, com uma fonte só para os padrões | proposta do agente, a confirmar; atende ao pedido do autor de 2026-12-27 |
| Dos nove parâmetros que o motor lê sem o painel mostrar, só `textGap` entra na config (lista no design) | proposta do agente, a confirmar |

## Capabilities

### New Capabilities

### Modified Capabilities
- `pontas-de-aresta`: pontos de contato, fila, toco, espaçamento e o bloco `endpoints`.
- `arestas`: os três modos, o raio, a troca numa aresta e o laço.
- `desvio-de-nos`: o desvio segue o modo, em vez de ser sempre horizontal e vertical.
- `configuracao`: config sempre completa; padrão na config, exceção na descrição.
- `persistencia-e-arquivos`: o estilo de aresta passa a ir com a configuração.

## Impact

`src/routing/` (pontas, roteadores, desvio, laços), `src/shapes/` (pontos de contato, canto arredondado do retângulo), `src/dsl/` (config, atributos, medida `arrow`), `src/controls/` (painel), `src/store.js`, `src/renderer/edges.js`, a bancada, o README e os testes citados.

Vem depois de `legivel-primeiro`, que muda o espaço entre os nós. Tira do `concurso-de-roteamento` o reto com dobras livres; ficam lá as pistas, o ângulo de cruzamento, as portas de container e a sobreposição de arestas.

## Aprovação

- 2026-12-26, autor: «Desfaça a regra incorreta que diz **«quina não recebe ponta»**». Vale para a tarefa 1.1, feita em `e1b3523`.
- 2026-12-27, autor: «piecewise é o straight com raio, pode escrever o change».
- 2026-12-28, autor: «sim, pode implementar o pontas-legiveis com os cinco pontos». Os cinco pontos: desvio do `straight` em qualquer ângulo já neste change; laço com as mesmas regras de ponta; dos parâmetros escondidos, só `textGap` na config; padrões de polígono e círculo, com o 0 grau no topo; `stub: 2 * arrow` e `spacing: 1.5 * arrow`. Com isso, os itens «a confirmar» deste change ficam aceitos.
- 2026-12-29, autor, sobre as cinco regras que a implementação acrescentou: «Mantenha as regras como provisórias. Nao quero endurecer o framework com regras ad hoc. A solução deve ser a mais genérica, simples e elegante possível.» Sobre o push: «Pode».
