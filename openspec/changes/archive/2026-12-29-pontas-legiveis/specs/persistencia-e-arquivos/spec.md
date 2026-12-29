# Spec Delta

## MODIFIED Requirements

### Requirement: Estado restaurado ao recarregar
Descrição, configuração, tema, aba, modo da Config, tamanho do editor, camadas desligadas e container aberto SHALL voltar ao recarregar. O modo de roteamento vai com a configuração. Recolhidos, seleção, fixações e depuração não voltam. As posições são recalculadas.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24; o modo na configuração, autor, 2026-12-27.

#### Scenario: Recarregar
- **WHEN** o usuário edita, troca o modo de roteamento e recarrega
- **THEN** voltam a descrição, a configuração com o modo escolhido, o tema e a aba
- Teste: `e2e/08-persistence.spec.js`, `tests/store.test.js`

#### Scenario: Configuração de antes deste change
- **WHEN** a configuração salva tem chaves que saíram
- **THEN** a descrição abre inteira, e a barra avisa quais chaves não valem mais
- Teste: `tests/store.test.js`, `tests/dsl/config.test.js`
