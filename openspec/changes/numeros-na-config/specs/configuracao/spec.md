# configuracao Specification

## ADDED Requirements

### Requirement: Nenhum número fora da configuração
Todo número que decide o desenho SHALL ser uma chave da configuração, com o padrão escrito e um comentário. O código MUST NOT ter outro: o que sobra nele (arredondamento, geometria, medida da fonte, moldura do app) está numa lista, com o motivo.

Fonte: autor, 2026-12-31 («Nao deve haver nenhum numero magico fixo no codigo. Transporte tudo para a config»); o que fica fora, proposta do agente, a confirmar.

#### Scenario: Número novo no código
- **WHEN** alguém escreve no código um número que não está na lista
- **THEN** a suíte de testes falha, e diz o arquivo e a linha
- Teste: `tests/docs/numbers-guard.test.js`

#### Scenario: Chave mudada pelo usuário
- **WHEN** o usuário muda uma chave
- **THEN** quem desenha usa o valor dele, e nada cai no padrão por baixo
- Teste: `tests/dsl/config-used.test.js`

#### Scenario: Os extremos de cada chave
- **WHEN** uma chave está no menor ou no maior valor que o painel aceita
- **THEN** o desenho continua cumprindo todas as regras
- Teste: `tests/bench/dsl-limites-rota.test.js`, `tests/bench/dsl-limites-motor.test.js`

#### Scenario: Lista de números
- **WHEN** a configuração escreve `clearance: [0.9, 0.5]`
- **THEN** o desvio tenta essas frações da folga, nessa ordem
- Teste: `tests/dsl/config.test.js`

## MODIFIED Requirements

### Requirement: Toda chave à vista no painel
O painel SHALL mostrar todas as chaves, com o valor em uso, e permitir devolver cada uma ao padrão. Cada bloco traz o que ele é ao lado do nome, começa aberto e se recolhe com um toque.

Fonte: autor, 2026-12-27 (as configs explícitas); «voltar ao padrão» no lugar de remover, proposta do agente aceita em 2026-12-28; recolher um bloco, proposta do agente, a confirmar.

#### Scenario: Primeira vez
- **WHEN** o usuário abre a aba Config sem ter mudado nada
- **THEN** todas as chaves aparecem com o valor padrão
- Teste: `e2e/10-structured-config.spec.js`

#### Scenario: Voltar ao padrão
- **WHEN** o usuário toca em × numa chave mudada
- **THEN** ela volta ao valor padrão e continua na configuração
- Teste: `e2e/10-structured-config.spec.js`

#### Scenario: Recolher um bloco
- **WHEN** o usuário recolhe um bloco e muda uma chave de outro
- **THEN** o bloco continua recolhido
- Teste: `e2e/10-structured-config.spec.js`
