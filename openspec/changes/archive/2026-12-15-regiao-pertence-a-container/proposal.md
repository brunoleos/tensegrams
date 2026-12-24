# Proposal: Região pertence a um container

## Why

Uma região com membros em subdiagramas diferentes virava uma cópia por subdiagrama, sem aviso.

## What Changes

- `parent:` na região; membro de outro container avisa e fica fora.

## O que quebra

**BREAKING**: região da raiz não alcança mais nós de dentro de um container. Raias com ordem através delas não são cobertas.

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
