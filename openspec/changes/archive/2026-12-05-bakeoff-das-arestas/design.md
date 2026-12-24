# Design: Bake-off das arestas: passiva com semente por stress

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Medidas e escolha do autor

Bancada, ex: + syn:30 + syn:100, 3 seeds (`bench/layout`):

| syn:100 | cruzamentos | pior deslocamento ao reabrir | sobreposições |
|---|---|---|---|
| A, passiva, semente em círculo | 697 | 6 px | 0 |
| B, mola forte (k 0,4, L 60) | 442 | 107 px | 1–2 |
| A + semente por stress | 399–451 | 19–35 px | 0 |
| A + stress + mola fraca | 339 | 32 px | 0 |

Decidido (sua escolha, 2026-12-05):
- **Semente de cold start por stress** (`src/layout/stress-seed.js`) é o
  padrão: reduz cruzamentos de 32% a 55% sem sobreposição. A reação das
  arestas nos nós (mola) fica opcional e desligada (`live.connectivitySpring`).
- **Arestas desviam de todos os nós** que não são suas pontas, por padrão
  (`collision.avoidNodes`); `overlap` na aresta libera os nós dessa camada. O A* ganhou
  bloqueio pré-calculado e obstáculos sob demanda (syn:100: 333 → 56 ms por
  roteamento completo); acima de 12 ms por quadro, o desvio é refeito quando
  o motor assenta.
- **Energia do reinício após editar (`live.warmKick`) de 0,05 para 0,01**:
  com a semente por stress, reabrir a mesma cena deslocava o syn:100 em até
  35 px; com 0,01, 5,7 px (deslocamento após uma edição: 12 → 4,4 px), sem
  mudar cruzamentos nem sobreposição.
- **Calor do reinício por regra, não herdado (2026-12-07,
  `src/layout/restart-alpha.js`)**: o motor para por repouso cinético com
  alpha às vezes alto (0,2), e o reinício herdava esse calor por acaso; ao
  acrescentar um nó isolado ao exemplo `containers`, o atrator central
  reacendia e o `db` andava 61 px. Agora: sessão em movimento passa o calor
  que tem; parada e nada saiu, reinicia fria (`warmKick`); parada e algum nó
  saiu (removido, escondido, recolhido), `live.reflowKick` (0,1), para os que
  sobram ocuparem o espaço (F-0006). Medido: acrescentar 61 → 4,4 px;
  esconder uma camada move os restantes ~31 px. A bancada usa a mesma regra.
- **Hipótese C (arestas como corpos) depois do MVP**, contra este MVP como
  linha de base.
