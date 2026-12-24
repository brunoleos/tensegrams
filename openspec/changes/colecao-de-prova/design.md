# Design: coleção de prova

## Context

Uma primeira rodada informal, em 2026-12-24, desenhou um exemplo inventado de cada família no app publicado (`2927cda`). O autor reprovou os três. As imagens e as descrições estão em `docs/audits/2026-12-24/familias/`.

| Família | O que reprovou | O que já se sabe |
| :--- | :--- | :--- |
| Fluxograma | corria de baixo para cima; setas e textos escondidos | com uma região ordenada, folga dobrada e o texto imitado como corpo entre os dois nós, ficou bom |
| Arquitetura | arestas sem relação na mesma linha | nenhum dos três estilos resolve; vai ao concurso de roteamento |
| Máquina de estados | textos cortados pelos nós | com o texto imitado como corpo, todos ficaram legíveis |

Nos três, nenhuma aresta passava sobre nó alheio e nenhum aviso saiu. Medida sozinha não basta, e por isso o veredito é do autor.

## Goals / Non-Goals

**Goals:** uma prova repetível, escolhida antes do resultado, que possa dar «não».

**Non-Goals:** comparar com outras ferramentas; medir grafos grandes, o que a bancada já faz.

## Decisions

### Tudo vale, medindo o custo
O autor preferiu não proibir região posta só para corrigir o desenho. O risco é provar que a linguagem consegue, e não que ela é boa. A contagem deixa isso à vista. Os números contam à parte porque são o que mais se parece com um pixel. Alternativa rejeitada: aceitar só relações com sentido no assunto.

### Só diagramas públicos
O repositório e o site são públicos. Alternativa rejeitada: um diagrama do autor por família, sem nomes internos.

### Três de quatro
Um caso difícil não impede a resposta. Alternativas rejeitadas: os doze, um prazo, ou nenhum placar.

## Risks / Trade-offs

- [Escolher, sem querer, diagramas fáceis] → o autor aprova a lista antes, e nenhum sai depois.
- [Ajustar o motor à coleção] → a bancada de grafos sintéticos continua rodando em toda mudança do motor.
- [O agente escreve as descrições e conhece o motor] → o original fica gravado antes da DSL, e o custo é contado.
