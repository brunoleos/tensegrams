# depuracao Specification

## ADDED Requirements

### Requirement: Todo espaçamento se vê
Toda chave da configuração que é uma distância entre elementos SHALL ter uma marca numa camada da depuração, e a marca muda com ela. A camada «Espaços» mede os vãos com cotas, em linhas de texto.

Fonte: autor, 2026-12-31 («Garanta que existe debug para cada elemento de espaçamento»); as marcas, proposta do agente, a confirmar.

#### Scenario: Chave nova de espaçamento
- **WHEN** um comprimento entra na configuração sem marca e sem dizer que não é distância
- **THEN** a suíte de testes falha e diz qual
- Teste: `tests/renderer/debug.test.js`

#### Scenario: Cota entre dois nós ligados
- **WHEN** a camada «Espaços» está ligada e dois nós ligados estão um diante do outro
- **THEN** uma cota mostra o vão entre eles, em linhas, e diz se ele é a folga
- Teste: `tests/renderer/debug.test.js`

#### Scenario: Linhas vizinhas
- **WHEN** duas linhas no mesmo corredor estão a menos da distância que pedem
- **THEN** uma cota mostra o vão entre elas
- Teste: `tests/renderer/debug.test.js`

#### Scenario: Linha que desvia
- **WHEN** uma linha contorna um nó
- **THEN** aparece em volta dele a folga que ela respeitou, com a fração da folga pedida
- Teste: `tests/renderer/debug.test.js`

## MODIFIED Requirements

### Requirement: Camada de depuração
A depuração SHALL acompanhar o zoom e o deslocamento, na escala do container de cada elemento, em camadas ligadas uma a uma: caixas, espaços, containers, regiões, pontas, rotas, textos, forças, conflitos e nomes. Cada camada de sobreposição tem uma cor própria. Ligar ou desligar MUST NOT mexer nos nós.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24; cobrir toda a DSL, autor, 2026-12-30; as camadas, proposta do agente aceita em 2026-12-30; os espaços, autor, 2026-12-31.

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
