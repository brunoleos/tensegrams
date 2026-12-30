# regioes Specification

## Purpose

Descrever lugares relativos que atraem, repelem, alinham, ordenam ou confinam nós.

## Requirements

### Requirement: Zonas de uma região
Uma região SHALL ter uma zona `point`, `line`, `segment`, `circle`, `ring`, `rect`, `frame` ou `polygon`, com medidas relativas à âncora. O polígono pode ser côncavo.

Fonte: especificação aprovada em 2026-12-07; polígono, herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Cada forma
- **WHEN** uma região declara uma das zonas
- **THEN** a zona vale com as medidas declaradas
- Teste: `tests/dsl/regions-ir.test.js`, `tests/layout/regions.test.js`

#### Scenario: Forma ou parâmetro inválido
- **WHEN** a zona não existe, ou o polígono tem menos de três vértices
- **THEN** sai um aviso e a região é ignorada
- Teste: `tests/dsl/regions-ir.test.js`

### Requirement: Entrada do nó na região
Um nó SHALL entrar numa região por `region:`, com um nome, uma lista de nomes ou uma região escrita ali mesmo.

Fonte: especificação aprovada em 2026-12-07; região escrita no nó e mais de uma por nó, autor, 2026-12-15.

#### Scenario: Região escrita no nó
- **WHEN** o nó declara a região dentro de `region:`
- **THEN** ela vale só para ele
- Teste: `tests/dsl/regions-ir.test.js`

#### Scenario: Nome desconhecido
- **WHEN** `region:` cita uma região que não existe
- **THEN** sai um aviso
- Teste: `tests/dsl/regions-ir.test.js`

### Requirement: Toda região tem âncora
`x`, `y`, `from` e `to` SHALL ser deslocamentos a partir da âncora: um nó ou container; `{ layer: … }`, uma camada de visão; `{ region: … }`, outra região; `members`, os próprios membros; ou, de dentro, o próprio container. A região acompanha a âncora.

Fonte: autor, 2026-12-12 e 2026-12-13.

#### Scenario: Âncora arrastada
- **WHEN** a região é ancorada num nó, e o usuário o arrasta
- **THEN** a região anda junto
- Teste: `tests/layout/regions-world.test.js`

#### Scenario: Região ancorada em outra
- **WHEN** uma região declara `anchor: { region: … }`
- **THEN** ela fica ao deslocamento declarado da outra
- Teste: `tests/layout/regions-world.test.js`

#### Scenario: Âncora numa camada de visão
- **WHEN** `anchor: { layer: … }` cita uma camada de visão
- **THEN** a zona acompanha o centro dos nós da camada
- Teste: `tests/layout/engine-observables.test.js`

#### Scenario: Âncora no próprio container
- **WHEN** uma região de dentro ancora no container
- **THEN** a zona se apoia no centro do conteúdo dele, que pode não ser o centro da caixa
- Teste: `tests/layout/nested.test.js`, `tests/layout/translation-invariance.test.js`

### Requirement: Âncora ausente ou inválida
Sem âncora, ou com uma inválida, a região SHALL avisar e flutuar com os membros. Um ciclo de âncoras SHALL ser cortado, com aviso. Uma região sem nenhum elemento onde se apoiar MUST NOT agir.

Fonte: autor, 2026-12-12 e 2026-12-13.

#### Scenario: Sem `anchor`
- **WHEN** a região não declara âncora
- **THEN** sai um aviso e ela acompanha os membros
- Teste: `tests/dsl/regions-ir.test.js`

#### Scenario: Ciclo
- **WHEN** duas regiões se ancoram uma na outra
- **THEN** sai um aviso e o ciclo é cortado
- Teste: `tests/dsl/regions-ir.test.js`

#### Scenario: Nada onde se apoiar
- **WHEN** a âncora é uma camada de visão sem nenhum nó
- **THEN** a região não age
- Teste: `tests/layout/translation-invariance.test.js`

### Requirement: Força linear e limitada
Com `k` numérico (padrão 4), a força SHALL crescer em linha reta ao longo do alcance `reach` (padrão 7,5 linhas) e nunca passar de `k`. `effect: attract`, o padrão, é zero dentro do núcleo; `effect: repel` é pleno no núcleo e zero fora do alcance. A âncora não recebe força de volta.

Fonte: ADR-0011; autor, 2026-12-07.

#### Scenario: Atrair
- **WHEN** o nó está fora do núcleo
- **THEN** é puxado com força que cresce até `k`
- Teste: `tests/layout/regions.test.js`

#### Scenario: Repelir
- **WHEN** o nó entra no alcance
- **THEN** é empurrado para fora pela saída mais curta
- Teste: `tests/layout/regions.test.js`, `tests/layout/regions-world.test.js`

### Requirement: Região rígida
Com `k: rigid`, a região SHALL estar cumprida quando o motor assenta, seja qual for a força contrária, salvo o que vence na ordem de precedência: atrair leva o nó ao núcleo, e repelir o leva para fora do alcance.

Fonte: autor, 2026-12-07.

#### Scenario: Nó inteiro dentro
- **WHEN** uma região rígida atrai para um círculo ou retângulo em que o nó cabe
- **THEN** o nó inteiro fica dentro
- Teste: `tests/layout/adapters/live.test.js`, `tests/layout/regions.test.js`

#### Scenario: Polígono
- **WHEN** uma região rígida atrai para um polígono
- **THEN** o centro do nó fica dentro
- Teste: `tests/layout/regions-world.test.js`, `e2e/23-regions.spec.js`

#### Scenario: Vários nós na mesma região
- **WHEN** cinco nós ligados entre si entram numa região rígida em que cabem
- **THEN** todos ficam nela, e nenhum sobre outro
- Teste: `tests/layout/regions-world.test.js`

#### Scenario: Área proibida
- **WHEN** uma região rígida repele, com `targets: all`
- **THEN** nenhum centro de nó fica dentro dela
- Teste: `tests/layout/regions-world.test.js`

### Requirement: Nó fixo em relação a outro
Uma região rígida de ponto ancorada num nó SHALL manter a posição relativa exata, sem deslizar a cena.

Fonte: autor, 2026-12-12.

#### Scenario: Ponto rígido
- **WHEN** `b` está num ponto rígido ancorado em `a`
- **THEN** `b` assenta no deslocamento declarado a partir de `a`
- Teste: `e2e/05-layouts-and-routers.spec.js`, `tests/layout/regions-world.test.js`

### Requirement: Ação e reação
A correção de uma regra rígida SHALL ser repartida entre o nó e a âncora: com âncora de um nó, pela fração de «O peso divide a separação»; com âncora de vários nós, em partes iguais. Âncora imóvel não recua, e `members` não desloca o centro do grupo.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24; peso da âncora pela fórmula, autor, 2026-12-24.

#### Scenario: Nós espremidos contra a âncora
- **WHEN** um nó grande empurra nós presos rigidamente a uma âncora
- **THEN** o centro da cena fica onde estava
- Teste: `tests/layout/regions-world.test.js`

#### Scenario: Âncora de peso 1 e nó de peso 0
- **WHEN** a âncora declara `weight: 1` e o nó, `weight: 0`
- **THEN** o nó faz a correção inteira
- Teste: `tests/layout/regions-world.test.js`

#### Scenario: Âncora de peso 1 e nó comum
- **WHEN** a âncora declara `weight: 1` e o nó não declara peso
- **THEN** a âncora faz um quarto da correção
- Teste: `tests/layout/spec-rules.test.js`

### Requirement: Alvo da região
`targets:` SHALL estender a região a todos os nós do container dela (`all`) ou a camadas de visão, sem que os nós a declarem. O nó que ancora a região MUST NOT ser alvo dela; ele só se move pela reação.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Todos os nós
- **WHEN** a região declara `targets: all`
- **THEN** ela age sobre nós que não a citam
- Teste: `tests/layout/regions-world.test.js`

### Requirement: Regiões não interagem entre si
As forças de várias regiões sobre um nó SHALL se somar. Uma região não muda a zona nem a força de outra.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Nó em duas regiões de força
- **WHEN** um nó pertence a duas regiões com `k` numérico
- **THEN** ele recebe a soma das duas forças
- Teste: `tests/layout/spec-rules.test.js`

### Requirement: Alinhar é estar numa reta rígida
Alinhar SHALL ser escrito como uma região reta rígida; MUST NOT haver uma regra solta do tipo «a à esquerda de b».

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Nós na mesma linha
- **WHEN** vários nós entram numa reta rígida ancorada em `members`
- **THEN** os centros ficam alinhados
- Teste: `tests/layout/adapters/live.test.js`

### Requirement: Ordem dentro de uma região
Numa região com `order: x` ou `order: y`, os nós com `order` SHALL ficar na ordem declarada ao longo do eixo, separados nele, e nascer já ordenados. Números iguais não se ordenam entre si.

Fonte: autor, 2026-12-07.

#### Scenario: Passos numa reta
- **WHEN** nós com `order` 1, 2 e 3 estão numa reta ordenada
- **THEN** aparecem nessa ordem, sem se sobrepor no eixo
- Teste: `tests/layout/regions-world.test.js`, `e2e/23-regions.spec.js`

#### Scenario: Arrasto contra a ordem
- **WHEN** o usuário arrasta o último para antes do primeiro
- **THEN** ao soltar, a ordem declarada vale
- Teste: `tests/layout/regions-world.test.js`

### Requirement: A região pertence a um container
Uma região SHALL pertencer ao container de `parent:`, à raiz sem ele, ou ao container do nó em que foi escrita. Membros, âncora e `targets` valem só nesse container; um nó pode ser membro de várias regiões do seu.

Fonte: autor, 2026-12-15.

#### Scenario: Membro de outro container
- **WHEN** um nó declara uma região de outro container
- **THEN** sai um aviso e o nó fica fora dela
- Teste: `tests/dsl/regions-ir.test.js`

#### Scenario: Âncora de outro container
- **WHEN** a âncora vive fora do container da região
- **THEN** sai um aviso e a região flutua com os membros
- Teste: `tests/dsl/regions-ir.test.js`, `tests/layout/nested.test.js`

#### Scenario: `parent` que não é container
- **WHEN** `parent:` cita um nó sem filhos
- **THEN** sai um aviso e a região é ignorada
- Teste: `tests/dsl/regions-ir.test.js`

#### Scenario: De dentro de um container
- **WHEN** o usuário entra num container, e uma região da raiz usa `targets: all`
- **THEN** ela não age sobre os nós dele
- Teste: `tests/controls/abstraction.test.js`

#### Scenario: Alcance limitado ao container
- **WHEN** uma região da raiz usa `targets: all`
- **THEN** ela não age sobre nós de dentro de containers
- Teste: `tests/layout/spec-rules.test.js`

### Requirement: Região desenhada
Com `draw: true`, a região SHALL ser desenhada no fundo, tracejada, com a cor do efeito e na escala do seu container.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Regiões visíveis
- **WHEN** uma região declara `draw: true`
- **THEN** ela aparece com o contorno e o nome
- Teste: `e2e/23-regions.spec.js`, `tests/renderer/regions.test.js`
