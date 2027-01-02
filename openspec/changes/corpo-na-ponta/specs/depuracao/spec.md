# depuracao — delta

## ADDED Requirements

### Requirement: O corpo da ponta se vê
A camada «Caixas» SHALL mostrar o corpo de cada ponta no lugar dela. A camada «Pontas» SHALL mostrar o `neck` e dizer para quais pontas alguém se afastou. Na camada «Espaços», a cota entre dois nós SHALL dizer quando o vão é o de uma ponta, e não a folga, e a linha que passa perto de uma ponta alheia SHALL mostrar a distância que guarda dela.

Fonte: autor, 2027-01-01 («Não esqueça de criar os elementos de debug visual»); em que camada fica cada marca, agente, aceito em 2027-01-02.

#### Scenario: Ponta com seta
- **WHEN** a camada «Caixas» está ligada
- **THEN** há um retângulo em volta de cada seta, com o pedaço de linha atrás dela
- Teste: `tests/renderer/debug.test.js`

#### Scenario: Ponta que pediu espaço
- **WHEN** dois nós se afastaram por causa de uma ponta
- **THEN** a marca dela diz isso em «Pontas», e a cota entre os dois nós também, em «Espaços»
- Teste: `tests/renderer/debug.test.js`

#### Scenario: Linha perto de uma ponta alheia
- **WHEN** a camada «Espaços» está ligada, e uma linha contorna a ponta de outra aresta
- **THEN** há um tracejado em volta da ponta, na distância que a linha guarda
- Teste: `tests/renderer/debug.test.js`

### Requirement: O colisor de cada trecho se vê
A camada «Caixas» SHALL mostrar o colisor de cada trecho, com uma cor para os horizontais e outra para os verticais, e o tamanho que um nó tinha antes de crescer pelas pontas. Na camada «Espaços», a cota entre dois corpos SHALL dizer quando o vão é o de um corredor de linhas.

Fonte: autor, 2027-01-01 (os colisores de trecho; «Garanta que existe debug para cada elemento de espaçamento»); cores e camadas, agente, aceito em 2027-01-02.

#### Scenario: Duas linhas lado a lado
- **WHEN** a camada «Caixas» está ligada, e duas linhas passam pelo mesmo corredor
- **THEN** há uma faixa em volta de cada trecho, e as faixas da mesma cor não se cobrem
- Teste: `tests/renderer/debug.test.js`

#### Scenario: Nó que cresceu
- **WHEN** um nó cresceu para as pontas caberem
- **THEN** um tracejado mostra o tamanho de antes
- Teste: `tests/renderer/debug.test.js`

#### Scenario: Corredor aberto
- **WHEN** dois nós se afastaram para as linhas passarem
- **THEN** a cota entre eles diz isso
- Teste: `tests/renderer/debug.test.js`
