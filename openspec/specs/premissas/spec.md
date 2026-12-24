# premissas Specification

## Purpose

Garantir que a descrição de um diagrama só fale de relações entre elementos, nunca de coordenadas nem de pixels.

## Requirements

### Requirement: Nenhuma posição absoluta (P7)
Toda posição na descrição SHALL ser relativa a outro elemento (nó, container, camada de visão, região ou membros). O centro da cena, a origem do mundo e a tela não são elementos e MUST NOT servir de referência.

Fonte: autor, 2026-12-12 e 2026-12-13.

#### Scenario: Cena deslocada
- **WHEN** a cena inteira é deslocada por um vetor qualquer
- **THEN** o resultado é o mesmo diagrama, deslocado pelo mesmo vetor
- Teste: `tests/layout/translation-invariance.test.js`

#### Scenario: Âncora que não é elemento
- **WHEN** uma região declara `anchor: scene` ou outro nome que não é nó
- **THEN** sai um aviso e a região flutua com os próprios membros
- Teste: `tests/dsl/regions-ir.test.js`

### Requirement: Nenhuma dimensão em pixels (P8)
Todo comprimento, na descrição e na configuração, SHALL ser automático ou citar uma referência de tamanho; o número só entra como coeficiente dela. Um número solto num comprimento é um pixel com outro nome e MUST NOT ser aceito.

Fonte: autor, 2026-12-13.

#### Scenario: Número solto na descrição
- **WHEN** um `size` ou um `x` de região é escrito só com um número
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/measures.test.js`

#### Scenario: Número solto na configuração
- **WHEN** `collision.nodePad` é escrito só com um número
- **THEN** sai um aviso e vale o padrão
- Teste: `tests/dsl/config.test.js`, `e2e/09-overlap-and-context.spec.js`

### Requirement: Toda DSL do projeto respeita as premissas
Exemplos do app, documentos, specs, testes e comentários do código SHALL respeitar P7 e P8. Só o teste do próprio aviso pode violá-las, com a marca `p8: de propósito`.

Fonte: autor, 2026-12-13 (regra 5 da fase de POC).

#### Scenario: Exemplo com número solto
- **WHEN** uma DSL do repositório traz um comprimento em número solto sem a marca
- **THEN** a suíte de testes falha e diz o arquivo
- Teste: `tests/docs/p8-guard.test.js`

### Requirement: Posição e pixel só existem fora da descrição
Coordenadas e pixels SHALL aparecer só na saída exportada, no estado de sessão (arrasto, câmera, posições reaproveitadas) e na tela (zoom, área de toque). Os eixos horizontal e vertical são fixos, porque o texto é horizontal.

Fonte: especificação aprovada, revista pelo autor em 2026-12-12.

#### Scenario: Exportar o diagrama
- **WHEN** o usuário exporta o pacote com a imagem
- **THEN** as coordenadas da saída não voltam para a descrição
- Teste: sem teste
