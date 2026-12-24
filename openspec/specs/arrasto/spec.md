# arrasto Specification

## Purpose

Deixar o usuário mover nós à mão sem alterar a descrição, fixando só quando pede.

## Requirements

### Requirement: Soltar devolve o nó às forças
O nó arrastado SHALL seguir o cursor e, ao ser solto, voltar às forças. MUST NOT ficar fixo sem o gesto de fixar.

Fonte: autor, 2026-12-05.

#### Scenario: Arrastar e soltar
- **WHEN** o usuário arrasta um nó e solta
- **THEN** o nó volta a se mover com as forças
- Teste: `e2e/21-drag-pin.spec.js`, `tests/layout/live-interaction.test.js`

### Requirement: Fixar é um gesto explícito
Shift com arrasto, no desktop, ou toque longo de 450 ms antes de arrastar, no celular, SHALL fixar o nó onde foi solto. Arrastar de novo sem o gesto solta. Dentro de um container, o que se fixa é o lugar entre os irmãos: o enquadramento pode mudar o lugar na tela.

Fonte: autor, 2026-12-05 e 2026-12-24.

#### Scenario: Shift no desktop
- **WHEN** o usuário arrasta com Shift e solta
- **THEN** o nó fica onde caiu
- Teste: `e2e/21-drag-pin.spec.js`, `tests/layout/live-interaction.test.js`

#### Scenario: Toque longo no celular
- **WHEN** o usuário segura 450 ms e arrasta
- **THEN** o nó fica onde caiu
- Teste: `e2e/21-drag-pin.spec.js`

#### Scenario: Menu de contexto no toque
- **WHEN** o usuário faz o toque longo
- **THEN** o menu de contexto não abre
- Teste: sem teste

### Requirement: Fixar não altera a descrição
A posição fixada pelo arrasto SHALL ser estado de sessão: sobrevive às edições da descrição e MUST NOT ser escrita nela.

Fonte: autor, 2026-12-07.

#### Scenario: Editar depois de fixar
- **WHEN** o usuário fixa um nó e edita a descrição
- **THEN** o nó continua fixo
- Teste: `e2e/21-drag-pin.spec.js`, `tests/layout/live-interaction.test.js`

#### Scenario: Texto da descrição
- **WHEN** o usuário fixa um nó
- **THEN** o texto no editor não muda
- Teste: sem teste

### Requirement: O resto espera ou acompanha
Durante o arrasto, os outros nós SHALL ficar parados com `interactionMode: frozen`, o padrão, e livres com `flow`. Com `frozen`, as regras dos outros nós, inclusive as rígidas, esperam e voltam a valer ao soltar.

Fonte: autor, 2026-12-24.

#### Scenario: Modo padrão
- **WHEN** o usuário arrasta um nó
- **THEN** os outros ficam onde estão até ele soltar
- Teste: `e2e/06-interaction.spec.js`, `tests/layout/adapters/live.test.js`

#### Scenario: Modo `flow`
- **WHEN** a configuração usa `flow`
- **THEN** nada congela durante o arrasto
- Teste: `tests/layout/spec-rules.test.js`

#### Scenario: Preso a uma âncora arrastada
- **WHEN** o usuário arrasta uma âncora no modo padrão
- **THEN** o nó preso a ela só a acompanha depois de solta
- Teste: `tests/layout/spec-rules.test.js`

### Requirement: Arrastar o container leva o conteúdo
Arrastar um container, aberto ou recolhido, SHALL movê-lo como um bloco, com tudo o que há dentro.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Container aberto
- **WHEN** o usuário arrasta pelo cabeçalho
- **THEN** todos os descendentes acompanham
- Teste: `e2e/06-interaction.spec.js`, `e2e/25-nested-scale.spec.js`, `tests/layout/nested.test.js`

#### Scenario: Container recolhido
- **WHEN** o usuário arrasta um container recolhido
- **THEN** ele se move como um corpo só
- Teste: `e2e/06-interaction.spec.js`

### Requirement: Nó com ponto rígido volta ao ponto
Um nó preso a um ponto rígido pela descrição SHALL voltar ao ponto ao ser solto.

Fonte: autor, 2026-12-05.

#### Scenario: Soltar longe do ponto
- **WHEN** o usuário arrasta o nó para longe e solta
- **THEN** o nó volta ao ponto
- Teste: `tests/layout/spec-rules.test.js`

### Requirement: Arrasto dentro de um container
Em qualquer nível, o nó arrastado SHALL ficar sob o cursor. O enquadramento do conteúdo fica congelado durante o arrasto e se reajusta ao soltar.

Fonte: autor, 2026-12-12.

#### Scenario: Filho arrastado para longe
- **WHEN** o usuário arrasta um filho para longe e o fixa
- **THEN** durante o arrasto a escala não muda; ao soltar, o conteúdo se reduz até caber
- Teste: `tests/layout/nested.test.js`
