# configuracao Specification

## Purpose

(Apoio, congelado em 2026-12-24.) Ajustar o motor e o desenho por um painel estruturado ou por YAML, com o mesmo estado.

## Requirements

### Requirement: Dois modos, um estado
A aba Config SHALL abrir no modo estruturado da primeira vez, depois no último usado, e alternar com o YAML cru sem perder nada.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Alternar
- **WHEN** o usuário muda uma chave no painel e passa ao YAML
- **THEN** o YAML mostra a mudança
- Teste: `e2e/10-structured-config.spec.js`

### Requirement: Editar chaves pelo painel
O painel SHALL oferecer as chaves que faltam, com o valor padrão, e permitir remover as que existem.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Acrescentar
- **WHEN** o usuário toca em `+ chave`
- **THEN** a chave entra com o valor padrão
- Teste: `e2e/10-structured-config.spec.js`, `tests/controls/config-schema.test.js`

#### Scenario: Remover
- **WHEN** o usuário toca em ×
- **THEN** a chave sai da configuração
- Teste: `e2e/10-structured-config.spec.js`

### Requirement: Só o que o motor lê
O painel SHALL mostrar só as chaves que o app usa, com o mínimo e o máximo de cada número.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Limites
- **WHEN** o usuário edita um número no painel
- **THEN** o campo mostra o mínimo e o máximo
- Teste: `e2e/10-structured-config.spec.js`

#### Scenario: Chaves oferecidas
- **WHEN** o painel lista as chaves de um bloco
- **THEN** só aparecem as que o app lê
- Teste: sem teste

### Requirement: Configuração inválida
Uma configuração que não é um mapa SHALL gerar erro; uma chave desconhecida não impede o uso das outras.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: YAML que não é mapa
- **WHEN** a configuração é uma lista ou um valor solto
- **THEN** o erro aparece na barra
- Teste: `tests/dsl/config.test.js`, `e2e/03-editor-and-tabs.spec.js`
