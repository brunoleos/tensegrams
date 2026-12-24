# Proposal: Laço: aresta de um nó para ele mesmo

## Why

O laço era permitido desde 2026-12-07, mas não era desenhado.

## What Changes

- Roteamento próprio, por fora de um canto do nó.

## O que quebra

Nada: `[a, a]` passa a ser desenhado.

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
