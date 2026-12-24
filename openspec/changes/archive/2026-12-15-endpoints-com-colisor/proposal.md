# Proposal: Pontas de aresta com colisor

## Why

Decisão do autor: a ponta toca o contorno perpendicularmente e tem um colisor circular.

## What Changes

- Ângulo de chegada, toco e deslizamento pelo contorno.
- Configuração comum, por roteador e por ponta.

## O que quebra

**BREAKING**: saem `options.snapContainerAnchor`, `snap` na aresta e `startStyle`/`endStyle` (agora `start:`/`end:`). Os cruzamentos sobem um pouco nos sintéticos.

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
