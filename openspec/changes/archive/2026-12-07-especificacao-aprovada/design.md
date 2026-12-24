# Design: Especificação aprovada; nada se sobrepõe por padrão

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Decisões que a especificação fixou

- **Sobreposição invertida:** por padrão nenhum nó se sobrepõe; camada de
  sobreposição libera entre seus membros. Peso por nó (0 a 1), com padrão na
  configuração; a divisão continua a do ADR-0021. **No código desde
  2026-12-07**; o critério 1 abaixo já vale nessa forma.
- **Região** unifica atrator central, forças por tag, coesão de container,
  `constraint` e `pin`, com o perfil da zona de força do ADR-0011 (rampa
  linear limitada do contorno externo ao interno).

### Estratégia, arrasto e laço

- **Estratégia** é configuração do motor único, não motor alternativo.
- Fixar pelo arrasto não altera a descrição. Laço (aresta de um nó para ele
  mesmo) é permitido.

### Eixos de estratégia do roteamento

| Eixo | Valores | Hoje |
|---|---|---|
| Reação nos nós | de 0 (passiva: não move nós) a 1 (mola: aproxima os nós ligados) | 0; mola opcional |
| Aresta × nó | a aresta contorna (rota calculada); ou ambos cedem (aresta é corpo e empurra nós) | contorna |
| Aresta × aresta | ignora; ou separa (não se sobrepõem) | as pontas separam (colisor, V6); o resto ignora |
| Cálculo | algébrico (rota recalculada a cada passo); ou dinâmico (a aresta tem pontos que se movem por forças) | algébrico |
| Ângulos | livres; ou lista de orientações | livres |
| Ancoragem | automática; por lado; por ponto | automática |

"Passiva ou repelir ativamente os nós" (G10) é o eixo Aresta × nó;
"algébrica ou dinâmica" é o eixo Cálculo. Os dois andam juntos na prática:
empurrar nós exige aresta dinâmica (a hipótese C de DECISOES, marcada para
depois do MVP).

### Cobertura de tipos de diagrama

"Atender a todos os casos de uso de diagramas" não é alcançável por um
posicionador automático por forças: há famílias de diagrama cuja essência é
ordem ou grade, não proximidade. A tabela diz o que cada família exige.

| Família | Precisa de | Situação |
|---|---|---|
| Grafo geral, fluxograma, rede | nós, arestas, S1, V2 | coberto |
| Arquitetura, C4, componentes | containers aninhados, recolher | coberto |
| Entidade-relacionamento | pé de galinha, texto na aresta | coberto; atributos dentro da entidade exigem texto em compartimentos |
| Classes UML | terminais, texto em compartimentos | parcial (compartimentos) |
| Máquina de estados | laço (A7), formas (N2) | com laço e formas |
| Mapa mental, radial | região em anel ou ponto (seção 6) | com regiões |
| Raias (swimlane), BPMN | containers em faixa, ordem dos passos ATRAVÉS das raias | não coberto: a região não atravessa subdiagramas (pertinência, 6.1), e cada raia tem escala própria (P10) |
| Árvore, organograma, camadas | uma região reta por nível, ordenável (6.5) | com regiões e ordem |
| Conjuntos (Venn, Euler) | camada de sobreposição (S3), nó em mais de um conjunto | parcial (C6 impede) |
| Sequência | linhas de vida, mensagens ordenadas no tempo, terminal em ponto da linha | com ordem (6.5); falta ancoragem por ponto |
| Linha do tempo, Gantt | posição proporcional a um dado | ordem sim (6.5); proporção ao dado, não coberto |
| Tabela, matriz, grade | alinhamento em linhas e colunas | com regiões retas rígidas por linha e coluna |

Primitivas que ainda faltam depois desta especificação: formas desenhadas
(N2) e texto em compartimentos; ancoragem por ponto; pertinência a mais de
um conjunto (C6); posição proporcional a um dado.

### Inconsistências encontradas e propostas

G6 diz: nós não se sobrepõem, salvo dentro de uma camada de sobreposição.
O código faz o contrário: dois nós só se separam se declararem uma
`nodeLayers` em comum; sem isso, sobrepõem-se livremente (os exemplos
funcionam porque todos declaram a mesma layer). O critério 1 do MVP herdou a
forma antiga ("nós que compartilham layer"). **Proposta:** vale G6 (S1 a
S4), em corte seco (ADR-0008). Consequência: o peso por layer do ADR-0021
perde o lugar onde é declarado (S5). **Resolvido em 2026-12-07:** S1 a S5 no
código; `nodeLayers` vira aviso com a migração.

### 11.2 "Estratégias configuráveis" × "um motor só" (G4 × DECISOES)

G4 pede estratégias configuráveis de posicionador; em 2026-12-05 decidiu-se
ter um motor só e apagar os outros. O próprio G4 exige iterações visíveis em
tempo real, o que exclui posicionadores de um passo só. **Proposta:**
estratégia é configuração do motor único (P4), não motor alternativo.

### 11.3 Restrição × região × container (G5, G7, G9)

Os três descrevem "um lugar que age sobre nós", com nomes e mecanismos
diferentes, e o código tem cinco mecanismos para isso. **Proposta:** um
conceito, a região (seção 6); restrição é região rígida; container é região
desenhada de zona derivada. Mantém o ADR-0002 (container é nó com membros).

### 11.4 "Nós são elementos visíveis" × containers e junções (G2 × G9)

G9 chama container de região; G2 chama nó de elemento visível. **Proposta:**
container é os dois (C1). Nó invisível (junção de três arestas) fica fora
por ora; A1 proíbe aresta presa a aresta, então junções exigiriam esse nó.

### 11.5 Roteamento em estudo × critério obrigatório (G10 × MVP)

G10 deixa o roteamento em aberto; o critério 4 do MVP exige que arestas
desviem de nós. **Proposta:** as regras V1 a V5 valem em qualquer
estratégia; o estudo acontece nos eixos de 8.2.

### 11.6 Regras sem ordem entre si (G5, G6, G7)

Fixar, confinar, não sobrepor e atrair podem pedir coisas opostas, e os
requisitos não dizem quem vence. **Proposta:** a precedência da seção 9.

### 11.7 Declarado e não desenhado (G2, G3)

Forma do nó e espessura da aresta são aceitas na descrição e ignoradas no
desenho. São lacunas de implementação, não de requisito (seção 12).

### 11.8 "Todos os casos de uso" (pedido × G1, G4)

Ver seção 10: sem ordem e alinhamento relativos, três famílias ficam fora.

### 11.9 Posições escolhidas pelo usuário não entram na descrição (G1 × P6)

Fixar um nó pelo arrasto vale só na sessão; a descrição não muda. Decidido
(13.6): fica assim. A descrição é a fonte; o arrasto é ajuste de sessão.
Desde 2026-12-12 (P7) é a única forma de fixar num lugar do plano: a
descrição só fixa em relação a outro elemento.

### Distância até o código, em 2026-12-15

| Regra | O que falta |
|---|---|
| S6 | ordem de desenho |
| V4 | desvio ao vivo em diagramas grandes |
| V5 | texto de aresta com colisor, deslizando sobre a aresta |

S1 a S5 entraram em 2026-12-07. O resto é posterior ao MVP.

### Decisões do autor em 2026-12-07

1. **Sobreposição (11.1):** inversão do padrão confirmada (S1 a S4). Peso
   por nó, configurável, com padrão na configuração (S5).
2. **Perfil da região (R1):** o da zona de força do ADR-0011: rampa linear
   do contorno externo (força zero) ao interno (força plena), limitada.
3. **Restrição como região rígida (11.3):** unificar.
4. **Estratégia (11.2):** configuração do motor único.
5. **Ordem:** propriedade do nó dentro de uma região ordenável (6.5).
6. **Posições do usuário (11.9):** fixar pelo arrasto não altera a
   descrição.
7. **Laço (A7):** permitido.
