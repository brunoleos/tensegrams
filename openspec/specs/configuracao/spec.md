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

### Requirement: Só o que o motor lê
O painel SHALL mostrar só as chaves que o app usa, com o mínimo e o máximo de cada número. O app MUST NOT ler da configuração uma chave que o painel não mostra.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24; nada escondido, proposta do agente aceita em 2026-12-28.

#### Scenario: Limites
- **WHEN** o usuário edita um número no painel
- **THEN** o campo mostra o mínimo e o máximo
- Teste: `e2e/10-structured-config.spec.js`

#### Scenario: Chaves oferecidas
- **WHEN** o painel lista as chaves de um bloco
- **THEN** só aparecem as que o app lê, e nenhuma falta
- Teste: `tests/dsl/config-schema.test.js`

### Requirement: Configuração inválida
Uma configuração que não é um mapa SHALL gerar erro. Uma chave desconhecida ou um valor inválido SHALL gerar aviso, sem impedir o uso das outras chaves.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24; o aviso, autor, 2026-12-24.

#### Scenario: YAML que não é mapa
- **WHEN** a configuração é uma lista ou um valor solto
- **THEN** o erro aparece na barra
- Teste: `tests/dsl/config.test.js`, `e2e/03-editor-and-tabs.spec.js`

#### Scenario: Chave que não existe
- **WHEN** a configuração traz `router.cornerRadius`
- **THEN** a barra avisa, e o resto da configuração vale
- Teste: `tests/dsl/config.test.js`

### Requirement: Toda chave à vista no painel
O painel SHALL mostrar todas as chaves, com o valor em uso, e permitir devolver cada uma ao padrão.

Fonte: autor, 2026-12-27 (as configs explícitas); «voltar ao padrão» no lugar de remover, proposta do agente aceita em 2026-12-28.

#### Scenario: Primeira vez
- **WHEN** o usuário abre a aba Config sem ter mudado nada
- **THEN** todas as chaves aparecem com o valor padrão
- Teste: `e2e/10-structured-config.spec.js`

#### Scenario: Voltar ao padrão
- **WHEN** o usuário toca em × numa chave mudada
- **THEN** ela volta ao valor padrão e continua na configuração
- Teste: `e2e/10-structured-config.spec.js`

### Requirement: Configuração sempre completa
A configuração SHALL nascer com todas as chaves e seus padrões, escritos no mesmo texto que o motor e o painel leem. Uma chave que falta vale o padrão e volta ao texto quando o app abre, importa ou o usuário sai do editor, sem mexer no resto nem nos comentários.

Fonte: autor, 2026-12-27; fonte única e volta da chave, proposta do agente aceita em 2026-12-28.

#### Scenario: Primeira visita
- **WHEN** alguém abre o app pela primeira vez e vai ao YAML da Config
- **THEN** o texto traz todas as chaves com seus valores
- Teste: `e2e/10-structured-config.spec.js`, `tests/store.test.js`

#### Scenario: Configuração parcial importada
- **WHEN** o usuário importa um arquivo só com `router: { mode: curved }`
- **THEN** o modo é o do arquivo, e as outras chaves aparecem com o padrão
- Teste: `tests/app/dsl-io.test.js`, `e2e/20-import-export.spec.js`

#### Scenario: Enquanto se digita
- **WHEN** o usuário apaga uma chave no YAML e continua digitando
- **THEN** o texto não muda sob o cursor
- Teste: `e2e/10-structured-config.spec.js`

### Requirement: Padrão na configuração, exceção na descrição
Um atributo de desenho que a descrição pode sobrescrever SHALL ter o padrão escrito na configuração. A exceção de um nó ou de uma aresta fica na descrição, e vale o mais específico.

Fonte: autor, 2026-12-26.

#### Scenario: Seletor da tela
- **WHEN** o usuário troca o modo de roteamento no seletor
- **THEN** `router.mode` muda na configuração
- Teste: `e2e/08-persistence.spec.js`

#### Scenario: Exceção sobrevive ao padrão
- **WHEN** uma aresta declara `mode: curved` e o usuário troca `router.mode`
- **THEN** só as outras arestas mudam
- Teste: `tests/routing/modes.test.js`

### Requirement: Força do cabo na configuração
A configuração SHALL trazer `live.tension`, com o padrão escrito, como as outras chaves. Ela é uma força relativa às outras do motor, e não um comprimento.

Fonte: autor, 2026-12-26 e 2026-12-27 (todo padrão explícito na config); a chave e o valor, proposta do agente aceita em 2026-12-29.

#### Scenario: Config nova
- **WHEN** o app abre sem configuração salva
- **THEN** o painel mostra `live.tension` com o seu padrão
- Teste: `tests/dsl/config.test.js`

#### Scenario: Valor negativo
- **WHEN** a configuração usa `tension: -1`
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/config.test.js`
