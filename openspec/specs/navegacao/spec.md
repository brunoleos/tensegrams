# navegacao Specification

## Purpose

Navegar por enquadramento, sem porcentagem e sem que o zoom mude o arranjo.

## Requirements

### Requirement: O zoom é uma câmera
O zoom MUST NOT mudar o arranjo nem as proporções entre os elementos: ele só omite ou mostra detalhe.

Fonte: autor, 2026-12-12.

#### Scenario: Aproximar e afastar
- **WHEN** o usuário muda o zoom
- **THEN** os nós não mudam de lugar nem de tamanho relativo
- Teste: `tests/renderer/nodes.test.js`, `e2e/26-view.spec.js`

### Requirement: Detalhe conforme o tamanho na tela
Cada texto SHALL sumir conforme o tamanho do seu elemento na tela (zoom vezes escala do subdiagrama): o rótulo da folha abaixo de 0,4, e o título do container só abaixo de 0,18.

Fonte: autor, 2026-12-12.

#### Scenario: Folha dentro de um container
- **WHEN** o conteúdo reduzido fica abaixo de 0,4 na tela
- **THEN** os rótulos das folhas somem, e o título do container continua
- Teste: `e2e/25-nested-scale.spec.js`

#### Scenario: Muito longe
- **WHEN** o zoom fica abaixo de 0,18
- **THEN** as folhas são desenhadas de forma simplificada
- Teste: `tests/renderer/index.test.js`

### Requirement: Só se desenha o que está à vista
O app SHALL deixar de desenhar os elementos fora da área visível.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Nó fora da tela
- **WHEN** um nó sai da área visível
- **THEN** ele deixa de ser desenhado
- Teste: `tests/renderer/index.test.js`

### Requirement: A interface diz onde se está
O HUD SHALL mostrar o lugar, não uma porcentagem: `Tudo`, ou o caminho dos containers abertos que contêm o centro da tela e ocupam ao menos 60% da largura ou da altura dela.

Fonte: autor, 2026-12-12.

#### Scenario: Dentro de dois containers
- **WHEN** o usuário aproxima um container que está dentro de outro
- **THEN** o HUD mostra os dois rótulos, de fora para dentro
- Teste: `tests/app/view-location.test.js`, `e2e/26-view.spec.js`

### Requirement: Ajustar
Ajustar (botão ou tecla F) SHALL enquadrar os nós e as regiões desenhadas finitas, ou só o elemento selecionado, sem passar do tamanho de leitura do que foi enquadrado.

Fonte: autor, 2026-12-12 e 2026-12-13.

#### Scenario: Cena pequena
- **WHEN** a cena cabe com folga na tela
- **THEN** ela não é ampliada além do tamanho de leitura
- Teste: `e2e/26-view.spec.js`

#### Scenario: Com seleção
- **WHEN** há um nó ou container selecionado
- **THEN** só ele é enquadrado
- Teste: `e2e/26-view.spec.js`, `tests/app/view-location.test.js`

#### Scenario: Tecla F
- **WHEN** o usuário aperta F
- **THEN** a cena é reenquadrada
- Teste: `e2e/06-interaction.spec.js`

### Requirement: Tamanho de leitura
O botão `Aa` SHALL pôr o texto do lugar atual no tamanho natural, mantendo o centro da tela.

Fonte: autor, 2026-12-12.

#### Scenario: Dentro de um container
- **WHEN** o usuário toca em `Aa` dentro de um container
- **THEN** o conteúdo dele fica no tamanho natural
- Teste: `e2e/26-view.spec.js`

### Requirement: Limite de aproximação
O usuário SHALL poder aproximar até 8 vezes o tamanho de leitura do subdiagrama mais fundo.

Fonte: autor, 2026-12-12.

#### Scenario: Subdiagrama fundo
- **WHEN** há um container dentro de outro
- **THEN** o limite passa de 8 vezes o da raiz
- Teste: `tests/viewport.test.js`, `e2e/26-view.spec.js`

### Requirement: Mover e aproximar
A câmera SHALL responder à roda do mouse, ao arrasto do fundo, a um dedo no fundo e à pinça.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Desktop
- **WHEN** o usuário rola a roda ou arrasta o fundo
- **THEN** a câmera aproxima ou se desloca
- Teste: `e2e/06-interaction.spec.js`

#### Scenario: Celular
- **WHEN** o usuário arrasta com um dedo ou faz a pinça
- **THEN** a câmera se desloca ou aproxima
- Teste: `e2e/07-mobile.spec.js`
