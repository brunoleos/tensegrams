# Proposal: legível primeiro

## Why

O autor reprovou os três primeiros desenhos da prova, em 2026-12-24, e fixou a regra que decide os conflitos: a sua mão, legível, fiel à descrição, compacto, estável, nesta ordem. Hoje o app faz diferente: uma região rígida pode pôr um nó sobre outro, o texto da aresta some sob os nós, e o conteúdo de um container encolhe.

## What Changes

- **BREAKING**: ninguém cobre ninguém. Não sobrepor, entre nós, containers e textos, passa a vencer ordem e região rígida. Só a mão da pessoa e a camada de sobreposição liberam.
- O texto da aresta vira um corpo, fica entre os dois nós que ela liga, e a aresta passa por ele. Substitui a mudança 3, em que o texto deslizava sobre a aresta.
- **BREAKING**: o container automático tem o tamanho que o conteúdo pede, em escala natural. Só `size` declarado encolhe o conteúdo.
- **BREAKING**: recolhido, o container vira um nó de tamanho comum, e os vizinhos ocupam o espaço.
- A folga padrão entre nós passa de 0,75 para 1,5 linha.

## O que quebra

- **DSL:** nenhuma chave entra ou sai. `k: rigid` e `order` deixam de ser sempre cumpridos: cedem quando cobririam alguém, com aviso. Citar de fora o tamanho de um container automático passa a avisar.
- **Configuração:** o padrão de `collision.nodePad` muda.
- **Exemplos:** os quatro mudam de desenho. Nenhum muda de texto.
- **Bancada:** todos os números de referência mudam, e os antigos deixam de servir de comparação. Mede-se antes e depois na mesma versão da métrica.
- **Testes:** são reescritos os de escala e tamanho automático (`tests/layout/nested.test.js`, `tests/dsl/measures.test.js`, `e2e/25-nested-scale.spec.js`), os de precedência (`tests/layout/conflicts.test.js`, `tests/layout/regions-world.test.js`, `e2e/28-rule-conflicts.spec.js`), os de recolher (`e2e/12-container-collapse.spec.js`) e os de posição do texto (`tests/renderer/edges.test.js`). Testes com distâncias da folga antiga são ajustados.
- **Comportamento visível:** diagramas mais espaçados e containers maiores; editar dentro de um container pode mover o que está fora; recolher também.

## Origem

| Item | Origem |
| :--- | :--- |
| Ordem das prioridades; ninguém cobre ninguém, nem com região rígida; a mão vence | autor, 2026-12-24 |
| O texto «deve se comportar como um nó, e impedir sobreposição por qualquer nó»; fica entre os dois nós | autor, 2026-12-24. Revê a fala «ele não é um obstáculo», de dezembro |
| O container cresce; recolhido, vira um nó | autor, 2026-12-24. Revê «o que acontece dentro não move fora», de 2026-12-12 |
| Folga de 1,5 linha | proposta do agente, aceita pelo autor em 2026-12-24 |
| Texto do laço também é corpo; tamanho de container automático não pode ser citado de fora | proposta do agente, aceita pelo autor em 2026-12-24 |

## Capabilities

### New Capabilities

### Modified Capabilities
- `precedencia`: não sobreposição sobe acima de ordem e região rígida.
- `sobreposicao`: a regra passa a incluir os textos.
- `arestas`: o texto vira corpo, com lugar entre os dois nós.
- `containers`: tamanho natural, recolher para um nó, e o que move o que está fora.
- `nos`: folga padrão.
- `medidas`: o tamanho do container automático depende do conteúdo.

## Impact

`src/layout/` (motor, escala aninhada, conflitos, recolher), `src/dsl/` (medidas, tamanho automático), `src/routing/` e `src/renderer/` (texto da aresta), a configuração padrão, a bancada e os testes citados. Depende de `adota-openspec` arquivado e da linha de base de `colecao-de-prova`.

## Aprovação

2026-12-24, autor: «avalie minhas respostas, e depois comece», em resposta a «Posso começar o `legivel-primeiro`, com as três propostas?» (folga de 1,5 linha; texto do laço como corpo; tamanho de container automático não se cita de fora).
