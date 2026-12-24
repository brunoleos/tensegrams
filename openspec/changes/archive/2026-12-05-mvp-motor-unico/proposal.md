# Proposal: MVP com um motor único, físico e vivo

## Why

Havia vários motores e dois roteamentos em experimento, sem objetivo fechado. O autor fixou o objetivo: fechar a engine num motor só e chegar a um MVP.

## What Changes

- Objetivo, critérios obrigatórios, modelo de arestas e ordem de trabalho do MVP.
- O v2 vira o único motor; saem `live` v1, `custom` e `off`.
- Arrasto com semântica nova: soltar devolve às forças; o gesto de fixar é explícito.
- Sai o código sem leitor.

## O que quebra

**BREAKING**: estado salvo com layout `custom` ou `off` abre no motor único; `snapAngles`, `anchors` e três chaves de `options.routing` viram atributo desconhecido; rótulo de aresta deixa de ser obstáculo.

## Impact

Registro histórico, já implementado. O que vale hoje está em `openspec/specs/`.
