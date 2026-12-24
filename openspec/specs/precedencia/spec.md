# precedencia Specification

## Purpose

Dizer qual regra vence quando duas não podem valer juntas, e avisar quando uma fica de fora.

## Requirements

### Requirement: Ordem de precedência
Quando duas regras não podem valer juntas, SHALL vencer a primeira desta lista: nó fixado ou arrastado; ordem; região rígida; não sobreposição; aresta desvia de nó; ponta da aresta; forças de região e gerais; qualidade. O membro fica no container por construção.

Fonte: especificação aprovada em 2026-12-07; ordem antes de região rígida, autor, 2026-12-24.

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

### Requirement: A última região rígida vence
Se duas regiões rígidas de um nó não têm ponto em comum, SHALL valer a última do bloco `regions:`, com aviso; a escrita dentro do nó conta como posterior a todas. A ordem da lista em `region:` não influi.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Regiões incompatíveis
- **WHEN** um nó pertence a duas regiões rígidas sem ponto em comum
- **THEN** vale a última, e a barra avisa
- Teste: `tests/layout/conflicts.test.js`, `e2e/28-rule-conflicts.spec.js`

### Requirement: Regra impossível avisa e não trava
Uma regra impossível de cumprir MUST NOT travar o posicionador. Quando o motor assenta, cada região rígida, ordem ou não sobreposição que ficou de fora SHALL virar aviso.

Fonte: especificação aprovada em 2026-12-07.

#### Scenario: Ordem contra região
- **WHEN** a ordem declarada contradiz uma região rígida
- **THEN** o motor assenta e a barra diz qual regra ficou de fora
- Teste: `tests/layout/conflicts.test.js`

#### Scenario: Descrição corrigida
- **WHEN** o usuário corrige a descrição
- **THEN** o aviso some
- Teste: `e2e/28-rule-conflicts.spec.js`
