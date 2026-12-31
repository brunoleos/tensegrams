# sobreposicao Specification

## Purpose

Separar os nós por padrão e deixar sobrepor só quem o autor do diagrama agrupou para isso.

## Requirements

### Requirement: Ninguém se sobrepõe por padrão
Nós, containers e textos de aresta MUST NOT se sobrepor, seja qual for a regra declarada. Só a camada de sobreposição e nós fixados pela pessoa liberam. `live.collision: false` desliga a regra, para experimento; `live.collisionK: 0`, também.

Fonte: autor, 2026-12-07 e 2026-12-24; `collisionK: 0`, o que o motor já fazia, registrado pelo agente em 2026-12-31.

#### Scenario: Folhas
- **WHEN** dois nós começam um sobre o outro
- **THEN** ao assentar, estão separados
- Teste: `tests/layout/adapters/live.test.js`, `tests/layout/collision.test.js`, `e2e/05-layouts-and-routers.spec.js`

#### Scenario: Folha e container alheio
- **WHEN** um nó começa sobre um container a que não pertence
- **THEN** ele é empurrado para fora
- Teste: `e2e/09-overlap-and-context.spec.js`, `tests/layout/adapters/live.test.js`

#### Scenario: Separação desligada
- **WHEN** a configuração usa `live.collision: false`
- **THEN** os nós podem ficar sobrepostos, sem aviso
- Teste: `tests/layout/adapters/live.test.js`, `tests/layout/conflicts.test.js`

#### Scenario: Nó livre e texto de aresta
- **WHEN** um nó livre começa sobre o texto de uma aresta
- **THEN** ao assentar, o texto está à vista inteiro
- Teste: `tests/layout/edge-texts.test.js`

#### Scenario: Dois textos
- **WHEN** duas arestas entre o mesmo par de nós têm texto
- **THEN** os dois textos ficam à vista, sem se tocar
- Teste: `tests/layout/edge-texts.test.js`

#### Scenario: Região rígida que não cabe
- **WHEN** uma região rígida, ou a reação dela na âncora, levaria um corpo para cima de outro ou de um texto
- **THEN** ninguém cobre ninguém, e o aviso diz que a região não vale
- Teste: `tests/layout/regions-world.test.js`

### Requirement: Membro fica sobre o próprio container
Um nó SHALL ficar sobre o seu container e os ancestrais dele, sem contar como sobreposição.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Pai e filho
- **WHEN** um nó pertence a um container
- **THEN** os dois não se empurram
- Teste: `tests/layout/spec-rules.test.js`

### Requirement: Camada de sobreposição
Nós com ao menos uma camada de `overlap` em comum SHALL poder se sobrepor entre si, e continuam separados de quem está fora da camada.

Fonte: autor, 2026-12-07.

#### Scenario: Camada em comum
- **WHEN** dois nós declaram a mesma camada em `overlap`
- **THEN** eles podem ficar sobrepostos
- Teste: `tests/layout/adapters/live.test.js`, `tests/layout/collision.test.js`

#### Scenario: Nó de fora da camada
- **WHEN** um terceiro nó não declara a camada
- **THEN** ele não se sobrepõe a nenhum dos dois
- Teste: `tests/layout/adapters/live.test.js`

### Requirement: A sobreposição se decide em cada subdiagrama
A regra SHALL valer entre os nós de um mesmo subdiagrama, e membros não herdam a camada do container. Containers que podem se sobrepor levam o conteúdo junto.

Fonte: autor, 2026-12-12.

#### Scenario: Irmãos em qualquer nível
- **WHEN** há containers dentro de containers
- **THEN** irmãos não se sobrepõem em nenhum nível
- Teste: `tests/layout/nested.test.js`

#### Scenario: Containers na mesma camada
- **WHEN** dois containers têm uma camada em comum
- **THEN** os membros de um podem ficar sobre os do outro
- Teste: `tests/layout/spec-rules.test.js`

### Requirement: O peso divide a separação
Na separação de um par, cada nó SHALL ceder a fração `0,5 − (seu peso − peso do outro)/2`. O peso vem de `weight` ou de `collision.weight` (0,5). Ele não é massa: MUST NOT mudar a resposta do nó a outras forças.

Fonte: ADR-0021; autor, 2026-12-07.

#### Scenario: Pesos iguais
- **WHEN** os dois nós têm o mesmo peso
- **THEN** cada um cede metade
- Teste: `tests/layout/collision.test.js`, `tests/layout/weights-parity.test.js`

#### Scenario: Peso 1 contra 0
- **WHEN** um nó tem peso 1 e o outro 0
- **THEN** só o de peso 0 se move
- Teste: `tests/layout/collision.test.js`, `tests/layout/weights-parity.test.js`

#### Scenario: Peso 1 contra o padrão
- **WHEN** um nó tem peso 1 e o outro não declara peso
- **THEN** o de peso 1 cede um quarto da separação
- Teste: `tests/layout/weights-parity.test.js`

#### Scenario: Ligados, um que não cede e um que cede tudo
- **WHEN** dois nós ligados por uma aresta têm pesos 1 e 0
- **THEN** eles param encostados na folga, e a cena não sai andando
- Teste: `tests/layout/regions-world.test.js`

### Requirement: Peso fora da faixa
`weight` SHALL ficar entre 0 e 1.

Fonte: ADR-0021.

#### Scenario: Valor maior que 1
- **WHEN** um nó declara `weight: 2`
- **THEN** o valor é limitado a 1, com aviso
- Teste: `tests/dsl/collision-attrs.test.js`
