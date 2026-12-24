# Proposal: Nenhuma posição absoluta (P7)

## Why

Premissa do autor: nada na descrição é coordenada do plano.

## What Changes

- Toda região tem âncora; `x`, `y`, `from` e `to` são deslocamentos a partir dela.
- Fixar num lugar do plano passa a ser só estado de sessão.
- O atrator central puxa para o centro da própria cena.

## O que quebra

**BREAKING**: `x` e `y` de região deixam de ser coordenadas; o ponto rígido não fixa mais o nó no mundo.

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
