# sobreposicao Specification

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: O texto não tem camada
O texto de uma aresta MUST NOT ficar sobre um nó, um título ou outro texto, seja qual for a camada de sobreposição deles ou da aresta. A camada libera nó sobre nó e linha sobre nó, nunca o texto.

Fonte: autor, 2027-01-01 («nunca pode se sobrepor a nós, de qualquer camada»).

#### Scenario: Aresta que passa sobre um nó
- **WHEN** uma aresta com texto tem uma camada de sobreposição em comum com um nó no caminho dela
- **THEN** a linha pode passar sobre o nó, e o texto fica fora dele
- Teste: `tests/routing/texts.test.js`

#### Scenario: Dois nós da mesma camada, ligados
- **WHEN** dois nós com uma camada de sobreposição em comum são ligados por uma aresta com texto
- **THEN** o texto fica à vista inteiro, e uma região rígida que os poria um sobre o outro deixa de valer, com aviso
- Teste: `tests/layout/edge-texts.test.js`

### Requirement: O texto fica no container da sua aresta
O texto SHALL ficar dentro do menor container que contém as duas pontas da aresta. Nos outros, só MAY ficar naqueles em que a aresta entra, e só com `text.enter: true`, o padrão. MUST NOT ficar sobre a parede de nenhum container.

Fonte: autor, 2027-01-01 («o texto pode penetrar container, sem problemas, mas é bom tornar isso uma configuração»); só onde a aresta entra, e nunca na parede, proposta do agente, a confirmar.

#### Scenario: Aresta que entra num container
- **WHEN** uma aresta com texto liga um nó de fora a um nó de dentro de um container
- **THEN** o texto pode ficar dentro dele, sem tocar a parede
- Teste: `tests/routing/texts.test.js`

#### Scenario: Entrada desligada
- **WHEN** a configuração usa `text.enter: false`
- **THEN** o texto fica do lado de fora
- Teste: `tests/routing/texts.test.js`

#### Scenario: Aresta dentro de um container
- **WHEN** as duas pontas de uma aresta com texto estão no mesmo container
- **THEN** o texto fica inteiro dentro dele, também quando a linha sai para contornar alguém
- Teste: `tests/routing/texts.test.js`
