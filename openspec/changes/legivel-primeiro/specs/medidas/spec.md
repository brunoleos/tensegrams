# Spec Delta

## MODIFIED Requirements

### Requirement: Todo tamanho é conhecido antes do posicionamento
O tamanho de um nó MUST NOT citar o do próprio container, o de um container automático nem fechar ciclo; nesses casos a dimensão SHALL ficar automática, com aviso. O tamanho do container automático sai do conteúdo dele.

Fonte: autor, 2026-12-12; container automático, proposta do agente a confirmar.

#### Scenario: Ciclo de tamanhos
- **WHEN** `a` cita `b` e `b` cita `a`
- **THEN** sai um aviso e a dimensão fica automática
- Teste: `tests/dsl/measures.test.js`

#### Scenario: Container citado de dentro
- **WHEN** um nó cita o tamanho do próprio container
- **THEN** sai um aviso e a dimensão fica automática
- Teste: `tests/dsl/measures.test.js`

#### Scenario: Container citado de fora
- **WHEN** um nó de fora cita o tamanho de um container
- **THEN** vale o `size` declarado dele; se o container é automático, sai um aviso e a dimensão fica automática
- Teste: `tests/dsl/measures.test.js`
