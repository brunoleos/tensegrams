# pontas-de-aresta Specification

## Purpose

Fazer cada ponta de aresta tocar o contorno do nó num ângulo legível e sem cobrir outras pontas.

## Requirements

### Requirement: A ponta toca o contorno da forma
Cada ponta SHALL tocar o contorno da forma do nó, não a caixa, e MUST NOT pousar numa quina.

Fonte: autor, 2026-12-15.

#### Scenario: Nó com forma
- **WHEN** a aresta chega a um círculo, losango, polígono ou estrela
- **THEN** a ponta toca o contorno desenhado, nos três estilos
- Teste: `e2e/29-node-shapes.spec.js`, `tests/routing/endpoints.test.js`

### Requirement: Ângulo de chegada
A ponta SHALL chegar a no máximo `angle` graus da normal do contorno: `0`, o padrão, é a própria normal, e `90` aceita qualquer chegada. Quando a perna não cabe, SHALL ganhar um toco na direção permitida, do diâmetro do colisor. No ortogonal com `mode: rigid`, o ângulo não se aplica.

Fonte: autor, 2026-12-15; toco do diâmetro do colisor, proposta do agente aceita.

#### Scenario: Perna fora do ângulo
- **WHEN** com `angle: 0`, a reta entre os nós não cabe na normal
- **THEN** a ponta ganha um toco perpendicular
- Teste: `tests/routing/endpoints.test.js`, `e2e/30-endpoints.spec.js`

#### Scenario: Qualquer ângulo
- **WHEN** uma aresta reta usa `angle: 90`
- **THEN** ela chega sem toco
- Teste: `tests/routing/endpoints.test.js`, `e2e/30-endpoints.spec.js`

### Requirement: Chegada em cada estilo
No reto, a ponta SHALL deslizar até a reta caber no ângulo antes de pôr toco. No curvo, a curva SHALL sair na direção permitida. No ortogonal, `mode: stub`, o padrão, põe o toco na normal, e `mode: rigid` mantém tudo ortogonal.

Fonte: autor, 2026-12-15.

#### Scenario: Reto que cabe deslizando
- **WHEN** as projeções dos dois nós se cruzam
- **THEN** a ponta desliza e a aresta é uma reta só
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Ortogonal num losango
- **WHEN** a aresta ortogonal chega a um losango
- **THEN** com `stub` há um toco na normal; com `rigid`, tudo fica ortogonal
- Teste: `tests/routing/endpoints.test.js`, `e2e/30-endpoints.spec.js`

### Requirement: Colisor da ponta
Cada ponta SHALL ter um colisor circular do tamanho da seta, que cresce com a espessura e com o coeficiente `size`. Para se livrar de outras pontas e de nós vizinhos, a ponta desliza pelo contorno do próprio nó e MUST NOT mover nó.

Fonte: autor, 2026-12-15.

#### Scenario: Arestas paralelas
- **WHEN** duas arestas ligam o mesmo par de nós
- **THEN** as pontas não ocupam o mesmo lugar
- Teste: `tests/routing/endpoints.test.js`, `e2e/30-endpoints.spec.js`

#### Scenario: Nó vizinho colado
- **WHEN** uma ponta cairia sob um nó vizinho
- **THEN** ela desliza para fora dele, e nenhum nó se move
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Colisor desligado
- **WHEN** a ponta usa `collide: false`
- **THEN** ela não desliza
- Teste: `tests/routing/endpoints.test.js`

#### Scenario: Ponta sem seta
- **WHEN** a ponta usa `style: none`
- **THEN** ela continua com colisor
- Teste: `e2e/30-endpoints.spec.js`

### Requirement: Sem lugar livre, a sobreposição é aceita
Quando não há lugar livre no contorno, as pontas SHALL se distribuir e a sobreposição é aceita, sem aviso.

Fonte: proposta do agente, aceita pelo autor em 2026-12-15.

#### Scenario: Contorno lotado
- **WHEN** há mais pontas do que cabem no contorno de um nó
- **THEN** elas se distribuem e nenhum aviso aparece
- Teste: sem teste

### Requirement: Configuração da ponta em três níveis
Os padrões das pontas SHALL vir de `router.endpoints`, depois de `router.<estilo>.endpoints`, e a aresta sobrescreve por ponta em `start:` e `end:`.

Fonte: autor, 2026-12-15.

#### Scenario: Sobrescrita numa ponta
- **WHEN** a aresta declara `end: { angle: 90 }`
- **THEN** só a ponta do fim muda
- Teste: `tests/routing/endpoints.test.js`, `e2e/30-endpoints.spec.js`

#### Scenario: Valor inválido
- **WHEN** a configuração ou a aresta traz valor ou chave inválida
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/config.test.js`, `tests/dsl/ir.test.js`
