# depuracao Specification

## Purpose

(Apoio, congelado em 2026-12-24.) Mostrar o que o motor vê e empacotar uma cena para investigar um problema.

## Requirements

### Requirement: Camada de depuração
A depuração SHALL acompanhar o zoom e o deslocamento, e ser desenhada na escala do container de cada elemento. Tem camadas, ligadas uma a uma: caixas, containers, regiões, pontas, rotas, textos, forças, conflitos e nomes. Cada camada de sobreposição tem uma cor própria. Ligar ou desligar MUST NOT mexer nos nós.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24; cobrir toda a DSL, autor, 2026-12-30; as camadas, proposta do agente aceita em 2026-12-30.

#### Scenario: Zoom com a camada ligada
- **WHEN** o usuário liga a depuração e muda o zoom
- **THEN** as marcas continuam sobre os elementos
- Teste: `e2e/15-debug-overlay.spec.js`

#### Scenario: Duas camadas
- **WHEN** dois nós têm camadas diferentes
- **THEN** as marcas têm cores diferentes
- Teste: `e2e/15-debug-overlay.spec.js`

#### Scenario: Ligar uma camada
- **WHEN** o usuário liga a depuração e escolhe «Pontas»
- **THEN** aparecem os contatos de cada nó, e nenhum nó se move
- Teste: `e2e/15-debug-overlay.spec.js`

#### Scenario: Dentro de um container reduzido
- **WHEN** um nó vive num container com `size` que reduz o conteúdo
- **THEN** a folga desenhada em volta dele é reduzida na mesma escala
- Teste: `tests/renderer/debug.test.js`

### Requirement: Pacote de depuração
O usuário SHALL poder exportar um pacote com a descrição, a configuração, os avisos e uma imagem da cena.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Exportar o pacote
- **WHEN** o usuário exporta o pacote
- **THEN** baixa um JSON com as entradas, os avisos da descrição e a imagem embutida
- Teste: `e2e/17-debug-export.spec.js`, `tests/app/debug-export.test.js`

### Requirement: Toda chave da descrição se vê
Toda chave que um nó, uma aresta ou uma região aceita SHALL ter efeito visível no desenho ou numa camada da depuração.

Fonte: autor, 2026-12-30 («muitas features ainda não possuem»); conferir por teste, proposta do agente aceita em 2026-12-30.

#### Scenario: Chave nova na linguagem
- **WHEN** uma chave entra na DSL sem aparecer no desenho nem numa camada
- **THEN** a suíte de testes falha e diz qual
- Teste: `tests/renderer/debug.test.js`

#### Scenario: Região sem `draw`
- **WHEN** uma região não declara `draw` e a camada «Regiões» está ligada
- **THEN** aparecem o núcleo, o alcance, a âncora e os nós que ela alcança
- Teste: `tests/renderer/debug.test.js`
