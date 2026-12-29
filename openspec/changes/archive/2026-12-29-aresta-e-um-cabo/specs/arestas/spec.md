# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: O texto fica entre os dois nós`
- TO: `### Requirement: O texto desliza na própria linha`

## MODIFIED Requirements

### Requirement: O texto desliza na própria linha
O texto SHALL ficar sobre a linha da sua aresta, no lugar livre mais perto do meio dela: sem cobrir nó, outro texto nem outra linha. Se nenhum lugar serve, a linha passa pelo espaço que o motor reservou para o texto entre os dois nós. No laço, fica no arco, do lado de fora do nó.

Fonte: autor, 2026-12-24 (o texto ocupa espaço; no laço, proposta do agente aceita); deslizar na linha, proposta do agente aceita em 2026-12-29, no lugar da rejeição de 2026-12-24.

#### Scenario: Linha com lugar livre
- **WHEN** a rota mais barata de uma aresta tem um trecho livre em que o texto cabe
- **THEN** o texto fica nele, e a aresta não ganha dobra por causa do texto
- Teste: `tests/routing/texts.test.js`

#### Scenario: Linha sem lugar livre
- **WHEN** o texto não cabe livre em nenhum ponto da rota mais barata
- **THEN** a linha passa pelo espaço reservado, e o texto fica legível
- Teste: `tests/routing/texts.test.js`

#### Scenario: Decisão com duas saídas
- **WHEN** um losango de uma região ordenada de cima para baixo tem as saídas «sim» e «não», para nós à esquerda e à direita
- **THEN** cada texto fica sobre a sua linha, e um não encosta no outro
- Teste: `tests/layout/edge-texts.test.js`

#### Scenario: Laço com texto
- **WHEN** um nó tem um laço com texto
- **THEN** o texto fica junto ao arco, e nenhum nó o cobre
- Teste: `tests/layout/edge-texts.test.js`

## ADDED Requirements

### Requirement: Linhas no mesmo corredor se separam
Em `manhattan`, trechos paralelos de arestas diferentes que se sobreporiam SHALL ficar lado a lado, a `endpoints.spacing` um do outro, na ordem em que saem do corredor. Onde não há lugar para todos, a distância diminui. Com `spacing: 0`, podem se sobrepor.

Fonte: autor, 2026-12-24 («setas e arestas se cruzando, pouco espaço para arestas») e 2026-12-26 (o usuário escolhe se as arestas se sobrepõem); a regra, proposta do agente aceita em 2026-12-29.

#### Scenario: Duas arestas no mesmo corredor
- **WHEN** duas arestas passam pelo mesmo vão, em que as duas cabem
- **THEN** correm paralelas a `endpoints.spacing`, e não uma sobre a outra
- Teste: `tests/routing/lanes.test.js`

#### Scenario: Saídas para lados opostos
- **WHEN** duas arestas dividem um corredor e saem dele uma para cada lado
- **THEN** cada uma corre do lado para onde sai, e elas não se cruzam por causa da separação
- Teste: `tests/routing/lanes.test.js`

#### Scenario: Sobreposição permitida
- **WHEN** a configuração usa `endpoints: { spacing: 0 }`
- **THEN** as linhas ficam onde a rota as pôs
- Teste: `tests/routing/lanes.test.js`

## REMOVED Requirements

### Requirement: Texto junto do destino
Fonte: autor, 2026-12-29 (regra provisória); a retirada, proposta do agente aceita em 2026-12-29.

**Reason**: regra provisória. Com o texto deslizando na linha, dava empate com e sem ela.
**Migration**: nenhuma. O texto já fica na linha do seu destino.
