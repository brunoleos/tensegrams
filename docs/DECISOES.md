# Decisões do Tensegrams

Documento único de objetivo, escopo e decisões. Substitui o `.feat-memory/`
(removido em 2026-12-05). Os textos completos dos ADRs antigos, do Manifest
de features e das propostas continuam no histórico do git (commit `6c431cd` e
anteriores); o código ainda cita os ids `ADR-00NN` e "proposta 00NN", que se
resolvem pela tabela abaixo.

## Objetivo (2026-12-05)

Fechar a engine do Tensegrams num único motor físico e vivo (o v2:
`src/physics/` + `src/layout/compile-world.js`) e chegar a um MVP: escrevo YAML
e vejo um diagrama que se organiza sozinho, que posso arrastar e editar sem
bagunçar. Tudo antes disto foi experimento. Mudanças destrutivas são
permitidas; descarta-se código, não ideias: o que sai fica no git e aqui, como
rejeitado, com o motivo.

Especificação: [ESPECIFICACAO.md](ESPECIFICACAO.md), aprovada em 2026-12-07.
Baliza todo o desenvolvimento; a seção 12 dela diz o que falta implementar.
Decisões que ela fixou:

- **Sobreposição invertida:** por padrão nenhum nó se sobrepõe; camada de
  sobreposição libera entre seus membros. Peso por nó (0 a 1), com padrão na
  configuração; a divisão continua a do ADR-0021. **No código desde
  2026-12-07**; o critério 1 abaixo já vale nessa forma.
- **Região** unifica atrator central, forças por tag, coesão de container,
  `constraint` e `pin`, com o perfil da zona de força do ADR-0011 (rampa
  linear limitada do contorno externo ao interno).
- **Ordem** é propriedade do nó dentro de uma região ordenável; alinhar é
  região reta rígida. **No código desde 2026-12-09** (regiões e ordem
  juntas), com sintaxe `regions:` no topo + `region:`/`order:` no nó (região
  anônima inline permitida, para não exigir um nome só para fixar um nó);
  `pin`, `constraint`, `attractTo`, `repelFrom` saíram em corte seco.
  Bancada antes (508e95a) e depois: exemplos e syn:30/100 iguais dentro do
  ruído (0 sobreposições; syn:100 382→374 cruzamentos, Δ após edição
  9,3→9,9 px). O alcance do atrator central ficou em 2000 px: com 600 px a
  cena de 100 nós (raio maior que 600) ficava frouxa e inserir um nó a
  deslocava 166 px em vez de 31 px.
- **Sem posição absoluta (2026-12-12, premissa do autor).** Nada na
  descrição é coordenada do plano: toda região tem âncora (nó, container,
  camada, outra região, `members`) e `x`/`y` são deslocamentos (`scene`
  saiu em 2026-12-13, ver abaixo).
  Sem âncora, avisa e flutua com os membros. O ponto rígido deixou de fixar
  o nó no mundo; fixar num lugar é só estado de sessão (arrasto). O atrator
  central puxa para o centro da cena no início da sessão, parado até a
  próxima edição: tentei o centro acompanhando os corpos a cada passo e a
  cena inteira deslizava (forças sem reação: peso desigual na colisão,
  regra rígida presa a uma âncora); corrigir isso recentrando a cena a cada
  passo quebrava "o nó de peso maior não cede". Numa edição, o centro vem
  da sessão anterior (`live.sceneCenter`, estado de sessão como as
  sementes): recalculá-lo a cada edição somava uma deriva por edição
  (bancada: `ex:containers` 8 → 13,5 px, `ex:intro` 2,5 → 0,6; com o centro
  repassado voltam a 8,3 e 2,6). Bancada antes/depois (`9eeacd8` × esta
  mudança, `syn:100` × 5 seeds): 0 sobreposições, cruzamentos e deslocamento
  após edição iguais dentro do ruído (2,2–5,9 px nos dois). Conferido por
  `tests/layout/translation-invariance.test.js`.
- **Sem pixels (2026-12-12, premissa do autor).** Toda medida é um número
  na unidade do diagrama (`1` = a borda mais fina; `line` = uma linha de
  texto = 16) ou uma expressão com `vars:` e com o tamanho de outro nó
  (`a.width`). **Erro meu (2026-12-13):** implementei com a unidade valendo
  numericamente o que o "px" valia, "sem conversão" — o número solto
  continuou sendo pixel com outro nome, e não atende a premissa. A versão
  que vale está em "P8 de verdade" (abaixo). O nó sem `size` se ajusta ao
  texto, com mínimo de 9 × 3 linhas (rótulos curtos dão nós iguais). No
  navegador o texto é medido com a fonte real; fora dele (testes, bancada),
  por uma tabela fixa, para o resultado ser o mesmo em qualquer máquina. O
  tamanho de um nó não cita container com filhos nem fecha ciclo. A borda
  padrão passou de 1,5 para 1 (é a unidade); `border` e `thickness` são
  desenhados.
- **P8 de verdade (2026-12-13, decisão do autor; corte seco).** Um número
  solto num comprimento é pixel disfarçado. Todo comprimento cita `line`,
  `id.width`/`id.height` ou uma variável que cite um deles; o número só
  entra como coeficiente. A conta é conferida por dimensão (`2 * line + 4`
  avisa); espessura é número puro, em bordas; `0` vale em qualquer lugar.
  Vale também para a config (`nodePad: 0.75 * line`, `cornerRadius: 0.5 *
  line`, `centerReach: 125 * line`; o painel edita o coeficiente) e para as
  constantes do motor (mínimo do nó 9 × 3 linhas = 144 × 48, era 140 × 48;
  cabeçalho e folga de container 1,5 linha = 24, era 22 e 24). Saíram todos
  os avisos de migração (`nodeLayers`, `pin`, `constraint`, `attractTo`,
  `repelFrom`, `anchor: scene`, `snap`/`snapGroups`, `edgeLayers`, `style`,
  `endpoints`, `options.routing`, `collision.edgePad`): caem no aviso de
  chave desconhecida, ou em nada. O checador `tests/docs/p8-guard.test.js`
  varre toda DSL do repositório. Bancada antes/depois (`fe87bd7` × esta
  mudança, live): 0 sobreposições nos dois; cruzamentos `syn:30` 30 → 31,
  `syn:100` 442 → 427, `syn:300` 5935 → 6127; deslocamento após edição
  igual dentro do ruído (`syn:100` 2,5 → 1,5; `ex:containers` 4,5 → 4,6).
- **Escala aninhada (2026-12-12, decisão do autor; corte seco).** Um
  container com filhos é um subdiagrama: `src/layout/nested.js` roda o motor
  uma vez por nível, com os filhos diretos como corpos simples, e enquadra
  cada conteúdo dentro do contorno do container (fator ≤ 1, centrado). O
  container deixou de ser o envoltório dos filhos: tem o `size` declarado ou
  um automático que cresce com a raiz do número de filhos diretos. Saíram o
  corpo composto (`container-bodies.js`), a regra de cobertura, a coesão de
  container e a semente por hierarquia. Motivo do autor: cada subsistema é
  um diagrama com seu "100%" local. Consequências aceitas: (a) membros de
  dois containers sobrepostos podem ficar uns sobre os outros (S3a revista);
  (b) mudar o número de filhos de um container automático o redimensiona;
  (c) durante o arrasto de um filho o enquadramento do nível fica congelado
  e se reajusta ao soltar; (d) uma aresta que sai de um container é
  desenhada na escala de fora, maior que o nó de dentro. Regra rígida e
  ordem passaram a valer para containers (são corpos).
  **Custo medido (bancada, 5 sementes):** cada nível se arruma sem enxergar
  os outros, e os cruzamentos sobem nos sintéticos, onde as arestas ligam
  nós ao acaso através dos containers: syn:100, média 432 → 660. Virar a
  semente do conteúdo para os vizinhos de fora (`orientSeeds`, rotação ou
  espelho) recupera parte: 557 (+29% sobre antes); syn:30, 28 → 31;
  syn:300, 4781 → 5935; `ex:containers`, 1 → 0. Em troca: sobreposição
  segue 0, o deslocamento após edição cai (syn:100: 3,7 → 1,8 px em média)
  e o tempo cai ~8× (syn:100: 193 → 26 ms; syn:300: 1657 → 147 ms). O
  critério M2 fica registrado como piorado nos sintéticos; diagramas reais
  têm a maioria das arestas dentro do container.
- **Zoom sem porcentagem e detalhe de perto (2026-12-12, decisão do
  autor).** Sem "100%" global: o HUD mostra o lugar (caminho de containers
  que dominam a tela), "Ajustar" não passa do tamanho de leitura (antes
  ampliava até 2×) e inclui as regiões desenhadas; "Aa" leva ao tamanho de
  leitura do lugar; o limite de aproximação acompanha o subdiagrama mais
  fundo. O texto some ou aparece por elemento, pelo tamanho na tela. `detail`
  no nó é o conteúdo extra que só aparece de perto e não entra no tamanho.
  Ficou de fora: enquadrar a seleção; laço (A7) continua sem desenho.
- **Regra rígida com ação e reação (2026-12-12).** Achado ao montar um
  diagrama com todas as configurações: nós presos rigidamente a uma âncora
  e espremidos contra ela por um nó grande empurravam a âncora pela colisão
  e eram repostos de graça pela regra — a cena fugiu 6800 unidades em 480
  passos, e o atrator central (força limitada) não segurava. Agora a
  correção é repartida entre o nó e a âncora (ESPECIFICACAO R3b) e as
  constraints rodam em 6 passes por passo quando há mais de uma. Custo: a
  âncora de peso normal recua metade da correção (antes, nada); âncora com
  `weight: 1` mantém o comportamento antigo. Força de região (k numérico)
  segue sem reação: é limitada, e o atrator central a equilibra.
- **Estratégia** é configuração do motor único, não motor alternativo.
- Fixar pelo arrasto não altera a descrição. Laço (aresta de um nó para ele
  mesmo) é permitido.

### Critérios obrigatórios do MVP

Medidos na bancada (`bench/layout`) antes de escolher qualquer modo:

1. **Nós não se sobrepõem:** zero violações entre nós e containers, salvo
   os que compartilham camada de sobreposição; filhos sempre dentro do
   container.
2. **Menos cruzamentos de arestas:** quem reduz é a posição dos nós (a força
   das arestas aproxima nós ligados). Repelir arestas serve só para elas não
   se sobreporem: três protótipos mediram que repulsão não reduz cruzamentos.
3. **Estável ao editar:** editar o YAML mexe pouco no resto e a simulação para
   sozinha.
4. **Arestas desviam de nós**, mesmo com o diagrama em movimento.

### Modelo de arestas

| Eixo | Valores | No MVP |
|---|---|---|
| Reação nos nós | coeficiente de 0 (passiva) a 1 (mola plena), comprimento ideal por aresta | sim |
| Aresta × nó | ignora; aresta contorna (rota calculada); ambos cedem (corpos) | sim |
| Aresta × aresta | ignora; separa | sim |
| Estilo | reta, ortogonal, curva | sim |
| Cantos | vivo; arredondado com raio | sim |
| Ângulos | livre ou lista de orientações (mod 180°) | depois |
| Ancoragem | automática, lado, ponto | depois |

As três hipóteses viram pontos desse espaço e são medidas num bake-off:
**A** passiva (reação 0, aresta contorna), **B** puxa nós (reação > 0, aresta
contorna), **C** corpos (reação > 0, ambos cedem, arestas se separam). A C tem
prazo de uma semana de trabalho: se não assentar com o diagrama em movimento,
é rejeitada.

### Ordem de trabalho

1. v2 como único motor e padrão do app: fechar lacunas, novo arrasto, apagar
   `live` v1, `custom` e `off`, migrar o estado salvo.
2. Proteger a edição: avisos da DSL na tela; erro de YAML não apaga a cena.
3. Bake-off A/B/C.
4. MVP: integrar a vencedora; cortar o routing físico antigo e o que sobrar.
   Corte feito em 2026-12-13 (ver "Corte do routing físico antigo").

### Bake-off das arestas: A e B (2026-12-05)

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

### Arrasto

Arrastar e soltar devolve o nó às forças. Shift + arrasto (desktop) ou toque
longo antes de arrastar (celular) fixa o nó onde foi solto. Nó com `pin` na
DSL sempre volta ao pin.

### Perdas aceitas ao apagar o motor v1 (2026-12-05)

- Rótulos de aresta deixaram de ser obstáculos (o v1 os media no render e
  desviava waypoints deles); a caixa do rótulo saiu do overlay de debug.
- O desvio de arestas por waypoints simulados do v1 virou rota calculada (A*)
  a cada passo do motor.

Voltam, se voltarem, pelo modelo de arestas (bake-off).

### Limpeza de código morto (2026-12-05)

Saiu o que não tinha leitor no app (só testes, ou ninguém): na DSL,
`snapAngles` e `anchors` do nó e `options.routing.algebraic.{manhattanRebuild,
reanchorHubs}` e `options.routing.physics.aStarMidLoop` (hard cut: viram aviso
de atributo desconhecido); o caminho de waypoints do v1 em `obstacle-route`;
o termo integral da colisão (Ki; ver ADR-0011 abaixo); o registry de
contributors de `src/physics/`; campos do contrato do adapter sem leitor
(`src/layout/adapter.js` documenta o contrato real); `options`/`setOption` do
store. O routing físico antigo e o que só ele usa ficam (referência da
hipótese C).

### Corte do routing físico antigo (2026-12-13)

Saiu `src/routing/physics/` e o que só ele usava: `snap-endpoints`,
`snap-resolver`, `face-select` e `crossings` (cruzamentos entre arestas de
mesma `edgeLayer`); na colisão, os pares aresta × aresta. Na DSL,
`options.routing`, `snap`/`snapGroups` no nó e `edgeLayers`/`style`/
`endpoints` na aresta viram aviso de migração; na config, `routing` também.
Sem o motor antigo, as bandeiras `options.routing.algebraic` (que desligavam
o recorte de pontas em containers e o encaixe na face externa) não tinham
mais motivo: os dois passos valem sempre. Arestas não têm regra entre si.

Por quê: o MVP fixou o roteamento algébrico com desvio A*, e o motor antigo
custava manutenção sem ser usado. A hipótese C (arestas como corpos) pode
partir do histórico: o último commit com ele é `933567f`.

### Forma do nó (2026-12-13)

A forma (`shape`, ESPECIFICACAO N2) fica inscrita na caixa do nó e encosta
nos quatro lados dela: a caixa continua sendo o que o nó ocupa para
sobreposição e desvio (N4), então nada no motor nem no roteamento muda. Os
roteadores levam a ponta à caixa; um passo final (hoje
`routing/endpoints.js`, antes `shape-anchors.js`) a leva até o contorno, o que mantém a chegada
perpendicular no ortogonal e no curvo. O tamanho automático cresce a caixa
até o retângulo do texto caber dentro da forma (fator calculado por forma;
o círculo é quadrado). Polígono e estrela são regulares, com `sides`. Os
stubs antigos de `src/shapes/` (do routing físico, sem leitor) saíram.

### Zona polígono (2026-12-13)

`shape: polygon, points: [[x, y], …]`: os vértices são deslocamentos a partir
da âncora (P7) e aceitam medidas e variáveis. Dentro é o que a regra
par-ímpar diz (côncavo vale; um contorno que se cruza tem buracos). A regra
rígida de atrair leva o centro do nó para dentro, sem encolher a zona para o
nó inteiro caber: no círculo e no retângulo o encolhimento é exato e barato;
num polígono côncavo seria uma soma de Minkowski, que fica para quando um
diagrama pedir. O ponto de referência (para `anchor: { region }`) é a média
dos vértices.

### Aviso de regras em conflito; âncora `scene` parada (2026-12-13)

O aviso de conflito (ESPECIFICACAO R7, T4, seção 9) é lido depois que o
motor assenta (`layout/conflicts.js`), não previsto na descrição: o motor já
aplica as regras por precedência, e o que fica de fora é o que ele não
conseguiu cumprir, inclusive combinações que só aparecem com a geometria
(uma ordem contra uma região, dois nós fixados no mesmo lugar). Com o motor
andando quase toda regra está "a caminho", por isso só no repouso. Folga de
2 unidades.

A detecção expôs um defeito da âncora `scene`: ela era o centro de todos os
nós a cada passo, o que inclui o próprio nó que a regra posiciona, e
deslocamentos diferentes a partir dela se contradiziam (dois nós em x 0 e
x 300 da cena saíam a 600 um do outro; todo diagrama com `scene` avisaria).
Naquele dia `scene` passou a ser o centro da cena como nasceu na sessão, o
mesmo alvo parado do atrator central (R6a). Saiu no mesmo dia (abaixo).

### Endpoints com colisor (2026-12-15, decisão do autor; corte seco)

Cada ponta toca o contorno, chega dentro de um ângulo da normal (`angle`, 0
a 90 graus; 0 = rígida) e tem um colisor circular do tamanho da seta (cresce
com a espessura; `size` é coeficiente). O colisor colide com as outras
pontas e com os nós vizinhos, e a ponta só desliza pelo contorno do próprio
nó: as arestas continuam passivas. Perna fora do ângulo ganha um toco do
diâmetro do colisor. Cada roteador tem sua configuração: o reto desliza
antes de pôr toco; o curvo mexe no ponto de controle; o ortogonal tem
`mode: stub` (padrão, decisão do autor: toco quebrado na normal) e `rigid`.
Padrões em `router.endpoints` e `router.<roteador>.endpoints`; a aresta
sobrescreve por ponta em `start:`/`end:`, blocos que absorveram
`startStyle`/`endStyle` (opção (a) do autor). Saíram
`options.snapContainerAnchor`, `snap` na aresta e o passo
`snap-container-anchors`. Propostas minhas aceitas pelo autor: o toco tem o
diâmetro do colisor; sem lugar livre, as pontas se distribuem e a
sobreposição é aceita, sem aviso; precedência nó > ponta > texto.
Proposta minha, não confirmada: os dois deslizamentos (o do reto até caber
no ângulo e o dos colisores) entram no orçamento do desvio — durante o
movimento, se o quadro passa de ROUTE_BUDGET_MS, ficam para quando o motor
assenta; contato, ângulo e toco valem em todo quadro. Medido no syn:300: o
quadro cai de 228 ms para 3 ms (reto) e o passe completo assentado leva
~80 ms.

### Região pertence a um container (2026-12-15, decisão do autor; corte seco)

Uma região pertence a **um** container, declarado com `parent:` na região
(sem ele, à raiz); a escrita dentro do nó é do container do nó. Um nó
pertence a um container e pode ser restringido por várias regiões, todas do
seu container (a grade continua sendo linha ∩ coluna). Âncora e `targets`
valem dentro do container. Antes, uma região com membros em subdiagramas
diferentes virava uma cópia por subdiagrama, sem aviso: nas raias, a ordem
dos passos valia dentro de cada raia e ninguém sabia. Agora o membro de
outro container avisa e fica fora. Consequência aceita: raias com passos
ordenados através delas não são cobertas (fica para depois).

### Corte de `anchor: scene` (2026-12-13)

`anchor: scene` saiu, em corte seco (sem aviso de migração desde o corte
do P8: `scene` é só um id que não é nó, e cai no aviso genérico de âncora
que não é nó). O autor apontou que pontos `x`/`y` a partir da cena violam P7:
toda posição é relativa a OUTRO ELEMENTO, e o centro da cena não é um
elemento — deslocamentos a partir dele são coordenadas disfarçadas. A
âncora `scene` tinha sido proposta minha, não decisão do autor. "Fixo em
relação a outro nó" continua: `{ shape: point, x: 1.5 * a.width, anchor: a, k: rigid }`.

Duas consequências:
- Região sem elemento onde se apoiar neste desenho (members sem membros,
  camada vazia, nó escondido ou recolhido) não vale, em vez de cair no
  centro da cena.
- Dentro de um container, a âncora no próprio container vale: o subdiagrama
  é o container, e o centro dele é o centro parado do nível (o mesmo do
  atrator central daquele nível). Antes isso era escrito com `scene`.

O atrator central fica: é interno, não é descrição.

### Laço (2026-12-13)

O laço (`[a, a]`, ESPECIFICACAO A7) é roteado à parte (`routing/loops.js`),
depois do desvio: os roteadores e o A* não o veem, porque não há direção
entre um nó e ele mesmo, e o motor também não (cada nível já descartava
arestas com as duas pontas no mesmo corpo). Forma: sai pela face horizontal
e volta pela vertical, contornando um canto por fora; spline no reto e no
curvo, polilinha no ortogonal. As medidas são frações do menor lado do nó,
então o laço acompanha a escala do subdiagrama sem consultá-la. Ele não
reserva espaço no layout: o canto é escolhido entre os que não encostam em
outro nó, mas um nó pode chegar depois e encostar.

### Auditoria de testes por mutação (2026-12-05)

`scripts/mutate.mjs` (174 mutantes, sem dependência; uso no cabeçalho) achou
52 sobreviventes e dois bugs, ambos corrigidos:

- **Ortogonal atravessava o nó** (M4): o passe de perpendicularidade desfazia
  o desvio do A*. Agora a rota parte de stubs perpendiculares às faces e o
  passe saiu da `obstacle-route`; com obstáculo colado à face, desviar vence
  chegar perpendicular.
- **Container × folha com pesos iguais não dividia 50/50** (ADR-0021): a força
  composta era dividida entre os n descendentes (o container tinha massa n e
  absorvia 1/(n + 1)). Agora cada descendente recebe a força inteira.
  Bancada (ex: + syn:30 + syn:100, 3 seeds), antes → depois: 0 sobreposição e
  0 contenção nos dois; cruzamentos syn:100 1352 → 1241, syn:30 84 → 85;
  deslocamento após uma edição (Δ warm final, média) syn:100 4,4 → 6,5 px,
  syn:30 14,7 → 19,4 px; reaquecimento final ≤ 0,8 px. Aceito: a divisão
  certa é o requisito; a perda em M3 fica dentro das faixas medidas antes.

Mutação não é gate (custa ~15 min); rodar ao mexer no motor ou no routing.

### Regras de trabalho

- Direto na `main`, sem PR. Cada push publica o site: o gate do `AGENTS.md`
  (unit, E2E, revisão do diff, conferir o deploy) vale a cada push.
- Fase de POC: tudo é corte seco, e cada alteração começa por dizer ao
  autor o que vai quebrar, para ele aprovar (regras completas no
  `AGENTS.md`, "Fase de POC").
- A âncora `scene` (2026-12-12) e a equivalência unidade = px foram
  propostas minhas registradas como decisão; ambas contrariavam P7/P8.

## Decisões que continuam valendo

| Id antigo | Decisão |
|---|---|
| ADR-0002 | Dois conceitos: Node e Edge. Node com filhos renderiza como container (`hasChildren` derivado da topologia). |
| ADR-0003 | Arestas não direcionadas: `[a,b]` = `[b,a]`; a ordem só diz qual ponta é `start:` e qual é `end:`. |
| ADR-0004 | Hierarquia por referência (`parent:`), não por aninhamento. |
| ADR-0006 | Sem bundler: ES modules + importmap; `dist/` é só cópia. |
| ADR-0007 | DSL = o que o diagrama é; Config = ajuste fino do motor. |
| ADR-0008 | DSL e config em YAML; mudanças de formato por hard cut. |
| ADR-0021 | Peso do nó (`weight`, padrão `collision.weight`) = split por par: `fracX = 0,5 − (pesoX − pesoY)/2`; não é massa; fora de [0,1] grampeia com aviso. |
| proposta 0022 | Container com filhos é corpo composto: rect derivado dos descendentes, colide com peers, atrator-região; um par só colide direto se suas unidades sob o ancestral comum não compartilham layer. Aceita (implementada no R10). |
| proposta 0019 (parte) | 'end' por repouso cinético; warm start honra posições anteriores; nó novo no primeiro lugar livre perto dos vizinhos. |

## Decisões revistas pelo MVP

| Id antigo | Antes | Agora |
|---|---|---|
| ADR-0005 | Atrator central, arestas passivas, plugins | Já superseded pelo 0010/0013. |
| ADR-0009 | Routing físico opt-in, algébrico default | O routing físico antigo saiu em 2026-12-13; a referência para a hipótese C é o histórico (commit `933567f`). |
| ADR-0010 | Repulsão só entre corpos; atração só por atratores | Revisto: o v2 tem atrator central, atrator-região, forças por tag e a força das arestas (reação nos nós). |
| ADR-0011 | Zona de força por elemento, perfil linear, sem projeção | Pad global com perfil linear P (Kp 0,9, 2 sub-passos); "não sobrepor" é medido como critério 1. O termo integral (PI) saiu do código em 2026-12-05: o motor já o usava em 0 (mantinha ciclo-limite); `live.collisionKi` deixou de ter efeito. |
| ADR-0012 | Arestas como corpos é a identidade do projeto | Rebaixado a hipótese C do bake-off. |
| ADR-0013 | Plugins layout × router ortogonais | Um motor só; o estilo de aresta continua plugável. |
| ADR-0001 | agent-memory / feat-memory | Removido; este documento o substitui. |

## Propostas da avaliação de 2026-09-30

Fonte: `docs/audits/2026-09-30/`. 0021 virou a decisão acima; 0022 e parte de
0019, idem. **Rejeitadas:** 0014 (carta de pesquisa, H1–H4 e veredito antes de
qualquer default: o objetivo virou MVP), 0016 e 0017 (Fase 4 e contrato de
routing com estado: substituídos pelo bake-off), 0028 (escopo do feat-memory).
**Absorvidas na ordem de trabalho:** 0018 (remover routing físico, no passo 4),
0023 (flip do v2, no passo 1, sem esperar veredito), 0025 (borda robusta, no
passo 2). **Arquivadas para depois do MVP:** 0015, 0020, 0024, 0026, 0027.

## Funcionalidades entregues (antigo Manifest)

Critérios de aceite de cada uma em [REQUISITOS.md](REQUISITOS.md).

F-0001 DSL → diagrama ao vivo · F-0002 adapters de layout (vira motor único) ·
F-0003 estilos de aresta · F-0004 containers, colapso e drill-in · F-0005
collision layers e pesos · F-0006 filtro de camadas · F-0007 seleção e menu ·
F-0008 pan, zoom, culling e LOD · F-0009 arrasto (semântica nova acima) ·
F-0010 abas e destaque · F-0011 config estruturada · F-0012 temas · F-0013
persistência · F-0014 splitter · F-0015 importar/exportar YAML · F-0016 estilos
de ponta · F-0017 routing físico (removido em 2026-12-13) · F-0018 overlay de
debug e pacote · F-0019 layout mobile.
