# desvio-de-nos — delta

## ADDED Requirements

### Requirement: Ninguém cruza o título de um container
O título de um container aberto SHALL se comportar como um nó para as arestas: elas o contornam com a folga de um nó, nos três modos, também quando o container contém uma das suas pontas. O título é o texto escrito; ao lado dele, a aresta MAY passar pelo cabeçalho.

Fonte: autor, 2026-12-30 («O titulo do container deve se comportar como um nó: nenhuma aresta deve poder cruza-lo»); o título é o texto, proposta do agente aceita em 2026-12-30.

#### Scenario: Aresta que sai de um container
- **WHEN** uma aresta liga um nó de dentro de um container a um nó acima dele, e o caminho reto passa pelo título
- **THEN** ela sai ao lado do título, nos três modos
- Teste: `tests/routing/titles.test.js`

#### Scenario: Título curto num container largo
- **WHEN** o caminho reto passa pelo cabeçalho, longe do texto
- **THEN** a aresta segue reta
- Teste: `tests/routing/titles.test.js`

#### Scenario: Camada de sobreposição em comum
- **WHEN** a aresta e o container têm uma camada de `overlap` em comum
- **THEN** ela pode passar sobre o título
- Teste: `tests/routing/titles.test.js`
