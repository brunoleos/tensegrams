# Proposal: Bake-off das arestas: passiva com semente por stress

## Why

Era preciso escolher, por medida, como as arestas se relacionam com os nós.

## What Changes

- Semente de cold start por stress como padrão.
- Arestas passivas que desviam de todo nó que não é ponta.
- Calor do reinício decidido por regra, não herdado.
- A hipótese C (arestas como corpos) fica para depois do MVP.

## O que quebra

O layout inicial de todo diagrama muda; os números da bancada passam a ser os da tabela.

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
