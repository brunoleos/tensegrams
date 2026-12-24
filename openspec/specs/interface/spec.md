# interface Specification

## Purpose

(Apoio, congelado em 2026-12-24.) Dar ao usuário o editor, a seleção, os temas e um arranjo que funciona no desktop e no celular.

## Requirements

### Requirement: Seleção
Um toque num nó ou no corpo de um container SHALL selecioná-lo; um toque no fundo limpa a seleção.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Tocar num nó
- **WHEN** o usuário toca num nó
- **THEN** ele é selecionado e o botão flutuante mostra as ações
- Teste: `e2e/12-container-collapse.spec.js`

#### Scenario: Tocar no fundo
- **WHEN** há uma seleção e o usuário toca no fundo
- **THEN** a seleção é limpa
- Teste: `e2e/12-container-collapse.spec.js`

### Requirement: Ações do elemento selecionado
Num container, o botão flutuante e o menu de contexto SHALL oferecer entrar e ocultar ou mostrar o conteúdo. Numa folha, só limpar a seleção, sem menu de contexto.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Container
- **WHEN** o usuário seleciona um container
- **THEN** pode entrar nele, ocultar o conteúdo ou limpar a seleção
- Teste: `e2e/12-container-collapse.spec.js`

#### Scenario: Folha
- **WHEN** o usuário usa o botão direito numa folha
- **THEN** nenhum menu aparece
- Teste: `e2e/12-container-collapse.spec.js`

### Requirement: Abas do editor
O editor SHALL ter as abas DSL, a padrão, e Config, e poder ser recolhido.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Trocar de aba
- **WHEN** o usuário escolhe Config
- **THEN** o painel da configuração aparece
- Teste: `e2e/03-editor-and-tabs.spec.js`

#### Scenario: Recolher
- **WHEN** o usuário usa o botão do editor
- **THEN** o editor recolhe e expande
- Teste: `e2e/03-editor-and-tabs.spec.js`

### Requirement: Destaque de sintaxe
O editor SHALL colorir chaves, números, textos, comentários e palavras-chave com a paleta do tema.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: YAML com vários elementos
- **WHEN** o texto tem chaves, números e comentários
- **THEN** cada um recebe a sua cor
- Teste: `tests/controls/yaml-highlight.test.js`

#### Scenario: Troca de tema
- **WHEN** o usuário muda o tema
- **THEN** as cores do destaque mudam com ele
- Teste: sem teste

### Requirement: Temas
O usuário SHALL poder escolher um tema, que vale para toda a interface e sobrevive ao recarregar.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Escolher um tema
- **WHEN** o usuário escolhe outro tema e recarrega
- **THEN** o tema escolhido continua
- Teste: `e2e/02-themes.spec.js`

### Requirement: Largura do editor
O usuário SHALL poder mudar a largura do editor pelo mouse ou pelas setas, e ela sobrevive ao recarregar.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Arrastar o divisor
- **WHEN** o usuário arrasta o divisor e recarrega
- **THEN** a largura continua a escolhida
- Teste: `e2e/04-splitter.spec.js`

#### Scenario: Teclado
- **WHEN** o divisor está em foco e o usuário usa as setas
- **THEN** a largura muda
- Teste: `e2e/04-splitter.spec.js`

### Requirement: Arranjo no celular
Em tela estreita, o editor SHALL ficar abaixo do desenho e poder ser escondido.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Tela de celular
- **WHEN** o app abre num celular
- **THEN** o editor fica abaixo, e o botão o esconde
- Teste: `e2e/07-mobile.spec.js`
