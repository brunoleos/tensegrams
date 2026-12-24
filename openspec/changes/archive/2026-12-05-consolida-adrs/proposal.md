# Proposal: Consolida os ADRs no fim do feat-memory

## Why

O autor pediu para o projeto deixar o feat-memory. As decisões dos ADRs e das propostas precisavam continuar localizáveis, porque o código cita os ids `ADR-00NN` e «proposta 00NN».

## What Changes

- Sai a pasta `.feat-memory/` (commit `c92336f`); o texto completo dos ADRs segue no git, no commit `6c431cd`.
- Ficam registradas as decisões que valem, as revistas e o destino de cada proposta da avaliação de 2026-09-30.

## O que quebra

Nada no produto. As skills `memory-*` e o agente `memory-debrief` deixam de existir.

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
