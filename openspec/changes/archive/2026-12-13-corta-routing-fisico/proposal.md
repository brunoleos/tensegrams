# Proposal: Corte do routing físico antigo

## Why

O MVP fixou o roteamento algébrico com desvio A*; o motor antigo custava manutenção sem ser usado.

## What Changes

- Sai `src/routing/physics/` e o que só ele usava.

## O que quebra

**BREAKING**: `options.routing`, `snap`, `snapGroups`, `edgeLayers`, `style` e `endpoints` deixam de existir.

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
