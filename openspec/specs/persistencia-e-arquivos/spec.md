# persistencia-e-arquivos Specification

## Purpose

(Apoio, congelado em 2026-12-24.) Guardar o trabalho no navegador e trocar descrições e configurações por arquivo.

## Requirements

### Requirement: Estado restaurado ao recarregar
Descrição, configuração, estilo de aresta, tema, aba, modo da Config, tamanho do editor, camadas desligadas e container aberto SHALL voltar ao recarregar. Recolhidos, seleção, fixações e depuração não voltam. As posições são recalculadas.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Recarregar
- **WHEN** o usuário edita e recarrega
- **THEN** voltam a descrição, a configuração, o estilo, o tema e a aba
- Teste: `e2e/08-persistence.spec.js`, `tests/store.test.js`

### Requirement: Estado antigo ou quebrado não impede abrir
O app SHALL abrir mesmo com um estado salvo antigo, parcial ou corrompido, e apagar o de formatos que saíram.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Estado de formato antigo
- **WHEN** há um estado salvo num formato que saiu
- **THEN** ele é apagado
- Teste: `tests/store.test.js`

#### Scenario: Estado corrompido
- **WHEN** o estado salvo não pode ser lido
- **THEN** o app abre com os padrões
- Teste: `tests/store.test.js`

### Requirement: Exportar
Exportar SHALL baixar como `.yaml` o conteúdo da aba ativa.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Aba Config
- **WHEN** a aba Config está ativa e o usuário exporta
- **THEN** baixa a configuração
- Teste: `e2e/20-import-export.spec.js`, `tests/app/dsl-io.test.js`

### Requirement: Importar
Importar um `.yaml` SHALL substituir o texto da aba ativa e atualizar o desenho; um arquivo inválido mostra o erro sem quebrar o app.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Descrição válida
- **WHEN** o usuário importa uma descrição
- **THEN** o editor e o desenho mostram a nova
- Teste: `e2e/20-import-export.spec.js`

#### Scenario: Arquivo inválido
- **WHEN** o usuário importa um YAML inválido
- **THEN** o erro aparece e o app continua
- Teste: `e2e/20-import-export.spec.js`
