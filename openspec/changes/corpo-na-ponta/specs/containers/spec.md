# containers — delta

## ADDED Requirements

### Requirement: O container guarda o lugar da ponta
Quando o corpo de uma ponta não cabe entre um nó e a parede de um container automático em que ele está, o container SHALL crescer do lado em que a ponta está, e só o que falta além da folga interna. Vale também para as linhas que não cabem entre um nó e a parede, ou que dobram antes dela.

Fonte: autor, 2027-01-01 (o corpo da ponta); o container crescer só desse lado, e pelas linhas, agente, aceito em 2027-01-02.

#### Scenario: Aresta que sai do container
- **WHEN** um nó tem uma aresta que sai do container, e a seta é maior que a folga interna
- **THEN** o container cresce desse lado, e a seta fica toda dentro dele
- Teste: `tests/layout/room.test.js`

#### Scenario: Aresta entre um nó e o próprio container
- **WHEN** uma aresta liga um nó ao container em que ele está, e as duas pontas somam mais que a folga interna
- **THEN** o container cresce até as duas caberem entre o nó e a parede
- Teste: `tests/layout/room.test.js`
