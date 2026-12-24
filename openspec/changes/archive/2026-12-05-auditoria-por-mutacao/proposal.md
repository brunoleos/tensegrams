# Proposal: Auditoria dos testes por mutação

## Why

A suíte cobria muitas linhas, mas não se sabia se falhava quando o comportamento quebrava.

## What Changes

- `scripts/mutate.mjs` com 174 mutantes; 52 sobreviventes tratados.
- Dois bugs corrigidos: o ortogonal atravessava o nó; container × folha não dividia 50/50.

## O que quebra

Os números da bancada mudam com a divisão certa da separação (tabela no design).

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
