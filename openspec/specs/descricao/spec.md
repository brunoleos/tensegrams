# descricao Specification

## Purpose

Transformar uma descrição em YAML num diagrama ao vivo, com erros e avisos visíveis e sem perder a cena.

## Requirements

### Requirement: A descrição vira diagrama
O app SHALL desenhar a descrição escrita no editor e atualizar o desenho a cada edição.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Abrir o app pela primeira vez
- **WHEN** não há estado salvo
- **THEN** aparece o diagrama de exemplo padrão, com o tema escuro
- Teste: `e2e/01-bootstrap.spec.js`

#### Scenario: Editar a descrição
- **WHEN** o usuário muda a topologia no editor
- **THEN** o desenho passa a mostrar a topologia nova
- Teste: `e2e/03-editor-and-tabs.spec.js`

### Requirement: Topologia declarada em conexões
`connections:` SHALL declarar as ligações e, com elas, os nós que cita. Toda outra chave de topo que não seja reservada é o bloco de atributos de um nó.

Fonte: ADR-0002.

#### Scenario: Nó só citado numa conexão
- **WHEN** a descrição tem `[a, b]` e nenhum bloco para `b`
- **THEN** `b` existe e é desenhado
- Teste: `tests/dsl/ir.test.js`, `tests/dsl/parser.test.js`

#### Scenario: Nó sem conexão
- **WHEN** há um bloco de atributos para um nó que nenhuma conexão cita
- **THEN** o nó existe e é desenhado
- Teste: `tests/dsl/ir.test.js`

### Requirement: Erro de YAML não apaga a cena
Com YAML inválido, o app SHALL mostrar o erro e manter a cena já desenhada. Ler a descrição MUST NOT interromper o app.

Fonte: autor, 2026-12-05 (ordem de trabalho do MVP).

#### Scenario: YAML quebrado no meio da digitação
- **WHEN** a descrição deixa de ser YAML válido
- **THEN** o erro aparece na barra e a cena anterior permanece
- Teste: `e2e/03-editor-and-tabs.spec.js`, `tests/dsl/parser.test.js`

#### Scenario: YAML válido
- **WHEN** a descrição é válida
- **THEN** a barra de erros fica escondida
- Teste: `e2e/01-bootstrap.spec.js`

### Requirement: Avisos visíveis
Um problema que não impede o desenho SHALL virar aviso na barra, sem a cor de erro e, quando está na descrição, com a linha.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Atributo com valor fora da faixa
- **WHEN** a descrição tem um atributo inválido
- **THEN** a barra mostra o aviso com ⚠ e a linha
- Teste: `e2e/03-editor-and-tabs.spec.js`

#### Scenario: Exemplos do app
- **WHEN** um exemplo embutido é aberto
- **THEN** nenhum erro aparece
- Teste: `tests/dsl/examples.test.js`

#### Scenario: Exemplos sem avisos
- **WHEN** um exemplo embutido é aberto
- **THEN** nenhum aviso aparece
- Teste: `tests/layout/spec-rules.test.js`

### Requirement: Chave que não existe só avisa como desconhecida
Uma chave desconhecida na descrição SHALL gerar o aviso genérico de chave desconhecida. Uma chave que saiu da linguagem é tratada como qualquer outra desconhecida: MUST NOT haver alias, período de transição nem aviso de migração.

Fonte: autor, 2026-12-13 (corte seco, regra 1 da fase de POC).

#### Scenario: Atributo de nó desconhecido
- **WHEN** um nó declara uma chave que não existe
- **THEN** sai o aviso de atributo desconhecido, com sugestão quando há nome parecido
- Teste: `tests/dsl/ir.test.js`

#### Scenario: Atributo de aresta desconhecido
- **WHEN** uma aresta declara uma chave que não existe
- **THEN** sai o aviso de atributo desconhecido
- Teste: `tests/dsl/ir.test.js`

#### Scenario: Opção desconhecida
- **WHEN** `options:` traz uma chave que não existe
- **THEN** sai o aviso de opção desconhecida
- Teste: `tests/dsl/ir.test.js`

### Requirement: Mesma descrição, mesmo diagrama
Posicionada do zero, a mesma descrição com a mesma configuração SHALL produzir sempre o mesmo diagrama. Depois de uma edição, o arranjo depende também das posições anteriores.

Fonte: especificação aprovada em 2026-12-07; ressalva do autor, 2026-12-24.

#### Scenario: Abrir duas vezes
- **WHEN** a mesma descrição é posicionada duas vezes do zero
- **THEN** o arranjo é o mesmo
- Teste: `tests/layout/spec-rules.test.js`

#### Scenario: Blocos de nós em outra ordem
- **WHEN** os blocos de nós mudam de ordem no YAML, sem mudar de conteúdo
- **THEN** o arranjo é o mesmo
- Teste: `tests/layout/compile-world.test.js`

#### Scenario: Partida repetida
- **WHEN** o mesmo grafo é posicionado duas vezes do zero
- **THEN** as posições de partida são iguais
- Teste: `tests/layout/stress-seed.test.js`

### Requirement: Descrição e configuração são separadas
O que o diagrama é SHALL ficar na descrição, e o ajuste fino do motor, na configuração. O que muda o significado da descrição é fixo e MUST NOT virar configuração; o que muda só a forma de ver SHALL poder ser configuração.

Fonte: ADR-0007; autor, 2026-12-12.

#### Scenario: Ajustar a configuração
- **WHEN** o usuário muda um parâmetro do motor
- **THEN** elementos, relações e regras da descrição continuam os mesmos
- Teste: sem teste
