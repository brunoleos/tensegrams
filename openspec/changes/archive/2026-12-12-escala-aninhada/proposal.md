# Proposal: Container é um subdiagrama com escala própria

## Why

Decisão do autor: cada subsistema é um diagrama com o seu «100%» local.

## What Changes

- O motor roda uma vez por nível; o conteúdo é enquadrado no contorno do container.
- Saem o corpo composto, a regra de cobertura e a coesão de container.

## O que quebra

**BREAKING**: o container deixa de ser o envoltório dos filhos. Os cruzamentos sobem nos cenários sintéticos (aceito; medidas no design).

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
