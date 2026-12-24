# Proposal: Especificação aprovada; nada se sobrepõe por padrão

## Why

O código fazia o contrário do requisito do autor: dois nós só se separavam se declarassem uma camada em comum. A especificação organizou os 10 requisitos-guia e apontou as inconsistências.

## What Changes

- Especificação aprovada pelo autor, com sete decisões.
- Sobreposição invertida: ninguém se sobrepõe, salvo camada de sobreposição em comum.
- Peso por nó, com padrão na configuração.
- Estratégia é configuração do motor único.

## O que quebra

**BREAKING**: `nodeLayers` sai da DSL; entram `overlap` e `weight`.

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
