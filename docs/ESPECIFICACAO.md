# Especificação do Tensegrams

**Estado: proposta de 2026-12-06, ainda não aprovada.** Organiza os 10
requisitos-guia do autor, confere-os entre si e contra o que já foi decidido
([DECISOES.md](DECISOES.md)) e entregue ([REQUISITOS.md](REQUISITOS.md)), e
propõe uma leitura única. Enquanto não for aprovada, valem DECISOES e
REQUISITOS; o que aqui diverge deles está listado na seção 11.

Marcas de cada regra:

- **[existe]** já é assim no código;
- **[parcial]** existe em parte (a seção 12 diz o que falta);
- **[muda]** contradiz o comportamento atual;
- **[novo]** não existe;
- **[aberto]** depende de uma decisão da seção 13.

Entre parênteses, o requisito-guia de origem (G1 a G10).

## 1. Propósito e escopo (G1)

O Tensegrams é um sistema para **descrever** diagramas 2D em texto e
**posicionar** seus elementos automaticamente.

- E1. A descrição diz **o que** o diagrama é (elementos, relações, regras);
  nunca exige coordenadas. Coordenadas são opcionais e entram como regra
  (fixar um nó). **[existe]**
- E2. O posicionamento é automático, iterativo e visível: o diagrama se
  organiza na tela, para sozinho, e reage a edições e ao arrasto. **[existe]**
- E3. A mesma descrição, com a mesma configuração, produz sempre o mesmo
  diagrama. **[existe]**
- E4. Descrição (o que o diagrama é) e configuração (ajuste fino do
  posicionamento) são separadas; uma regra que muda o significado da cena
  pertence à descrição. **[existe]** (ADR-0007)

Fora do escopo: edição gráfica livre (desenhar à mão), animação como fim,
diagramas 3D, e layout por algoritmo não iterativo (ver 11.2).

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
  estrela. A forma desenhada é a forma declarada. **[parcial]** (a DSL aceita
  `shape`; o desenho é sempre retângulo)
- N3. O tamanho vem do texto, ou é declarado. **[existe]**
- N4. Para as regras de espaço (sobreposição, desvio de arestas), o nó ocupa
  a caixa envolvente da sua forma mais uma folga configurável. Contorno exato
  da forma fica para depois. **[existe]**
- N5. Um nó pode ser **fixado** numa posição (na descrição, ou pelo usuário
  ao soltar um arrasto). **[existe]**

### 3.2 Aresta (G3)

- A1. Uma aresta liga exatamente dois terminais; cada terminal está preso a
  um nó, no contorno dele. Não existe aresta solta nem aresta presa a outra
  aresta. **[existe]**
- A2. A aresta não tem direção: `[a, b]` e `[b, a]` são a mesma ligação; a
  ordem só diz qual terminal é o primeiro. **[existe]** (ADR-0003)
- A3. Cada terminal tem uma forma: nenhuma, seta cheia, seta vazada, pé de
  galinha, losango, círculo. **[existe]**
- A4. A aresta tem espessura configurável. **[parcial]** (a DSL aceita
  `style.strokeWidth`; o desenho não usa)
- A5. A aresta pode ter um texto, desenhado sobre ela. **[existe]**
- A6. Pode haver várias arestas entre o mesmo par de nós, distinguidas por
  um discriminador. **[existe]**
- A7. Uma aresta pode ligar um nó a ele mesmo (laço). **[aberto]** (o
  requisito G3 não proíbe; o comportamento atual não está especificado)
- A8. Quando o nó de um terminal não está visível (container recolhido,
  visão escondida), o terminal passa para o ancestral visível mais próximo,
  ou a aresta some, conforme a regra da aresta. **[existe]**
- A9. Estilo do traçado: reta, ortogonal ou curva; cantos vivos ou
  arredondados. **[existe]**

### 3.3 Container (G9)

- C1. Container é um nó que tem membros; a pertinência é declarada no membro
  (`parent`), não por aninhamento do texto. Containers aninham. **[existe]**
  (ADR-0002, ADR-0004)
- C2. O container **se ajusta aos membros**: seu contorno é o envoltório
  deles mais uma folga, e cresce ou encolhe com eles. **[existe]**
- C3. Membros ficam sempre dentro do container. **[existe]**
- C4. O container é tratado como um corpo: não se sobrepõe a outros nós nem
  a outros containers (regra S1), e se move como um bloco. **[existe]**
- C5. O container pode **recolher**: vira um nó simples, os membros somem, e
  as arestas dos membros passam a terminar nele (regra A8). Expandir desfaz.
  **[existe]**
- C6. Um nó pertence a no máximo um container. **[existe]** (limita
  diagramas de conjuntos; ver seção 10)
- C7. Um container pode ter tamanho mínimo ou fixo; com tamanho fixo, ele
  confina os membros em vez de se ajustar a eles. **[parcial]** (hoje:
  `constraint: parent-bounds` no membro)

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
  containers, e entre nó e container alheio. **[muda]** (hoje só se separam
  nós que declaram uma layer em comum; ver 11.1)
- S2. Exceção fixa: um membro sempre está sobre o seu container e os
  ancestrais dele. **[existe]**
- S3. **Camada de sobreposição**: os membros de uma mesma camada podem se
  sobrepor entre si. Um membro continua sem poder se sobrepor a quem está
  fora da camada. Um nó pode estar em várias camadas. **[muda]**
- S4. A mesma regra vale para arestas: por padrão a aresta desvia de todo nó
  que não é sua ponta (já é assim); uma aresta numa camada de sobreposição
  pode passar por cima dos nós dessa camada. **[muda]** (hoje `nodeLayers` na
  aresta lista de quem ela desvia, não por quem ela pode passar)
- S5. Quando dois nós se separam, cada um cede uma fração: por padrão metade
  cada; um **peso** por nó (0 a 1) desloca a divisão, como hoje
  (`fração = 0,5 − (meu peso − peso do outro)/2`). **[aberto]** (hoje o peso
  é declarado por layer de colisão; com S1 ele precisa de outro lugar)
- S6. Nós que podem se sobrepor têm ordem de desenho definida: a ordem de
  declaração, ou um valor explícito. **[novo]**

## 6. Regiões (G7, G8)

O autor declarou este ponto indefinido. O que segue é uma proposta que
reduz a um conceito só cinco mecanismos que hoje existem separados (atrator
central, forças por tag, coesão de container, `constraint`, `pin`).

### 6.1 Definição

Uma região tem seis propriedades:

| Propriedade | Valores |
|---|---|
| **Zona** | A parte do plano entre um contorno externo e um contorno interno (o interno é opcional). |
| **Âncora** | Onde a zona fica: no mundo; presa a um nó ou container (move-se com ele); ou derivada de um grupo (seu envoltório ou seu centro). |
| **Alvo** | Em quem age: todos os nós, um grupo, ou os nós que a declaram. |
| **Efeito** | Atrair para a zona, ou repelir da zona. |
| **Intensidade** | Um número (força), ou **rígida** (sempre cumprida). |
| **Desenho** | Invisível (padrão) ou desenhada. |

- R1. **Atrair**: um nó dentro da zona não sofre força; fora, é puxado para
  o ponto mais próximo da zona, com força que cresce com a distância.
  **[aberto]** (leitura do "contorno interno"; ver 13.2)
- R2. **Repelir**: um nó fora da zona não sofre força; dentro, é empurrado
  pela saída mais curta. **[novo]**
- R3. **Rígida**: o nó é levado à zona (ou para fora dela) a cada passo, sem
  depender de outras forças. **[existe]** (é o `constraint` atual)
- R4. Zonas com tratamento direto, por serem simples e frequentes: ponto,
  reta ou segmento, círculo e anel, retângulo e moldura. Contorno livre
  (polígono) fica para depois. **[parcial]**

### 6.2 O que as zonas simples resolvem

| Zona | Atraindo | Repelindo |
|---|---|---|
| Ponto | reunir em torno de um lugar (o centro, um nó) | afastar de um lugar |
| Reta | alinhar numa linha (nível, raia, eixo do tempo) | separar dois lados |
| Círculo cheio / retângulo | manter numa área | área proibida |
| Anel / moldura | distribuir ao redor (radial, borda) | — |

### 6.3 Como as regiões se relacionam (G8)

- R5. Regiões não interagem entre si: cada uma age sobre os nós do seu alvo,
  e as forças se somam. **[novo]**
- R6. Posição relativa entre regiões se obtém pela âncora: uma região presa
  a um container move-se com ele; uma região derivada de um grupo acompanha
  o grupo. **[novo]**
- R7. Se duas regiões rígidas do mesmo nó não têm ponto em comum, vale a
  declarada por último, e o sistema avisa. **[novo]**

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
- T2. Restrições existentes: fixar (N5), região rígida (R3), contenção no
  container (C3). **[existe]**
- T3. **Ordem e alinhamento relativos** entre nós ("a à esquerda de b",
  "a, b e c na mesma linha", "a acima de b") não constam dos requisitos-guia
  e são o que falta para diagramas em níveis, de sequência e linhas do tempo
  (seção 10). **[aberto]** (ver 13.5)
- T4. Restrição impossível de cumprir nunca trava o posicionador: vale a
  precedência da seção 9, e o sistema avisa na tela. **[parcial]** (o aviso
  existe para erros da descrição; não para conflito de regras)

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
  **[novo]** (perda aceita ao apagar o motor antigo)

### 8.2 Eixos de estratégia

| Eixo | Valores | Hoje |
|---|---|---|
| Reação nos nós | de 0 (passiva: não move nós) a 1 (mola: aproxima os nós ligados) | 0; mola opcional |
| Aresta × nó | a aresta contorna (rota calculada); ou ambos cedem (aresta é corpo e empurra nós) | contorna |
| Aresta × aresta | ignora; ou separa (não se sobrepõem) | ignora |
| Cálculo | algébrico (rota recalculada a cada passo); ou dinâmico (a aresta tem pontos que se movem por forças) | algébrico |
| Ângulos | livres; ou lista de orientações | livres |
| Ancoragem | automática; por lado; por ponto | automática |

"Passiva ou repelir ativamente os nós" (G10) é o eixo Aresta × nó;
"algébrica ou dinâmica" é o eixo Cálculo. Os dois andam juntos na prática:
empurrar nós exige aresta dinâmica (a hipótese C de DECISOES, marcada para
depois do MVP).

## 9. Precedência entre regras

Quando duas regras não podem valer juntas, vence a de cima:

1. Fixar um nó (N5) e arrasto em curso.
2. Regiões rígidas (R3) e ordem relativa (T3).
3. Membro dentro do container (C3).
4. Não sobreposição (S1).
5. Arestas desviam de nós (V2).
6. Regiões com força (R1, R2) e forças gerais.
7. Qualidade: menos cruzamentos, arestas curtas, compacidade.

Exemplo: dois nós fixados no mesmo lugar ficam sobrepostos (1 vence 4), e o
sistema avisa. **[parcial]** (a ordem já é a do motor; o aviso não existe)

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
| Máquina de estados | laço (A7), formas (N2) | parcial |
| Mapa mental, radial | região em anel ou ponto (seção 6) | com regiões |
| Raias (swimlane), BPMN | containers em faixa, ordem entre raias (T3) | parcial |
| Árvore, organograma, camadas | níveis: retas por nível (seção 6) ou ordem (T3) | com regiões e ordem |
| Conjuntos (Venn, Euler) | camada de sobreposição (S3), nó em mais de um conjunto | parcial (C6 impede) |
| Sequência | linhas de vida, mensagens ordenadas no tempo, terminal em ponto da linha | não coberto: exige ordem (T3) e ancoragem por ponto |
| Linha do tempo, Gantt | posição proporcional a um dado | não coberto |
| Tabela, matriz, grade | alinhamento em linhas e colunas | não coberto: exige T3 |

Primitivas que faltam, por quantas famílias destravam: ordem e alinhamento
relativos (T3); formas (N2) e texto em compartimentos; ancoragem por ponto;
laço (A7); pertinência a mais de um conjunto.

## 11. Inconsistências encontradas

### 11.1 Sobreposição: o padrão está invertido (G6 × código)

G6 diz: nós não se sobrepõem, salvo dentro de uma camada de sobreposição.
O código faz o contrário: dois nós só se separam se declararem uma
`nodeLayers` em comum; sem isso, sobrepõem-se livremente (os exemplos
funcionam porque todos declaram a mesma layer). O critério 1 do MVP herdou a
forma antiga ("nós que compartilham layer"). **Proposta:** vale G6 (S1 a
S4), em corte seco (ADR-0008). Consequência: o peso por layer do ADR-0021
perde o lugar onde é declarado (S5).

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

Fixar um nó pelo arrasto vale só na sessão; a descrição não muda. Para um
"sistema de descrição", o diagrama arrumado à mão deveria poder ser salvo.
**[aberto]** (13.6)

## 12. Distância até o código atual

| Regra | O que falta |
|---|---|
| S1 a S4 | inverter o padrão de colisão; `nodeLayers` vira camada de sobreposição; atualizar exemplos, bancada e critério 1 |
| S5 | mover o peso para o nó |
| S6 | ordem de desenho |
| N2 | desenhar as formas declaradas |
| A4 | desenhar a espessura declarada |
| A7 | definir e desenhar o laço |
| Seção 6 | sintaxe de região; reescrever os cinco mecanismos sobre ela |
| T3 | restrições de ordem e alinhamento |
| T4, seção 9 | aviso de conflito de regras |
| V4 | desvio ao vivo em diagramas grandes |
| V5 | texto de aresta como obstáculo |
| 11.9 | gravar posições fixadas na descrição |

Para o MVP, só S1 a S4 mudam o que já foi medido. O resto é posterior.

## 13. Decisões em aberto

1. **Sobreposição (11.1).** Confirmar a inversão do padrão. E o peso: (a)
   um peso por nó; (b) peso por par de grupos; (c) sem peso, sempre metade.
2. **Zona da região (R1).** O contorno interno delimita (a) um buraco: a
   zona é a faixa entre os dois contornos, como um anel; ou (b) o miolo de
   força plena, com a força caindo até zero no contorno externo?
3. **Restrição como região rígida (11.3).** Aceitar a unificação, ou manter
   `constraint` e `pin` como conceitos próprios?
4. **Estratégia (11.2).** Confirmar que é configuração do motor único.
5. **Ordem e alinhamento (T3).** Entram como requisito 11? Sem eles,
   sequência, grade e linha do tempo ficam declaradamente fora.
6. **Posições do usuário (11.9).** Fixar pelo arrasto deve escrever `pin` na
   descrição?
7. **Laço (A7).** Permitido?
