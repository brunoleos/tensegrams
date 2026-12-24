# Design: legível primeiro

## Context

Hoje a separação entre corpos é uma força, e a região rígida e a ordem são correções aplicadas depois dela a cada passo. Por isso a regra declarada sempre vence. O tamanho do container automático sai do número de filhos, antes do layout, e o conteúdo é reduzido para caber.

Medido em 2026-12-24, na versão `2927cda`:

| Cena | Folga 0,75 | Folga 1,5 |
| :--- | :--- | :--- |
| Escala do conteúdo com 6 filhos | 0,75 | 0,59 |
| Escala do conteúdo com 20 filhos | 0,89 | 0,69 |
| Cinco estados com oito textos como corpos, na caixa automática de hoje | 0,73 | 0,53 |

## Goals / Non-Goals

**Goals:** nenhum nó ou texto coberto, com o motor ainda parando sozinho.

**Non-Goals:** separar arestas entre si e garantir caminho para toda aresta, que vão ao concurso de roteamento; mudar a linguagem.

## Decisions

### O texto é um corpo do motor, não um nó da descrição
Ele nasce entre os dois nós, colide como um nó e é mantido entre eles por uma regra. A rota da aresta passa por ele. O teste em 2026-12-24 imitou isso com nós pequenos: solto, o texto ia parar longe da sua ligação; mantido entre os dois, o fluxograma saiu bom. Alternativas rejeitadas pelo autor: deslizar sobre a rota, quebrar em linhas, ficar ao lado, aceitar coberto.

### Não sobrepor passa a ser a última correção do passo
Para vencer ordem e região rígida, a separação precisa ser aplicada depois delas, e não só como força. É a parte de maior risco: a revisão achou combinações de regras rígidas em que a cena foge milhares de unidades. Cada etapa mede se o motor para e quanto a cena se desloca.

### O tamanho do container vem de dentro para fora
O nível de dentro assenta primeiro, do zero, e dá o tamanho da caixa ao nível de cima. Numa edição, a caixa só muda quando o conteúdo assenta, e durante o arrasto fica congelada. Alternativa rejeitada pelo autor: crescer até um limite e depois encolher.

## Risks / Trade-offs

- [O motor não para, ou a cena foge] → etapas separadas, cada uma com a bancada antes e depois; se a precedência nova não assentar, para e volta ao autor.
- [Editar dentro move o que está fora] → aceito pelo autor; só a mudança de tamanho da caixa atravessa.
- [Diagramas mais espaçados] → a coleção de prova mostra se o autor aceita.
- [Mais corpos no motor] → o alvo é 30 nós; medir o tempo por passo com texto em toda aresta.

## Open Questions

- Folga padrão de 1,5 linha: três cenas são pouco. A linha de base da coleção decide o número, sem mudar o plano.
