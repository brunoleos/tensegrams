# posicionamento Specification

## Purpose

Organizar o diagrama sozinho, de forma visível e estável, com um motor físico único.

## Requirements

### Requirement: Um motor único, iterativo e visível
Há um só posicionador, que SHALL mover os nós passo a passo, com cada passo visível na tela. MUST NOT haver escolha de motor.

Fonte: autor, 2026-12-05.

#### Scenario: Abrir um diagrama
- **WHEN** uma descrição é desenhada pela primeira vez
- **THEN** os nós se movem na tela até o arranjo final
- Teste: `tests/layout/adapters/live.test.js`

### Requirement: O diagrama para sozinho
O posicionador SHALL parar quando nada mais se move, e voltar a andar quando mudam a descrição, a configuração ou o que está à vista, ou num arrasto.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Repouso
- **WHEN** os nós param de se mover
- **THEN** o motor termina e deixa de gastar quadros
- Teste: `tests/layout/compile-world.test.js`

#### Scenario: Arrasto depois do repouso
- **WHEN** o usuário arrasta um nó de um diagrama parado
- **THEN** o motor volta a andar e para de novo
- Teste: `tests/layout/compile-world.test.js`

### Requirement: Editar mexe pouco no resto
Uma edição SHALL partir das posições atuais: o que não mudou se move pouco, e um nó novo entra num lugar livre perto dos vizinhos.

Fonte: autor, 2026-12-05 (critério 3 do MVP).

#### Scenario: Acrescentar um nó ao exemplo `containers`
- **WHEN** um nó entra no exemplo no app
- **THEN** os outros nós se deslocam menos de 25 unidades (cerca de 1,5 linha)
- Teste: `e2e/22-mvp-edit-and-detour.spec.js`

#### Scenario: Nó novo sem vizinho
- **WHEN** entra um nó sem ligações
- **THEN** ele nasce num lugar livre e não empurra os outros
- Teste: `tests/layout/seed-and-spawn.test.js`, `tests/layout/compile-world.test.js`

#### Scenario: Reabrir a mesma cena
- **WHEN** a mesma descrição é posicionada a partir do arranjo atual
- **THEN** os nós quase não se movem: até 5 unidades na cena do teste
- Teste: `tests/layout/compile-world.test.js`

### Requirement: Remover ou esconder abre espaço para reorganizar
Quando um nó sai da cena parada (removido, escondido ou recolhido), os restantes SHALL poder se reorganizar para ocupar o espaço; quando nada saiu, a cena reinicia fria.

Fonte: registrada em 2026-12-07; confirmada pelo autor em 2026-12-24 (compacto vem antes de estável).

#### Scenario: Nó removido
- **WHEN** um nó sai de uma cena parada
- **THEN** o motor reinicia com o calor de reorganização
- Teste: `tests/layout/restart-alpha.test.js`

#### Scenario: Só um atributo mudou
- **WHEN** nada saiu da cena parada
- **THEN** o motor reinicia frio
- Teste: `tests/layout/restart-alpha.test.js`

### Requirement: Poucos cruzamentos
O posicionamento inicial SHALL reduzir os cruzamentos de arestas pela posição dos nós, aproximando os que são ligados.

Fonte: autor, 2026-12-05 (critério 2 do MVP).

#### Scenario: Partida por distância no grafo
- **WHEN** um grafo sintético de 30 nós é posicionado do zero, com três sementes
- **THEN** há ao menos 20% menos cruzamentos que partindo de um círculo, sem sobreposição
- Teste: `tests/layout/seed-and-spawn.test.js`

### Requirement: Qualidade medida na bancada
A bancada SHALL medir sobreposição, cruzamentos e estabilidade nos mesmos cenários, para comparar o motor antes e depois de uma mudança. Ela não mede a rota desenhada nem o desvio de nós.

Fonte: autor, 2026-12-05.

#### Scenario: Rodar a bancada
- **WHEN** a bancada roda sobre um cenário
- **THEN** ela devolve as métricas de cada critério
- Teste: `tests/bench/layout-bench.test.js`

### Requirement: Estratégia é configuração do motor
A posição de partida, as forças gerais e a reação das arestas nos nós SHALL ser configuração do motor único. Por padrão, as arestas são passivas: não movem nós.

Fonte: autor, 2026-12-05 e 2026-12-07.

#### Scenario: Reação ligada
- **WHEN** a configuração liga a mola das arestas
- **THEN** nós ligados se aproximam
- Teste: `tests/layout/compile-world.test.js`

#### Scenario: Padrão
- **WHEN** a configuração não diz nada
- **THEN** nenhuma aresta puxa nós
- Teste: `tests/layout/spec-rules.test.js`

### Requirement: Atrator central relativo à cena
O atrator central SHALL puxar os nós para o centro da própria cena, como ela estava no início da sessão, com força limitada. Esse centro MUST NOT ser um ponto fixo do mundo nem deslizar com os nós.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Nós muito afastados
- **WHEN** dois nós sem ligação começam longe um do outro
- **THEN** os dois se aproximam do centro da cena
- Teste: `tests/layout/regions-world.test.js`, `tests/layout/adapters/live.test.js`

#### Scenario: Edição seguinte
- **WHEN** a descrição é editada
- **THEN** o centro usado é o da sessão anterior
- Teste: `tests/layout/translation-invariance.test.js`

### Requirement: Movimento limitado
Nenhum nó SHALL passar de 32 unidades por passo em cada eixo, mesmo quando muitos nascem empilhados. A correção de uma região rígida não conta.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Nós empilhados
- **WHEN** doze nós grandes nascem no mesmo ponto
- **THEN** nenhum passa do limite de velocidade
- Teste: `tests/layout/engine-observables.test.js`
