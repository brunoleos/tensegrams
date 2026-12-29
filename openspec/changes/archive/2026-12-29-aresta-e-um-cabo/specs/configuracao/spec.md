# Spec Delta

## ADDED Requirements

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
