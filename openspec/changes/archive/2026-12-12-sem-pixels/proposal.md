# Proposal: Nenhuma dimensão em pixels, primeira versão

## Why

Premissa do autor: nenhuma medida em pixels. **Esta versão não atendeu à premissa**; a que vale está em `2026-12-13-p8-de-verdade`.

## What Changes

- `vars:`, expressões, `line`, referência ao tamanho de outro nó e tamanho automático pelo texto.

## O que quebra

**BREAKING**: o nó sem `size` passa a se ajustar ao texto; a borda padrão vai de 1,5 para 1.

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
