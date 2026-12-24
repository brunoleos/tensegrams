# Proposal: coleção de prova

## Why

O projeto é pesquisa (autor, 2026-12-24) e precisa de uma prova que possa dar «não». Hoje a bancada mede grafos sintéticos, e os exemplos do app foram feitos para ele: nada disso mostra se diagramas reais saem bons.

## What Changes

- Uma coleção fixa de doze diagramas públicos: quatro fluxogramas, quatro arquiteturas e quatro máquinas de estados.
- Um jeito de desenhar cada um do zero, barrar o que é objetivo, guardar a imagem e registrar o veredito do autor.
- O custo de cada descrição, contado e à vista.
- O placar que fecha o MVP, e o que conta como resposta negativa.

## O que quebra

- **DSL, configuração, exemplos e comportamento visível:** nada.
- **Bancada:** nenhum número muda. A coleção é uma medida nova, ao lado dela.
- **Testes:** nenhum sai. Entram os do script da prova.
- **Critérios do MVP:** os quatro de 2026-12-05 deixam de ser o critério de pronto. Viram o que as máquinas barram ou medem; quem fecha o MVP é o placar.

## Origem

| Item | Origem |
| :--- | :--- |
| Pesquisa; a pergunta; coleção real com veredito do autor; tudo vale, medindo o custo; só diagramas públicos; três de quatro por família; até 30 nós | autor, 2026-12-24 |
| Quatro por família; escolha antes de desenhar | proposta do agente, na pergunta que o autor respondeu |
| Contar o custo em relações e em números; julgar com a configuração padrão, no estilo ortogonal | proposta do agente, aceita em 2026-12-24 |

## Capabilities

### New Capabilities
- `prova`: como a pergunta da pesquisa é respondida: coleção, julgamento, custo e placar.

### Modified Capabilities

## Impact

`bench/prova/` (coleção, script e resultados) e `bench/layout/README.md`. Nada em `src/`.

## Aprovação

2026-12-24, autor: «sim», em resposta a «Posso começar pela coleção de prova, com essas duas propostas?» (contar o custo em relações e em números; julgar com a configuração padrão, no estilo ortogonal).
