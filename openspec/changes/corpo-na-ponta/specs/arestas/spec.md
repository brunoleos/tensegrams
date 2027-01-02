# arestas — delta

## ADDED Requirements

### Requirement: Os nós abrem espaço para as linhas que não cabem
Quando os trechos de um corredor não cabem nele lado a lado, quem o aperta SHALL se afastar o que falta: nós, containers ou textos, só no eixo do corredor e enquanto estão de frente um para o outro, ou quase (`lanes.window`). O pedido vem da rota `manhattan`, e por isso MUST NOT depender do modo.

Fonte: autor, 2027-01-01 («Se as arestas tivessem colisores, isso poderia resolver»); quem se afasta, e em que eixo, agente, aceito em 2027-01-02.

#### Scenario: Corredor em que não cabem
- **WHEN** várias linhas passam entre dois nós, e o vão é menor que a soma das distâncias
- **THEN** os dois nós se afastam até elas caberem lado a lado, e a cena para
- Teste: `tests/layout/corridor.test.js`, `tests/routing/crowded.test.js`

#### Scenario: Nós longe um do outro
- **WHEN** uma linha passa à direita de um nó e, bem depois, à esquerda de outro
- **THEN** eles não se afastam por ela, que pode dobrar entre os dois
- Teste: `tests/routing/crowded.test.js`

#### Scenario: Corredor que ninguém usa mais
- **WHEN** as linhas mudam de caminho depois que o corredor foi aberto
- **THEN** ele se fecha quando outro é aberto, uma vez só
- Teste: `tests/layout/corridor.test.js`

## MODIFIED Requirements

### Requirement: Linhas no mesmo corredor se separam
Em `manhattan`, cada trecho SHALL ter um colisor: o horizontal afasta horizontais, e o vertical, verticais, à distância que o `endpoints.spacing` dá a duas pontas sem desenho. Ficam na ordem em que saem do corredor. O trecho da ponta não anda. Com `spacing: 0`, podem se sobrepor.

Fonte: autor, 2026-12-26 (o usuário escolhe) e 2027-01-01 («um colisor para segmento horizontal e outro para segmento vertical»); a distância, agente, aceito em 2027-01-02.

#### Scenario: Duas arestas no mesmo corredor
- **WHEN** duas arestas passam pelo mesmo vão, em que as duas cabem
- **THEN** correm paralelas, e não uma sobre a outra
- Teste: `tests/routing/lanes.test.js`

#### Scenario: Saídas para lados opostos
- **WHEN** duas arestas dividem um corredor e saem dele uma para cada lado
- **THEN** cada uma corre do lado para onde sai, e elas não se cruzam por causa da separação
- Teste: `tests/routing/lanes.test.js`

#### Scenario: Sobreposição permitida
- **WHEN** a configuração usa `endpoints: { spacing: 0 }`
- **THEN** as linhas ficam onde a rota as pôs
- Teste: `tests/routing/lanes.test.js`
