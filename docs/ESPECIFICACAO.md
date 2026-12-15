# Especificação do Tensegrams

**Estado: aprovada em 2026-12-07** (decisões da seção 13). Organiza os 10
requisitos-guia do autor, confere-os entre si e contra o que já foi decidido
([DECISOES.md](DECISOES.md)) e entregue ([REQUISITOS.md](REQUISITOS.md)).
Onde diverge do código, a seção 12 diz o que falta implementar; o código
continua sendo descrito por REQUISITOS até cada mudança entrar.

Marcas de cada regra:

- **[existe]** já é assim no código;
- **[parcial]** existe em parte (a seção 12 diz o que falta);
- **[muda]** contradiz o comportamento atual;
- **[novo]** não existe.

Entre parênteses, o requisito-guia de origem (G1 a G10).

## 1. Propósito e escopo (G1)

O Tensegrams é um sistema para **descrever** diagramas 2D em texto e
**posicionar** seus elementos automaticamente.

- E1. A descrição diz **o que** o diagrama é (elementos, relações, regras).
  Ela não tem coordenadas nem tamanhos absolutos: tudo é relativo (seção
  1.1). **[existe]** (posições desde 2026-12-12; tamanhos, P8, desde
  2026-12-13)
- E2. O posicionamento é automático, iterativo e visível: o diagrama se
  organiza na tela, para sozinho, e reage a edições e ao arrasto. **[existe]**
- E3. A mesma descrição, com a mesma configuração, produz sempre o mesmo
  diagrama. **[existe]**
- E4. Descrição (o que o diagrama é) e configuração (ajuste fino do
  posicionamento) são separadas; uma regra que muda o significado da cena
  pertence à descrição. **[existe]** (ADR-0007)

Fora do escopo: edição gráfica livre (desenhar à mão), animação como fim,
diagramas 3D, e layout por algoritmo não iterativo (ver 11.2).

### 1.1 Premissas de relatividade (2026-12-12)

Premissas fortes do autor: valem para toda a descrição e são conferidas por
teste, para poderem ser sempre garantidas.

- P7. **Nenhuma posição absoluta.** Nada na descrição é uma coordenada do
  plano. Toda posição é relativa a outro elemento: uma região tem sempre uma
  âncora (R6) e seus `x`, `y` são deslocamentos a partir dela. Conferência:
  deslocar a cena inteira por um vetor qualquer produz o mesmo diagrama,
  deslocado pelo mesmo vetor (`tests/layout/translation-invariance.test.js`).
  **[existe]** (2026-12-12; o atrator central puxa para o centro da própria
  cena, não para a origem do mundo)
- P8. **Nenhuma dimensão em pixels, nem disfarçada.** Um número solto num
  comprimento é um pixel com outro nome. Todo comprimento é automático (o nó
  se ajusta ao conteúdo) ou cita uma **referência de tamanho** — `line`, o
  tamanho de outro elemento (`a.width`) ou uma variável que cite um dos
  dois —, e o número só entra como coeficiente dela (seção 3.4). Vale para a
  descrição e para a config. A espessura é contada em bordas (`1` = a mais
  fina). O pixel só existe na tela: o zoom decide quantos pixels vale uma
  borda. **[existe]** (2026-12-13; conferido por
  `tests/docs/p8-guard.test.js` em toda DSL do repositório)
- P9. **O zoom não muda o layout.** As proporções entre os elementos são as
  mesmas em qualquer aproximação; o zoom é uma câmera. Ao afastar, só se
  omite ou substitui detalhe, **por elemento**, conforme o tamanho dele na
  tela (zoom × escala do subdiagrama): o rótulo da folha some abaixo de 0,4,
  o título do container só abaixo de 0,18, e o `detail` do nó (N6) aparece a
  partir de 2,5. **[existe]** (2026-12-12)
- P10. **Escala aninhada.** Um container com filhos é um subdiagrama com
  escala própria: no diagrama pai ele tem o tamanho que o pai decidir, com o
  conteúdo reduzido para caber; entrar nele reenquadra na escala dele. Editar
  dentro não move nada fora. **[existe]** (2026-12-12, seção 3.3)
- P11. **Zoom sem porcentagem.** Não há "100%" global: a navegação é por
  enquadramento (ver tudo, este container, esta seleção) e a interface mostra
  onde se está (`Sistema › Dados`). O enquadramento não amplia além do
  tamanho confortável de leitura. **[existe]** (2026-12-12)
  - O HUD mostra o **lugar**: o caminho de containers que contêm o centro
    da tela e ocupam ao menos 60% dela (largura ou altura); senão, `Tudo`.
  - **Ajustar** enquadra os nós e as regiões desenhadas de extensão finita,
    sem passar do tamanho de leitura (zoom × escala = 1).
  - **Tamanho de leitura** (`Aa`) põe o texto do lugar no tamanho natural:
    na cena inteira é o do diagrama de cima; dentro de um container, o
    "100%" local dele.
  - Dá para aproximar até 8 vezes o tamanho de leitura do subdiagrama mais
    fundo.
  - Com um elemento selecionado, **Ajustar** enquadra só ele, até o tamanho
    de leitura dele: num nó, o do subdiagrama em que ele vive; num
    container, o do conteúdo (2026-12-13).

Exceções, nenhuma na descrição: (a) **saída** — o SVG/PNG exportado e o
pacote de debug têm coordenadas, num referencial arbitrário; (b) **sessão** —
arrasto, fixar pelo arrasto, pan/zoom e as posições reaproveitadas entre
edições; (c) **direções** — `order: x`, reta horizontal: o texto é
horizontal, então os eixos são fixos; (d) **tela** — zoom, resolução do PNG,
área mínima de toque.

## 2. Vocabulário

"Camada" tem hoje três sentidos (colisão, visibilidade, e agora
sobreposição). Esta especificação usa um termo para cada coisa:

| Termo | Significado |
|---|---|
| **Nó** | Elemento com forma e texto opcional. |
| **Aresta** | Ligação entre dois nós. |
| **Container** | Nó que tem membros (outros nós). |
| **Grupo** | Rótulo que reúne nós e arestas, sem efeito próprio. Outras regras apontam para grupos. |
| **Camada de sobreposição** | Grupo cujos membros podem se sobrepor entre si. |
| **Visão** | Grupo usado para mostrar ou esconder elementos (o filtro de camadas atual). |
| **Região** | Lugar do plano que atrai, repele ou confina nós. |
| **Restrição** | Regra que o posicionador sempre cumpre (região rígida, fixar, ordem). |
| **Estratégia** | Conjunto de escolhas de configuração do posicionador. |

## 3. Elementos

### 3.1 Nó (G2)

- N1. Todo nó tem identidade única, uma **forma** e, opcionalmente, um
  **texto**. **[existe]**
- N2. Formas: retângulo (padrão), círculo, losango, polígono regular,
  estrela. A forma desenhada é a forma declarada. **[existe]** (2026-12-13:
  `shape` e `sides`; a forma fica inscrita na caixa do nó, o tamanho
  automático cabe o texto dentro dela e as arestas tocam o contorno;
  container é sempre retângulo)
- N3. O tamanho vem do texto (automático), ou é declarado (seção 3.4). A
  borda tem espessura configurável (`border`). **[existe]**
- N4. Para as regras de espaço (sobreposição, desvio de arestas), o nó ocupa
  a caixa envolvente da sua forma mais uma folga configurável. Contorno exato
  da forma fica para depois. **[existe]**
- N6. Um nó pode ter um **detalhe** (`detail`): texto extra, sob o rótulo,
  que só aparece de perto (P9). Não entra no tamanho do nó — o zoom não muda
  o layout —; o que não cabe é cortado com reticências. **[existe]**
  (2026-12-12; vale para nó desenhado como folha: o detalhe de um container
  aberto é o conteúdo dele)
- N5. Um nó pode ser **fixado** numa posição: na descrição (região rígida
  de ponto, seção 6), ou pelo usuário ao soltar um arrasto. A fixação pelo
  arrasto vale só na sessão e não altera a descrição. **[existe]**

### 3.2 Aresta (G3)

- A1. Uma aresta liga exatamente dois terminais; cada terminal está preso a
  um nó, no contorno dele. Não existe aresta solta nem aresta presa a outra
  aresta. **[existe]**
- A2. A aresta não tem direção: `[a, b]` e `[b, a]` são a mesma ligação; a
  ordem só diz qual terminal é o primeiro. **[existe]** (ADR-0003)
- A3. Cada terminal tem uma forma: nenhuma, seta cheia, seta vazada, pé de
  galinha, losango, círculo. **[existe]**
- A4. A aresta tem espessura configurável (`thickness`, em unidades).
  **[existe]** (2026-12-12)
- A5. A aresta pode ter um texto, desenhado sobre ela. **[existe]**
- A6. Pode haver várias arestas entre o mesmo par de nós, distinguidas por
  um discriminador. **[existe]**
- A7. Uma aresta pode ligar um nó a ele mesmo (laço): sai e volta ao
  contorno do nó por um arco do lado de fora, sem cruzar o próprio nó.
  Vários laços no mesmo nó se espalham. **[existe]** (2026-12-13)
- A8. Quando o nó de um terminal não está visível (container recolhido,
  visão escondida), o terminal passa para o ancestral visível mais próximo,
  ou a aresta some, conforme a regra da aresta. **[existe]**
- A9. Estilo do traçado: reta, ortogonal ou curva; cantos vivos ou
  arredondados. **[existe]**

### 3.3 Container (G9)

- C1. Container é um nó que tem membros; a pertinência é declarada no membro
  (`parent`), não por aninhamento do texto. Containers aninham. **[existe]**
  (ADR-0002, ADR-0004)
- C2. O container é um **subdiagrama com escala própria** (P10). No
  diagrama de cima ele tem o tamanho declarado (`size`) ou um automático que
  cresce com o número de filhos diretos — nunca com a posição deles. O
  conteúdo é posicionado num mundo só dele e desenhado dentro do contorno,
  reduzido por um fator ≤ 1 para caber no interior (contorno menos cabeçalho
  e folga) e centrado; não é ampliado. Escalas compõem. **[existe]**
  (2026-12-12; antes, o contorno era o envoltório dos filhos)
- C2a. O que acontece dentro de um container não move nada fora dele. A
  exceção é mudar o **número** de filhos diretos de um container de tamanho
  automático, que o redimensiona; `size` declarado o congela. **[existe]**
- C2b. As medidas de dentro valem na escala de dentro. Uma aresta vive na
  escala do subdiagrama que contém as duas pontas (o do ancestral comum).
  Uma região vale no subdiagrama do container a que pertence (6.1,
  Pertinência). **[existe]**
- C2c. Ao nascer (cold start), o conteúdo de um container é **virado**
  (girado ou espelhado, como um todo) para que cada filho fique do lado dos
  vizinhos que ele tem fora do container. É só a orientação da semente:
  depois disso o que acontece fora não mexe dentro. **[existe]**
- C3. Membros ficam sempre dentro do container. **[existe]** (por
  construção: o conteúdo é enquadrado no interior)
- C4. O container é um corpo no diagrama de cima: não se sobrepõe a outros
  nós nem a outros containers (regra S1), aceita região rígida e ordem, e se
  move como um bloco, levando o conteúdo. **[existe]**
- C5. O container pode **recolher**: os membros somem e as arestas dos
  membros passam a terminar nele (regra A8); o tamanho e a posição dele não
  mudam. Expandir desfaz. **[existe]**
- C6. Um nó pertence a no máximo um container. **[existe]** (limita
  diagramas de conjuntos; ver seção 10)
- C7. Um container pode ter tamanho fixo (`size`); o conteúdo é reduzido
  para caber nele. **[existe]**

### 3.4 Medidas (P8)

- M1. Todo **comprimento** da descrição (tamanho, folga, raio, deslocamento,
  alcance, vértice) cita uma referência de tamanho: `line`, `id.width` /
  `id.height` ou uma variável que cite uma delas. O número só entra como
  coeficiente (`3 * line`, `1.5 * a.width`). A conta é conferida por
  dimensão: `+`, `-`, `min`, `max` só juntam comprimento com comprimento;
  `*` e `/` somam e subtraem dimensões; o resultado tem de ser comprimento.
  Número solto (`200`, `2 * line + 4`) dá aviso e vale o padrão. O `0`
  literal vale em qualquer dimensão. **[existe]** (2026-12-13)
- M2. A **espessura** (`border`, `thickness`) é contada em bordas: `1` é a
  borda mais fina, um número puro, sem `line`. A única proporção fixa do
  tema é `line` = 16 bordas. **[existe]**
- M3. **Variáveis**: o bloco `vars:` no topo dá nome a comprimentos ou a
  coeficientes (número puro); uma variável pode citar outras e `line`, em
  qualquer ordem, e tem a dimensão da sua definição. **[existe]**
- M4. **Expressões**: `+ − × ÷`, parênteses, `min(...)`, `max(...)`,
  variáveis, `line`, e o tamanho de outro nó (`id.width`, `id.height`; id
  entre aspas se tiver hífen). **[existe]**
- M5. **Tamanho do nó**: automático pelo texto, com um mínimo (rótulos
  curtos dão nós iguais), ou `size: [largura, altura]`, cada dimensão um
  número, uma expressão ou `auto`. No navegador o texto é medido com a fonte
  real; fora dele, por uma tabela fixa de larguras. **[existe]**
- M6. Todo tamanho é conhecido antes do layout, inclusive o de um
  container. O tamanho de um nó não cita o do próprio container (as medidas
  de dentro estão em outra escala) nem fecha ciclo (a cita b, b cita a): nos
  dois casos sai aviso e a dimensão fica automática. **[existe]**
- M7. Erro numa medida nunca derruba o diagrama: aviso, e vale o padrão.
  **[existe]**
- M8. Os comprimentos da configuração (`collision.nodePad`,
  `router.cornerRadius`, `live.centerReach`) seguem a mesma regra, citando
  `line` (`0.75 * line`); o painel estruturado os edita como coeficiente de
  `line`. As constantes internas do motor também são escritas em `line`
  (mínimo do nó 9 × 3 linhas, cabeçalho e folga de container 1,5 linha).
  **[existe]** (2026-12-13)

## 4. Posicionamento (G4)

- P1. Há **um** posicionador, iterativo: a cada passo ele move os nós um
  pouco, e a tela mostra cada passo. **[existe]**
- P2. As arestas são reposicionadas a cada passo, a partir da posição dos
  nós naquele passo. **[existe]**
- P3. O posicionador **para sozinho** quando nada mais se move. **[existe]**
- P4. **Estratégia** é uma configuração desse posicionador, não um
  posicionador alternativo. Uma estratégia escolhe:
  - a posição de partida dos nós (hoje: por distância no grafo);
  - as forças gerais ligadas e sua intensidade (centro, coesão de container,
    reação das arestas nos nós);
  - o modelo das arestas (seção 8).

  **[existe]**, com outro nome (ver 11.2)
- P5. Editar a descrição parte das posições atuais: o que não mudou mexe
  pouco; nó novo entra perto dos vizinhos. **[existe]**
- P6. Arrastar um nó o move na hora e reaquece o posicionador; soltar o
  devolve às forças, ou o fixa (N5). **[existe]**
- P7. Qualidade medida, com limite por critério (os quatro critérios do MVP
  em DECISOES): sem sobreposição; menos cruzamentos; estável ao editar;
  arestas desviam de nós. **[existe]** (limites numéricos: em aberto)

## 5. Sobreposição (G6)

- S1. **Por padrão, dois nós nunca se sobrepõem.** Vale entre nós, entre
  containers, e entre nó e container alheio. **[existe]** (desde 2026-12-07;
  ver 11.1)
- S2. Exceção fixa: um membro sempre está sobre o seu container e os
  ancestrais dele. **[existe]**
- S3. **Camada de sobreposição**: os membros de uma mesma camada podem se
  sobrepor entre si. Um membro continua sem poder se sobrepor a quem está
  fora da camada. Um nó pode estar em várias camadas; dois nós podem se
  sobrepor se tiverem ao menos uma camada em comum. **[existe]**
- S3a. A sobreposição se decide **em cada subdiagrama** (P10), entre os nós
  dele. Membros não herdam a camada do container. Dois containers que podem
  se sobrepor levam o conteúdo junto: os membros de um podem ficar sobre os
  do outro, porque cada conteúdo é um diagrama à parte. **[existe]**
  (2026-12-12; antes, membros de containers sobrepostos continuavam
  separados entre si)
- S4. A mesma regra vale para arestas: por padrão a aresta desvia de todo nó
  que não é sua ponta (já é assim); uma aresta numa camada de sobreposição
  pode passar por cima dos nós dessa camada. **[existe]**
- S5. Quando dois nós se separam, cada um cede uma fração. Cada nó tem um
  **peso** de 0 a 1, declarável no nó; quem não declara usa o peso padrão da
  configuração (0,5). A divisão segue o ADR-0021:
  `fração = 0,5 − (meu peso − peso do outro)/2`; pesos iguais, metade cada.
  O peso não é massa: não muda a resposta do nó a outras forças nem ao
  arrasto. **[existe]** (`weight` no nó, `collision.weight` na configuração)
- S6. Nós que podem se sobrepor têm ordem de desenho definida: a ordem de
  declaração, ou um valor explícito. **[novo]**

## 6. Regiões (G7, G8)

Um conceito só substitui cinco mecanismos que hoje existem separados
(atrator central, forças por tag, coesão de container, `constraint`, `pin`).
O perfil de força é o da **zona de força** do ADR-0011, medido no playground
de física (cenários C1–C5): entre perfis constante, barreira 1/d, potência e
linear, o linear foi o único sem tremor, estável e de um parâmetro só.

### 6.1 Definição

Uma região tem seis propriedades:

| Propriedade | Valores |
|---|---|
| **Contornos** | Um contorno interno (o núcleo) e um externo (o alcance, `reach` além do núcleo). A faixa entre os dois é a rampa da força. O alcance padrão é 7,5 linhas; `reach: 0` dá o degrau, que o ADR-0011 mediu tremendo (por isso não é o padrão). |
| **Âncora** | Obrigatória (P7): a zona fica sempre em relação a algo. Presa a um nó ou container (move-se com ele); ao centro de uma camada de visão; ao ponto de referência de outra região; ao centro dos próprios membros (`members`: a região flutua com eles); ou, dentro de um container, ao próprio container (o centro dele). Não há âncora na cena nem no mundo: o centro da cena não é um elemento (`anchor: scene` saiu, 2026-12-13). `x`, `y`, `from`, `to` são deslocamentos a partir da âncora. |
| **Alvo** | Em quem age: todos os nós, um grupo, ou os nós que a declaram. |
| **Efeito** | Atrair para a zona, ou repelir da zona. |
| **Intensidade** | A força plena `k` (um número), ou **rígida** (sempre cumprida). |
| **Ordem** | Opcional: um eixo ao longo do qual os nós do alvo ficam na ordem declarada (6.5). |
| **Pertinência** | A região pertence a **um** container, declarado com `parent:` (sem ele, à raiz); a escrita dentro do nó pertence ao container do nó. Só é membro um nó desse container, e um nó pode ser membro de várias regiões do seu container. A âncora é um nó ou região desse container, ou o próprio container; `targets` age só nos nós dele. Membro, âncora ou `parent` fora da regra: aviso (o membro fica fora; a âncora vira `members`; o `parent` que não é container ignora a região). Não há região que atravesse subdiagramas. **[existe]** (2026-12-15, decisão do autor) |
| **Desenho** | Invisível (padrão) ou desenhada. |

- R1. **Perfil (zona de força, ADR-0011).** A força é linear na posição do
  nó dentro da rampa, e limitada: zero do lado de fora do contorno externo,
  `k` do lado de dentro do contorno interno, e cresce em linha reta de um
  para o outro. Força máxima limitada é o que a mantém estável; o
  equilíbrio emerge do balanço com as outras forças, não é garantido.
  **[existe]** (2026-12-09: regiões declaradas, atrator central e coesão de
  container no mesmo perfil; as forças por tag saíram)
- R2. **Repelir**: o nó que entra no alcance é empurrado para fora, pela
  saída mais curta, com o perfil R1: fraco na borda do alcance, pleno no
  núcleo. É o que a colisão entre nós já faz: cada nó é uma região
  repulsora cujo núcleo é o próprio corpo e cujo alcance é o corpo mais a
  folga. **[existe]**
- R3. **Atrair**: o perfil espelhado. Dentro do núcleo, nenhuma força (o nó
  já chegou); na rampa, puxado para o núcleo com força que cresce com a
  distância; fora do alcance, puxado com a força plena `k`. **[existe]**
- R3a. **Rígida**: o nó é levado ao núcleo (ou para fora do alcance) a cada
  passo, sem depender de outras forças; é a precedência 2 da seção 9.
  Na direção da correção o nó passa a andar com a âncora; ao longo da reta
  ou da borda continua deslizando. Nó imóvel (arrastado ou fixado na
  sessão) não é movido: fixar vence (precedência 1). **[existe]**
- R3b. **Ação e reação.** A correção de uma regra rígida é repartida entre
  o nó e a âncora, como num par rígido: âncora de um nó só, pelos pesos dos
  dois (`weight`, metade cada por padrão; âncora de peso 1 não recua);
  âncora de vários nós, em partes iguais; âncora que inclui o próprio nó
  (`members`), sem deslocar o centro dela. Âncora imóvel (o próprio
  container, visto de dentro) não recua.
  Sem a reação, um nó preso à âncora e espremido contra ela por terceiros
  fazia a cena inteira fugir. **[existe]** (2026-12-12)
  (substitui `constraint`; `pin` saiu sem substituto absoluto: fixar em
  relação a outro nó é um ponto rígido ancorado nele; vale também para
  container, que é um corpo no diagrama de cima)
- R4. Zonas com tratamento direto, por serem simples e frequentes: ponto,
  reta ou segmento, círculo e anel, retângulo e moldura; e o contorno livre,
  polígono (vértices como deslocamentos a partir da âncora; dentro pela regra
  par-ímpar, então côncavo vale). **[existe]** (polígono em 2026-12-13; a
  regra rígida de atrair leva o centro do nó para dentro, sem encolher o
  polígono para o nó inteiro caber, como faz no círculo e no retângulo)

### 6.2 O que as zonas simples resolvem

| Zona | Atraindo | Repelindo |
|---|---|---|
| Ponto | reunir em torno de um lugar (o centro, um nó) | afastar de um lugar |
| Reta | alinhar numa linha (nível, raia, eixo do tempo) | separar dois lados |
| Círculo cheio / retângulo / polígono | manter numa área | área proibida |
| Anel / moldura | distribuir ao redor (radial, borda) | — |

### 6.3 Como as regiões se relacionam (G8)

- R5. Regiões não interagem entre si: cada uma age sobre os nós do seu alvo,
  e as forças se somam. **[existe]**
- R6. Toda posição de região se obtém pela âncora (P7): uma região presa a
  um nó ou container move-se com ele; uma derivada de um grupo acompanha o
  grupo; uma presa a outra região (`anchor: { region }`) fica a um
  deslocamento fixo dela ("o nível 2 fica 160 abaixo do nível 1"). Sem
  âncora, a região avisa e flutua com os próprios membros. Ciclo de âncoras
  entre regiões é cortado, com aviso. A âncora conduz: a região não devolve
  força a ela. **[existe]** (2026-12-12: nó, container, camada de visão,
  região, `members`, o próprio container de dentro; `scene` saiu em
  2026-12-13)
- R6a. O atrator central (região interna) puxa para o centro da cena como
  ela estava quando a sessão começou, parado até a próxima edição. Não é um
  ponto do mundo (desloca-se com a cena), e por ficar parado segura a cena:
  forças sem reação (peso desigual na colisão, regra rígida presa a uma
  âncora) não a fazem deslizar inteira. **[existe]**
- R7. Se duas regiões rígidas do mesmo nó não têm ponto em comum, vale a
  declarada por último, e o sistema avisa. **[existe]** (2026-12-13; as
  regras rígidas aplicam-se na ordem do bloco `regions:`)

### 6.5 Ordem dentro de uma região

- O1. Uma região pode ser **ordenável**: declara um eixo (a direção da reta,
  ou horizontal ou vertical numa faixa ou retângulo). **[existe]**
  (`order: x | y` na região)
- O2. Cada nó do alvo pode declarar sua **posição na ordem** (um número).
  Ao longo do eixo, nós de número menor ficam antes; números iguais não se
  ordenam entre si; nó sem número não entra na ordem. **[existe]**
- O3. A ordem é restrição (precedência 2): o posicionador nunca deixa dois
  nós ordenados trocarem de lugar ao longo do eixo; perpendicular ao eixo,
  eles se movem livremente, sob as outras regras. Nós ordenados também não
  se sobrepõem ao longo do eixo (a ordem não depende da colisão para ficar
  limpa) e nascem já ordenados. **[existe]** (não vale para container com
  filhos)
- O4. Ordem com reta e camadas resolve árvore, organograma e diagrama em
  níveis (uma região por nível, ordenável na horizontal); raias (uma faixa
  ordenável por raia); linha do tempo e sequência (mensagens numa região
  ordenável na vertical). Alinhamento ("na mesma linha") é uma região reta
  rígida, sem ordem. **[existe]** (as primitivas; ver o exemplo `forces`)

### 6.4 O que hoje já é uma região

| Hoje | Como região |
|---|---|
| Atrator central | ponto no mundo, alvo todos, atrai |
| `attractTo` / `repelFrom` por tag | ponto derivado de cada membro do grupo, alvo o nó que declara |
| Coesão de container | ponto derivado do centro dos membros, alvo os membros, atrai |
| `constraint: axis-x / axis-y` | reta rígida |
| `constraint: rect / circle` | retângulo ou círculo rígido |
| `constraint: parent-bounds` | retângulo rígido preso ao container |
| `pin` | ponto rígido |
| Container (C2) | região desenhada, de zona derivada dos membros |

## 7. Restrições (G5)

- T1. Restrição é o que o posicionador **sempre** cumpre, ao contrário de
  uma força, que ele equilibra com as outras. **[existe]**
- T2. Restrições: fixar (N5, região rígida de ponto), região rígida (R3a),
  ordem (O3) e contenção no container (C3). **[existe]**
- T3. **Ordem e alinhamento** são regiões: alinhar é região reta rígida;
  ordenar é região ordenável (6.5). Não há uma primitiva "a à esquerda de b"
  solta: a ordem sempre vive numa região. **[existe]**
- T4. Restrição impossível de cumprir nunca trava o posicionador: vale a
  precedência da seção 9, e o sistema avisa na tela. **[existe]**
  (2026-12-13: quando o motor assenta, cada regra que ficou de fora vira
  aviso na barra de diagnóstico)

## 8. Arestas e seu roteamento (G10)

O roteamento é objeto de estudo. Para o estudo não desmontar o resto, a
especificação separa o que vale **sempre** do que é **estratégia**.

### 8.1 Vale em qualquer estratégia

- V1. Terminais sempre no contorno dos seus nós (A1). **[existe]**
- V2. A aresta não atravessa nó que não é sua ponta, salvo camada de
  sobreposição (S4), também com o diagrama em movimento. **[existe]**
- V3. O estilo declarado (A9) é respeitado. **[existe]**
- V4. A aresta acompanha os nós a cada passo, sem atraso visível.
  **[parcial]** (acima de 12 ms por quadro, o desvio só é refeito ao parar)
- V5. O texto da aresta fica legível: não sob um nó, não sobre outro texto.
  Não é obstáculo: tem um colisor retangular e desliza ao longo da própria
  aresta até um lugar livre; cede a nós e a endpoints. **[novo]**
- V6. **Endpoints** (decisão do autor, 2026-12-15). Cada ponta toca o
  contorno da forma e chega dentro de um **ângulo** máximo da normal do
  contorno (`angle`: 0 = a normal, rígida; até 90 graus de folga). Quando a
  perna não cabe, ganha um **toco** na direção permitida, do diâmetro do
  colisor. A ponta tem um **colisor** circular: a seta toca o círculo por
  dentro, e o círculo acompanha o tamanho da ponta, que cresce com a
  espessura (`size` = coeficiente dele). O colisor colide com as outras
  pontas e com os nós vizinhos; para se livrar, a ponta **desliza** pelo
  contorno do próprio nó, nunca empurra nó (arestas passivas). Quinas não
  recebem ponta. Precedência: nó > ponta > texto da aresta. Por roteador:
  no reto, a ponta primeiro desliza até a reta caber no ângulo, senão toco;
  no curvo, o ponto de controle sai na direção permitida; no ortogonal,
  `mode: stub` (padrão) põe o toco na normal do contato e mantém o resto
  ortogonal, e `mode: rigid` faz a ponta seguir a orientação da aresta (o
  ângulo não se aplica). Padrões na config (`router.endpoints` e
  `router.<roteador>.endpoints`); a aresta sobrescreve por ponta (`start:`,
  `end:`). Sem lugar livre, as pontas se distribuem e a sobreposição é
  aceita, sem aviso. **[existe]**

### 8.2 Eixos de estratégia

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

## 9. Precedência entre regras

Quando duas regras não podem valer juntas, vence a de cima:

1. Fixar um nó na sessão (N5) e arrasto em curso.
2. Regiões rígidas (R3a) e ordem (O3).
3. Membro dentro do container (C3).
4. Não sobreposição (S1).
5. Arestas desviam de nós (V2).
6. Regiões com força (R2, R3) e forças gerais.
7. Qualidade: menos cruzamentos, arestas curtas, compacidade.

Exemplo: dois nós fixados no mesmo lugar ficam sobrepostos (1 vence 4), e o
sistema avisa. **[existe]** (2026-12-13)

## 10. Cobertura de tipos de diagrama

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

## 11. Inconsistências encontradas

### 11.1 Sobreposição: o padrão está invertido (G6 × código)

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

## 12. Distância até o código atual

| Regra | O que falta |
|---|---|
| S6 | ordem de desenho |
| V4 | desvio ao vivo em diagramas grandes |
| V5 | texto de aresta com colisor, deslizando sobre a aresta |

S1 a S5 entraram em 2026-12-07. O resto é posterior ao MVP.

## 13. Decisões (2026-12-07)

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

## 14. Decisões (2026-12-12)

1. **Sem posição absoluta (P7).** Região sem âncora avisa e flutua com os
   membros. Corte seco: `x`/`y` de região passam a ser deslocamentos.
2. **Sem pixels (P8).** `1` = espessura da borda mais fina; `line` = altura
   de uma linha de texto, referência pronta. Referências entre elementos e
   variáveis entram desde já. Revista em 2026-12-13 (autor): número solto
   num comprimento é pixel disfarçado; o número só entra como coeficiente de
   uma referência, na descrição e na config. O tamanho de um nó não pode referenciar o
   tamanho do próprio container (ciclo).
3. **Zoom (P9, P11).** O zoom não muda o layout; sem porcentagem; um nó pode
   ter conteúdo extra que só aparece de perto.
4. **Escala aninhada (P10)** agora, em corte seco.
5. Critério para o que é configuração: o que muda o significado da descrição
   é fixo; o que muda só a forma de ver é configuração.
