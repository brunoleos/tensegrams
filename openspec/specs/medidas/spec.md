# medidas Specification

## Purpose

Escrever tamanhos, folgas e deslocamentos como proporções de outros tamanhos, com contas conferidas por dimensão.

## Requirements

### Requirement: Comprimento cita uma referência
Todo comprimento SHALL citar `line`, `id.width`, `id.height` ou uma variável. `line` é a altura de uma linha de texto e vale 16 bordas; essa proporção é fixa. A conta é conferida por dimensão: soma, subtração, `min` e `max` só juntam grandezas iguais, e o resultado MUST ser um comprimento.

Fonte: autor, 2026-12-13.

#### Scenario: Conta que mistura dimensões
- **WHEN** um comprimento é escrito `2 * line + 4`
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/measures.test.js`, `tests/dsl/expr.test.js`

#### Scenario: Área no lugar de comprimento
- **WHEN** um tamanho é escrito `line * line`
- **THEN** sai um aviso e a dimensão fica automática
- Teste: `tests/dsl/measures.test.js`

#### Scenario: Zero
- **WHEN** uma folga ou um deslocamento é escrito `0`
- **THEN** o zero vale sem referência e sem aviso; em `size`, que precisa ser maior que zero, sai um aviso
- Teste: `tests/dsl/expr.test.js`, `tests/dsl/measures.test.js`

### Requirement: Espessura é contada em bordas
`border` no nó e `thickness` na aresta SHALL ser números puros, em que `1` é a borda mais fina, e mudar a espessura desenhada.

Fonte: autor, 2026-12-12.

#### Scenario: Borda e traço declarados
- **WHEN** um nó declara `border: 3` e uma aresta `thickness: 4`
- **THEN** a borda e o traço são desenhados com essas espessuras
- Teste: `e2e/24-measures.spec.js`, `tests/renderer/nodes.test.js`, `tests/renderer/edges.test.js`

#### Scenario: Espessura com `line`
- **WHEN** uma espessura cita `line`
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/measures.test.js`

### Requirement: Variáveis
O bloco `vars:` SHALL dar nome a comprimentos ou coeficientes. Uma variável pode citar `line` e outras variáveis, em qualquer ordem, e MUST NOT citar o tamanho de um nó.

Fonte: autor, 2026-12-12.

#### Scenario: Variável que cita outra declarada depois
- **WHEN** `vars:` define uma variável a partir de outra que vem abaixo
- **THEN** as duas valem
- Teste: `tests/dsl/measures.test.js`

#### Scenario: Ciclo ou nome inválido
- **WHEN** duas variáveis se citam, ou o nome é reservado ou inválido
- **THEN** sai um aviso
- Teste: `tests/dsl/measures.test.js`

### Requirement: Expressões
Uma medida SHALL aceitar `+ - * /`, parênteses, `min`, `max`, `line`, variáveis e o tamanho de outro nó.

Fonte: autor, 2026-12-12.

#### Scenario: Conta com precedência
- **WHEN** uma medida combina operações e parênteses
- **THEN** o valor segue a precedência usual
- Teste: `tests/dsl/expr.test.js`

#### Scenario: Expressão com erro
- **WHEN** há erro de sintaxe, nome inexistente ou divisão por zero
- **THEN** sai um aviso com a causa
- Teste: `tests/dsl/expr.test.js`

### Requirement: Tamanho automático pelo texto
Sem `size`, o nó SHALL ter o tamanho do texto mais a margem, nunca menor que o mínimo: 9 × 3 linhas no retângulo e 3 × 3 nas outras formas. No navegador o texto é medido com a fonte real.

Fonte: autor, 2026-12-12 e 2026-12-13.

#### Scenario: Rótulos curtos
- **WHEN** dois nós retangulares têm rótulos curtos
- **THEN** os dois ficam no tamanho mínimo, iguais
- Teste: `tests/dsl/text-metrics.test.js`, `e2e/24-measures.spec.js`

#### Scenario: Rótulo longo ou de várias linhas
- **WHEN** o rótulo não cabe no mínimo
- **THEN** o nó cresce até o texto caber
- Teste: `tests/dsl/text-metrics.test.js`, `e2e/24-measures.spec.js`

### Requirement: Tamanho declarado
`size: [largura, altura]` SHALL aceitar, em cada dimensão, uma expressão ou `auto`, inclusive o tamanho de outro nó, em cadeia e em qualquer ordem.

Fonte: autor, 2026-12-12.

#### Scenario: Referência a outro nó
- **WHEN** o tamanho de `b` cita `a.width`, e `a` é declarado depois
- **THEN** `b` tem o tamanho pedido em relação a `a`
- Teste: `tests/dsl/measures.test.js`, `e2e/24-measures.spec.js`

### Requirement: Todo tamanho é conhecido antes do posicionamento
O tamanho de um nó MUST NOT citar o do próprio container, o de um container automático nem fechar ciclo; nesses casos a dimensão SHALL ficar automática, com aviso. O tamanho do container automático sai do conteúdo dele.

Fonte: autor, 2026-12-12; container automático, proposta do agente aceita.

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

### Requirement: Erro de medida não derruba o diagrama
Uma medida inválida, em qualquer atributo, SHALL gerar aviso e deixar valer o padrão; o diagrama continua sendo desenhado.

Fonte: autor, 2026-12-12.

#### Scenario: Medida inválida
- **WHEN** um nó, uma região ou uma aresta traz uma medida inválida
- **THEN** sai um aviso, vale o padrão e o resto é desenhado; sem uma medida obrigatória da zona, a região é ignorada
- Teste: `tests/dsl/measures-ir.test.js`, `e2e/24-measures.spec.js`

### Requirement: Comprimentos da configuração
Os comprimentos da configuração SHALL ser escritos em `line`, e o painel estruturado SHALL editar só o coeficiente.

Fonte: autor, 2026-12-13.

#### Scenario: Editar no painel
- **WHEN** o usuário muda um comprimento no painel da configuração
- **THEN** o texto gravado é `n * line`
- Teste: `e2e/10-structured-config.spec.js`

#### Scenario: Outra referência na configuração
- **WHEN** um comprimento da configuração cita algo que não é `line`
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/config.test.js`
