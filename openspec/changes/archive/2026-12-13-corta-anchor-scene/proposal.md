# Proposal: Corte de `anchor: scene`

## Why

O autor apontou que deslocamento a partir da cena é coordenada disfarçada. A âncora tinha sido proposta do agente, registrada como decisão por engano.

## What Changes

- `anchor: scene` deixa de existir.

## O que quebra

**BREAKING**: `anchor: scene` cai no aviso de âncora que não é nó.

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
