# Proposal: P8 de verdade: comprimento cita uma referência

## Why

O autor apontou que um número solto num comprimento é pixel com outro nome.

## What Changes

- Todo comprimento cita `line`, o tamanho de um elemento ou uma variável que cite um deles; vale para a DSL e a config.
- A conta é conferida por dimensão.
- Um checador varre toda DSL do repositório.

## O que quebra

**BREAKING**: número solto num comprimento avisa e vale o padrão; saem todos os avisos de migração.

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
