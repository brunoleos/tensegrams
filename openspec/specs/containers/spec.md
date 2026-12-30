# containers Specification

## Purpose

Tratar cada container como um subdiagrama com escala própria, que não perturba o que está fora dele.

## Requirements

### Requirement: Container nasce da referência dos membros
Um nó SHALL virar container quando outro o cita em `parent:`. Containers aninham, cada nó pertence a no máximo um, e não há aninhamento no texto.

Fonte: ADR-0002 e ADR-0004; especificação aprovada em 2026-12-07.

#### Scenario: Nó citado como `parent`
- **WHEN** `b` declara `parent: a`
- **THEN** `a` é desenhado como container de `b`
- Teste: `tests/dsl/unified-model.test.js`, `tests/dsl/ir.test.js`

#### Scenario: `parent` que não existe ou em ciclo
- **WHEN** `parent` cita um nó inexistente, ou dois nós se citam
- **THEN** sai um aviso e a pertinência inválida não vale
- Teste: `tests/dsl/ir.test.js`

### Requirement: Título do container
Um container SHALL mostrar o `label`; sem ele, o id.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Container sem `label`
- **WHEN** o container não declara `label`
- **THEN** o título é o id
- Teste: `e2e/11-unified-model.spec.js`, `tests/dsl/unified-model.test.js`

### Requirement: Tamanho do container
O container automático SHALL ter o tamanho que o conteúdo pede em escala natural, com cabeçalho e folga. Com `size` declarado, ele mantém esse tamanho, e o conteúdo se ajusta.

Fonte: autor, 2026-12-24.

#### Scenario: Mais filhos diretos
- **WHEN** um container automático ganha um filho direto
- **THEN** ele cresce até o conteúdo caber em tamanho natural
- Teste: `tests/layout/nested.test.js`

#### Scenario: Tamanho declarado
- **WHEN** o container declara `size`
- **THEN** ele mantém esse tamanho, seja qual for o conteúdo
- Teste: `tests/layout/nested.test.js`

### Requirement: Conteúdo enquadrado no interior
O conteúdo SHALL ficar dentro do interior do container (contorno menos cabeçalho e folga), centrado. Só num container com `size` declarado ele é reduzido, por um fator de no máximo 1, e as escalas compõem de um nível para o outro.

Fonte: autor, 2026-12-12 e 2026-12-24.

#### Scenario: Conteúdo maior que o interior
- **WHEN** os filhos não cabem no `size` declarado
- **THEN** o conteúdo é reduzido até caber
- Teste: `tests/layout/nested.test.js`, `e2e/25-nested-scale.spec.js`

#### Scenario: Conteúdo pequeno
- **WHEN** os filhos cabem com sobra
- **THEN** o conteúdo não é ampliado
- Teste: `tests/layout/nested.test.js`

#### Scenario: Dois níveis
- **WHEN** há um container com `size` dentro de outro
- **THEN** o tamanho desenhado do neto é o local vezes o produto das duas escalas
- Teste: `tests/layout/nested.test.js`

### Requirement: O que acontece dentro não move fora
Editar ou arrastar dentro de um container SHALL mover o que está fora só quando o tamanho da caixa muda. Durante o arrasto a caixa não muda; ela se ajusta ao soltar.

Fonte: autor, 2026-12-24 (revê a regra de 2026-12-12).

#### Scenario: Arrastar um filho
- **WHEN** o usuário arrasta um nó dentro de um container
- **THEN** nem o container nem os nós de fora se movem até ele soltar
- Teste: `tests/layout/nested.test.js`, `e2e/25-nested-scale.spec.js`

#### Scenario: Acrescentar um filho
- **WHEN** um container de tamanho declarado ganha um filho
- **THEN** nada muda no diagrama de cima
- Teste: `tests/layout/nested.test.js`

### Requirement: O container é um corpo no diagrama de cima
O container SHALL se comportar como um nó no diagrama de cima: não se sobrepõe aos outros, aceita região rígida e ordem, e se move levando o conteúdo.

Fonte: especificação aprovada em 2026-12-07; autor, 2026-12-12.

#### Scenario: Container numa região
- **WHEN** um container com filhos entra numa região rígida ou ordenada
- **THEN** a regra vale para ele, sem aviso
- Teste: `tests/layout/nested.test.js`, `tests/dsl/regions-ir.test.js`

### Requirement: Recolher e expandir
O usuário SHALL poder recolher um container: ele vira um nó do tamanho que o título pede, os membros somem, as arestas deles passam a terminar nele, seja qual for `onHidden`, e os vizinhos ocupam o espaço. Expandir desfaz.

Fonte: autor, 2026-12-24.

#### Scenario: Tocar no cabeçalho
- **WHEN** o usuário toca na barra superior do container
- **THEN** o conteúdo recolhe ou expande
- Teste: `e2e/12-container-collapse.spec.js`

#### Scenario: Arestas de membros recolhidos
- **WHEN** um container com membros ligados para fora é recolhido
- **THEN** as arestas terminam no container, as internas somem, e os laços dos nós de fora ficam
- Teste: `tests/layout/collapse-filter.test.js`

#### Scenario: Recarregar a página
- **WHEN** o usuário recarrega com um container recolhido
- **THEN** ele volta expandido
- Teste: `e2e/12-container-collapse.spec.js`

#### Scenario: Espaço liberado
- **WHEN** um container grande é recolhido
- **THEN** a caixa encolhe para um nó, e os vizinhos se aproximam
- Teste: `tests/layout/nested.test.js`

### Requirement: Entrar num container
O usuário SHALL poder entrar num container e ver só o que há nele, e voltar pelo caminho ou com Esc.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Toque duplo no corpo
- **WHEN** o usuário toca duas vezes no corpo do container
- **THEN** a cena passa a ser o conteúdo dele
- Teste: `e2e/06-interaction.spec.js`, `e2e/12-container-collapse.spec.js`

#### Scenario: Voltar
- **WHEN** o usuário usa o caminho no topo ou Esc
- **THEN** a cena volta ao nível de fora
- Teste: `e2e/06-interaction.spec.js`

### Requirement: Escala da aresta
Uma aresta SHALL ser desenhada na escala do subdiagrama que contém as duas pontas: traço, texto, cantos e folgas do desvio.

Fonte: autor, 2026-12-12.

#### Scenario: Aresta que sai do container
- **WHEN** uma aresta liga um nó de dentro a um de fora
- **THEN** ela é desenhada na escala de fora
- Teste: `tests/layout/nested.test.js`, `tests/renderer/edges.test.js`

### Requirement: Conteúdo nasce virado para os vizinhos
Ao nascer, o conteúdo de um container SHALL ser girado ou espelhado, como um todo, para cada filho ficar do lado dos vizinhos que tem fora. Numa edição, ele MUST NOT ser virado de novo.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Primeiro desenho
- **WHEN** um filho é ligado a um nó de fora
- **THEN** ele nasce do lado desse nó
- Teste: `tests/layout/nested.test.js`, `tests/layout/stress-seed.test.js`

#### Scenario: Edição
- **WHEN** a descrição é editada depois
- **THEN** o conteúdo fica como estava
- Teste: `tests/layout/nested.test.js`
