# Proposal: Regiões e ordem unificam cinco mecanismos

## Why

Atrator central, forças por tag, coesão de container, `constraint` e `pin` descreviam a mesma coisa: um lugar que age sobre nós.

## What Changes

- Bloco `regions:` com zonas, âncora, efeito, intensidade e ordem.
- `region:` e `order:` no nó.

## O que quebra

**BREAKING**: saem `pin`, `constraint`, `attractTo` e `repelFrom`.

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
