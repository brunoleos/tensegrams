# Spec Delta

## Purpose

Responder, com diagramas reais, se dá para descrevê-los só com relações, sem coordenada nem pixel, e deixar um motor físico achar um bom arranjo.

## ADDED Requirements

### Requirement: Coleção fixa de diagramas reais
A coleção SHALL ter doze diagramas públicos, com o link do original: quatro fluxogramas, quatro arquiteturas e quatro máquinas de estados, de 8 a 30 nós. O autor aprova a lista antes da primeira tentativa de desenho, e um diagrama MUST NOT ser trocado depois de tentado.

Fonte: autor, 2026-12-24.

#### Scenario: Diagrama difícil
- **WHEN** um diagrama da coleção sai mal
- **THEN** ele continua na coleção e conta como reprovado
- Teste: sem teste

#### Scenario: Original registrado antes
- **WHEN** um diagrama entra na coleção
- **THEN** ficam gravados o link, os nós, as ligações e os textos do original, antes de existir uma descrição em DSL
- Teste: `tests/bench/prova.test.js`

### Requirement: Julga-se o primeiro desenho
Cada diagrama SHALL ser julgado como sai do zero, com a configuração padrão, no estilo ortogonal e sem arrasto.

Fonte: autor, 2026-12-24; configuração padrão e estilo ortogonal, proposta do agente aceita.

#### Scenario: Rodar a prova
- **WHEN** a prova roda sobre uma descrição
- **THEN** sai uma imagem do primeiro desenho assentado, com a versão do app
- Teste: sem teste

### Requirement: As máquinas barram o objetivo
Um diagrama MUST NOT ir ao autor se houver nó, texto ou seta encoberta, ou aresta sobre nó alheio. Texto que o zoom esconde por ser pequeno, trecho em comum entre arestas, cruzamentos e menor ângulo SHALL ser medidos e mostrados, sem barrar.

Fonte: autor, 2026-12-24; texto escondido pelo zoom não barra, autor, 2026-12-26; seta encoberta, proposta do agente, a confirmar.

#### Scenario: Texto encoberto
- **WHEN** o texto de uma aresta fica sob um nó
- **THEN** o diagrama é reprovado sem passar pelo autor, com o motivo
- Teste: `tests/bench/prova.test.js`

#### Scenario: Seta atrás do nó
- **WHEN** a seta de uma aresta corre rente ao nó e fica meio escondida por ele
- **THEN** o diagrama é reprovado sem passar pelo autor
- Teste: `tests/bench/prova.test.js`

#### Scenario: Nó sem texto
- **WHEN** o primeiro desenho esconde um texto por estar pequeno demais
- **THEN** a contagem aparece ao lado da imagem, e isso não reprova
- Teste: sem teste

#### Scenario: Arestas pela mesma linha
- **WHEN** duas arestas sem ponta em comum correm pela mesma linha
- **THEN** o tamanho do trecho aparece ao lado da imagem, e o autor decide
- Teste: `tests/bench/prova.test.js`

### Requirement: O autor dá o veredito
Só o autor SHALL aprovar um diagrama. O veredito fica gravado com a data, a versão, a imagem e o motivo.

Fonte: autor, 2026-12-24.

#### Scenario: Reprovação
- **WHEN** o autor reprova um diagrama que as máquinas deixaram passar
- **THEN** o motivo fica gravado com as palavras dele
- Teste: sem teste

### Requirement: O custo da descrição fica à vista
Uma descrição pode usar qualquer relação da linguagem. O resultado SHALL mostrar quantas relações ela tem além de nós, ligações, textos e containers, e quantos números foram escolhidos para acertar o desenho.

Fonte: autor, 2026-12-24; a contagem em duas partes, proposta do agente aceita.

#### Scenario: Fluxograma com ordem
- **WHEN** um fluxograma usa uma região ordenada com dez nós
- **THEN** o custo mostra uma região e dez posições na ordem
- Teste: `tests/bench/prova.test.js`

#### Scenario: Distância escolhida a olho
- **WHEN** uma região traz `x: 12 * line` só para afastar dois nós
- **THEN** o 12 conta como número escolhido
- Teste: `tests/bench/prova.test.js`

### Requirement: Placar por família
O MVP SHALL fechar quando cada família tiver ao menos três dos quatro diagramas aprovados. A família que não chegar lá depois do concurso de roteamento e de uma rodada de consertos recebe um «não» escrito, com o motivo, e isso também é resultado.

Fonte: autor, 2026-12-24.

#### Scenario: Família aprovada
- **WHEN** três dos quatro fluxogramas estão aprovados na mesma versão
- **THEN** a família conta como respondida com «sim»
- Teste: sem teste

#### Scenario: Família que não chega
- **WHEN** acaba a rodada de consertos com dois diagramas aprovados
- **THEN** o resultado da família é «não», com o que faltou à linguagem ou ao motor
- Teste: sem teste
