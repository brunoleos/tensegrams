# precedencia — delta

## MODIFIED Requirements

### Requirement: Ordem de precedência
Quando duas regras não podem valer juntas, SHALL vencer a primeira desta lista: nó fixado ou arrastado; não sobreposição de nós e textos; espaço para a ponta, a linha e o texto que não cabem; ordem; região rígida; aresta desvia de nó; ponta da aresta; forças de região e gerais; compacidade; mexer pouco ao editar. O membro fica no container por construção.

Fonte: autor, 2026-12-24; o texto só quando não cabe na linha, 2027-01-01; a ponta e a linha ao lado dele, agente, aceito em 2027-01-02.

#### Scenario: Dois nós fixados no mesmo lugar
- **WHEN** o usuário fixa dois nós no mesmo ponto
- **THEN** eles ficam sobrepostos, com aviso
- Teste: `tests/layout/spec-rules.test.js`

#### Scenario: Nó fixado fora da região rígida
- **WHEN** o usuário fixa um nó fora da região rígida dele
- **THEN** o nó fica onde foi fixado, com aviso
- Teste: `tests/layout/conflicts.test.js`, `tests/layout/regions-world.test.js`

#### Scenario: Ordem contra região rígida
- **WHEN** a ordem declarada contradiz uma região rígida
- **THEN** vale a ordem, e a barra avisa
- Teste: `tests/layout/spec-rules.test.js`

#### Scenario: Regiões rígidas no mesmo lugar
- **WHEN** a descrição prende dois nós ao mesmo ponto por regiões rígidas
- **THEN** eles ficam lado a lado, o mais perto que cabem, e a barra avisa
- Teste: `tests/layout/conflicts.test.js`

#### Scenario: Texto entre dois nós presos perto
- **WHEN** a descrição prende dois nós ligados a uma distância menor que o texto da aresta, e o texto não cabe na linha
- **THEN** os nós se afastam até o texto caber, e a barra diz qual regra cedeu
- Teste: `tests/layout/conflicts.test.js`

#### Scenario: Seta entre dois nós presos perto
- **WHEN** uma região rígida prende dois nós ligados mais perto que os corpos das pontas da aresta
- **THEN** os nós se afastam até as pontas caberem, e a barra diz qual regra cedeu
- Teste: `tests/layout/room.test.js`
