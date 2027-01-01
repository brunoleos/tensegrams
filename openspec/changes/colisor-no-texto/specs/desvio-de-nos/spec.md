# desvio-de-nos Specification

## ADDED Requirements

### Requirement: Ninguém corre sobre a parede de um container
A parede de um container aberto SHALL contar como mais uma linha: em `manhattan`, uma aresta que passa junto dela guarda a distância que guardaria de outra linha, ou menos onde não cabe, e MUST NOT correr em cima dela. Atravessá-la é livre.

Fonte: autor, 2027-01-01 («fica sobre a linha do container, ficando ilegível»); a parede como mais uma linha, proposta do agente, a confirmar.

#### Scenario: Aresta rente à parede
- **WHEN** a rota mais curta de uma aresta acompanha a parede de um container em que ela entra
- **THEN** a aresta fica ao lado da parede, e não em cima dela
- Teste: `tests/routing/lanes.test.js`, `tests/bench/dsl-pares.test.js`

#### Scenario: Aresta que só atravessa
- **WHEN** uma aresta cruza a parede para entrar num container
- **THEN** ela não muda de lugar por causa da parede
- Teste: `tests/routing/lanes.test.js`
