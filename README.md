# Tensegrams — DSL e visualizador de diagramas

Descreva um diagrama em YAML só com relações, sem coordenada nem pixel, e um motor físico arruma tudo na tela. É um projeto de pesquisa: a pergunta, a prova e a situação estão em [openspec/config.yaml](openspec/config.yaml), e o que vem a seguir, em [openspec/PENDENCIAS.md](openspec/PENDENCIAS.md). Este README é a referência da sintaxe e dos valores padrão.

SPA standalone em ES modules vanilla, sem bundler; única dep de runtime é `yaml` (npm), carregada no navegador via importmap.

## Rodar localmente

```bash
npm install        # instala yaml (browser usa importmap, Node usa exports.node)
npm run serve      # monta o índice dos exemplos e serve a raiz do repo
```

Abre `http://127.0.0.1:5173/`. ES modules não funcionam via `file://` — é preciso servir por HTTP.

Em dev **não há passo de build**: o navegador carrega `src/` e o `yaml` (via importmap) direto da raiz do repo. O índice (`exemplos/indice.json`, fora do git) sai de `scripts/example-index.js` e só serve à lista de abrir.

## Build (deploy)

Como não há bundler, "build" é só montar o **conjunto deployável** em `dist/` — `index.html`, `style.css`, `src/`, `exemplos/` com o seu índice e a subárvore `node_modules/yaml/browser` (o que o importmap resolve), preservando os caminhos relativos. Fica de fora tudo que não é servido: `tests/`, `e2e/`, `.git/`, o resto de `node_modules/`.

```bash
npm run build        # gera dist/ (~0,7 MB) via scripts/build-dist.js
npm run serve:dist   # build + serve dist/ em http://127.0.0.1:5180/ (preview do que vai pro Pages)
```

O workflow [.github/workflows/deploy-tensegrams.yml](.github/workflows/deploy-tensegrams.yml) roda exatamente isso no deploy: `npm ci --omit=dev` → carimba o SHA em `src/version.js` → `npm run build` → publica **`dist/`** no Pages. `dist/` é gitignored (artefato).

## Como usar

1. Escreva o diagrama em YAML (painel esquerdo).
2. O preview (painel direito) atualiza automaticamente conforme você digita.
3. Troque o **Roteamento** (formato das arestas) no seletor do header. O posicionamento é sempre o motor físico vivo.
4. **Gestos por nó**:
   - **Tap simples** num leaf ou no corpo de um container → seleciona o nó. O FAB no canto inferior mostra as ações disponíveis.
   - **Tap na barra superior** de um container → colapsa/expande.
   - **Double-tap** num container → drill-in. Use o breadcrumb ou `Esc` para sair.
   - **Tap no fundo** → limpa seleção.
   - **Botão direito** (desktop) → menu de contexto.
5. **Toggle as camadas** clicando nos chips para esconder/mostrar nós e arestas.
6. **Pan/zoom**: scroll para zoom; arrastar para pan. Não há porcentagem de
   zoom: o HUD mostra **onde** a câmera está (`Tudo`, ou o caminho de
   containers que dominam a tela). **Ajustar** (ou `F`) enquadra a cena sem
   passar do tamanho de leitura — com um nó ou container selecionado,
   enquadra só ele, no tamanho de leitura dele; **Aa** põe o texto do lugar onde você está
   no tamanho natural — dentro de um container, o "100%" dele. É também a tecla `0`.
7. **Debug**: mostra o que o motor sabe e o desenho não diz, em camadas que se ligam uma a uma: caixas, espaços (as distâncias, em cotas medidas em linhas de texto), containers, regiões (também as sem `draw`), pontas, rotas, textos, forças, conflitos e nomes. Com um nó selecionado, pontas, rotas e forças são só as dele. Não mexe nos nós.
8. **Abrir e salvar**: ao lado das abas **DSL/Config**, dois botões agem na **aba aberta**.
   - **⤒ Abrir** mostra os exemplos do servidor: diagramas na aba DSL, configurações na aba Config. No fim da lista, **Escolher um arquivo do aparelho…**. Abrir arruma a cena do zero, e **Desfazer**, ao lado do título, devolve o texto e o arranjo de antes. Um YAML inválido aparece na barra de erros, sem quebrar a cena.
   - **⤓ Salvar** baixa a aba como `.yaml`, com o nome do diagrama (`options.title`): `loja-virtual.yaml`, ou `loja-virtual-config.yaml` na aba Config.

**Exemplos prontos:** a pasta [exemplos/](exemplos/LEIA-ME.md) tem vinte diagramas e vinte configurações, cada um com o que olhar e o que tentar. Todo `.yaml` posto ali aparece na lista depois de publicado. O título é o `options.title`, ou a primeira linha do comentário do começo; a descrição, a primeira frase do resto dele.

## DSL (YAML)

O documento tem três famílias de chave no topo:

- `options:` — config global (`title`).
- `connections:` — lista de pares `[from, to]` (ou `[from, to, N]` para paralelas). **Declara a topologia e implicitamente os nós que aparecem nela.**
- Top-level string keys — bloco de atributos por nó.
- Top-level composite keys `? [a, b]` seguidas de `:` em linha própria — decoração da aresta correspondente.

Exemplo mínimo:

```yaml
options:
  title: Sistema simples

connections:
  - [api, db]
  - [api, cache]

api:
  label: API
  viewLayers: [public]

db:
  label: Database
  viewLayers: [data]

cache:
  label: Redis
  viewLayers: [infra]

? [api, db]
: { label: queries }

? [api, cache]
: { label: hot reads }
```

> **Sintaxe da chave composta.** YAML 1.2 exige `?` e `:` em linhas separadas (`? [a, b]\n: { ... }`). A forma compacta `? [a, b]: …` parece intuitiva mas o spec a interpreta como uma chave-mapa única — não funciona como decoração.

### Edges são não-direcionadas

`[a, b]` e `[b, a]` referenciam a mesma aresta. A ordem do par só diz qual ponta é qual:

- `start:` descreve a ponta **`a`** (primeiro do par)
- `end:` descreve a ponta **`b`** (segundo)

Estilos (`style`): `none`, `filledArrow`, `outlineArrow`, `crowfoot`, `diamond`, `circle`. O padrão vem da config: `none` no início e `filledArrow` no fim ("seta no destino").

### Atributos de nó

| Chave | Significado |
|---|---|
| `label` | Texto exibido (default = id) |
| `detail` | Texto extra sob o rótulo, visível só de perto; não muda o tamanho do nó |
| `parent` | Id de outro nó — esse nó passa a ser container desse |
| `viewLayers` | Lista de tags pra filtro de visibilidade (chip por tag) |
| `overlap` | Lista de camadas de sobreposição: nós com camada em comum podem se sobrepor (por padrão, nenhum se sobrepõe) |
| `weight` | `0..1` — quem cede quando dois nós se separam (padrão: `collision.weight` da config, 0,5) |
| `size` | `[largura, altura]` ou `auto` — cada dimensão um número, uma expressão ou `auto`. Sem `size`, o nó se ajusta ao texto (ver Medidas) |
| `padding` | Folga interna do container (medida) |
| `border` | Espessura da borda (medida; `1` = a mais fina, o padrão) |
| `shape` | `rect` (padrão) · `circle` · `diamond` · `polygon` · `star`. A forma fica inscrita na caixa do nó; sem `size`, a caixa cresce até o texto caber dentro da forma (o círculo é quadrado). As arestas tocam o contorno. Container é sempre retângulo |
| `sides` | Lados do `polygon` (6) ou pontas da `star` (5), de 3 a 24 |
| `region` | Nome de uma região do bloco `regions:`, lista de nomes, ou região anônima inline (ver Regiões) |
| `order` | Número — posição do nó numa região ordenável |
| `endpoints` | As pontas que tocam este nó: `{ snap, angle, stub, neck, spacing, style }`, e `start:` ou `end:` para só as que começam ou terminam nele (ver Pontas) |

### Atributos de aresta

| Chave | Significado |
|---|---|
| `label` | Texto exibido sobre a aresta |
| `viewLayers` | Lista de tags pra filtro de visibilidade: a aresta some quando todas estão desligadas |
| `overlap` | Lista de camadas: a aresta pode passar sobre os nós dessas camadas (por padrão, desvia de todo nó que não é ponta) |
| `onHidden` | `omit\|promote` — comportamento quando uma ponta é filtrada |
| `mode` | `manhattan`, `straight` ou `curved`, só nesta aresta (ver Modos de roteamento) |
| `radius` | Raio dos vértices desta aresta (medida) |
| `start`, `end` | A ponta: `{ snap, angle, stub, neck, spacing, style }`. `style` é o desenho (lista acima); tudo sobrescreve, só nessa ponta, o nó e a config (ver Pontas) |
| `thickness` | Espessura do traço (medida; padrão 1,5) |

### Medidas: sem pixels

Nenhuma dimensão da descrição é em pixels — nem disfarçada. Um número solto
num comprimento seria um pixel com outro nome, então **todo comprimento cita
uma referência de tamanho**, e o número só entra como coeficiente dela:

- `line` — a altura de uma linha de texto;
- `id.width`, `id.height` — o tamanho de outro nó;
- uma variável do bloco `vars:` que cite uma das duas.

```yaml
vars:
  col: 9 * line          # comprimento: cita line
  n: 2                   # coeficiente: número puro

a: { label: Serviço de pagamentos }        # sem size: ajusta-se ao texto
b: { size: [col, 3 * line] }
c: { size: [a.width, auto] }               # mesma largura de "a"; altura pelo texto
d: { size: [n * col + line, max(a.height, 4 * line)], border: 2 }
```

A conta é conferida por dimensão: `+`, `-`, `min` e `max` só juntam
comprimento com comprimento, `*` e `/` multiplicam e dividem dimensões, e o
resultado de um comprimento tem de ser um comprimento. `b: { size: [200, 3 *
line] }` ou `2 * line + 4` dão aviso ("o número solto seria um pixel") e a
medida volta ao padrão. O `0` literal vale em qualquer lugar.

A **espessura** (`border`, `thickness`) é contada em bordas: `1` é a borda
mais fina, e ela é um número puro, sem `line`. A única proporção fixa do
tema é a da linha de texto: uma linha vale 16 bordas.

| Na expressão | Significado |
|---|---|
| `+ - * /`, parênteses, `min(...)`, `max(...)` | contas |
| `line` | altura de uma linha de texto |
| nome | variável do bloco `vars:` (pode citar outras variáveis, em qualquer ordem) |
| `id.width`, `id.height` | tamanho de outro nó (`"meu-no".width` se o id tiver hífen) |
| `auto` | só em `size`: a dimensão vem do texto |

Comprimentos valem em `size`, `padding` e em toda medida de região (`x`,
`y`, `r`, `w`, `h`, `from`, `to`, `band`, `reach`, `points`). A config
segue a mesma regra (ver Knobs do motor). Uma expressão que começa com `*`,
`[` ou `{` precisa de aspas no YAML.

O tamanho de um nó não pode citar o do próprio container (as medidas de
dentro estão em outra escala; ver Escala aninhada) nem fechar um ciclo. A
dimensão que um container não declara sai do conteúdo dele, e por isso ninguém
a cita. Nos três casos sai um aviso e a dimensão fica automática. Erro numa medida nunca
derruba o diagrama.

O tamanho automático tem um mínimo (9 × 3 linhas), para rótulos curtos darem
nós iguais.
No navegador o texto é medido com a fonte real.

### Paralelas

Para mais de uma aresta entre o mesmo par, todas precisam de discriminador no 3º elemento:

```yaml
connections:
  - [a, b, 1]
  - [a, b, 2]

? [a, b, 1]
: { label: primária }

? [a, b, 2]
: { label: backup, end: { style: outlineArrow } }
```

Misturar `[a, b]` (sem N) com `[a, b, M]` no mesmo par é erro.

### Laço

`[a, a]` liga o nó a ele mesmo: a aresta sai por uma face e volta pela face
vizinha, contornando um canto do nó por fora, dentro da folga dele. Vários laços no mesmo nó
(`[a, a, 1]`, `[a, a, 2]`…) vão para cantos diferentes — primeiro os que não
encostam em outro nó nem têm arestas para aquele lado — e, a partir do
quinto, crescem em volta dos anteriores. O laço não entra no motor (não puxa
nem empurra o nó) nem no desvio de obstáculos.

### Hierarquia por referência

Containers não são declarados por aninhamento. Um nó vira container quando alguém o referencia em `parent:`.

**Escala aninhada.** Um container com filhos é um **subdiagrama**, resolvido num
mundo só dele. No diagrama de cima ele é um corpo como outro qualquer. Sem
`size`, a caixa tem o tamanho que o conteúdo pede, em tamanho natural, com
cabeçalho e folga. Com `size` (inteiro ou só numa dimensão), ela mantém o
declarado, e o conteúdo é reduzido para caber (nunca ampliado). Escalas
compõem: um nó dois níveis para dentro está na escala dos dois. Consequências:

- o que acontece dentro só move o que está fora quando a caixa muda de tamanho;
  durante um arrasto ela não muda, e se ajusta ao soltar;
- recolhido, o container vira um nó do tamanho do título, e os vizinhos ocupam
  o espaço; expandir desfaz;
- as medidas de dentro valem na escala de dentro (`size: [9 * line, 3 * line]`
  num filho é 9 × 3 linhas do subdiagrama, menor na tela);
- uma aresta vive na escala do subdiagrama que contém as duas pontas;
- regiões valem no subdiagrama dos seus membros, e a âncora tem de estar
  nele (ou ser um container que o contém);
- entrar no container (duplo toque) o mostra como diagrama próprio, na
  escala dele; o texto pequeno demais na tela some, e reaparece ao aproximar.

```yaml
backend:
  label: Backend
  padding: 1.75 * line

auth:
  parent: backend
  label: Auth

worker:
  parent: backend
  label: Worker
```

`backend` automaticamente passa a renderizar como frame (`hasChildren = true`).

### Options globais

```yaml
options:
  title: Meu sistema
```

### Editor + syntax highlight

O textarea da DSL (e o da Config) tem um overlay caseiro de highlight YAML:
chaves, números, strings, comentários, `?` da chave composta e palavras-chave
(`true`/`false`/`on`/`off`/`null`) ganham cor própria por tema. O overlay é
um `<pre>` posicionado atrás do textarea — selection, IME e atalhos
continuam funcionando no input real, só a tinta dos caracteres muda.

A paleta vive em variáveis CSS (`--syntax-key`, `--syntax-string`, …) e cada
tema (dark / light / sepia / contrast) redefine os tons. Sem dependência de
runtime adicional — tokenizer em ~110 LOC (`src/controls/yaml-highlight.js`).

## Modelo abstrato

Existem apenas **dois conceitos**:

- **Nó (Node)** — qualquer elemento posicionado. Pode ter filhos (renderiza como container/frame) ou não (renderiza como caixa).
- **Aresta (Edge)** — liga dois Nós; não tem direção semântica, só posicional pra desenho das pontas.

A propriedade `hasChildren` é derivada da topologia (existe outro nó cujo `parent` é este). Não há campo `kind` no IR.

## Arquitetura

**Motor de layout** — um só, físico e vivo (`src/physics/`, compilado da IR por `src/layout/compile-world.js`, exposto pelo adapter `live`). Forças: colisão (todo par se separa, salvo camada de sobreposição; contato proporcional à penetração) e regiões de atração-repulsão (`src/layout/regions.js`, `region-engine.js`), inclusive a interna, o atrator central. Cada container é um mundo próprio (`src/layout/nested.js`). Assenta sozinho: emite `end` quando nenhum nó se move mais que 0,1 unidade/tick por 20 ticks.

**Roteamento** (`src/routing/`) — a ponta vem antes da rota:

```
nó --[ contato + toco ]--( rota )--[ contato + toco ]-- nó
```

- `ends.js` escolhe onde cada aresta toca o nó, em que direção, e monta as filas;
- `connect.js` liga um toco ao outro, no modo da aresta, e `search.js` acha o caminho mais curto quando há alguém no meio;
- `finish.js` arredonda os vértices ou traça a curva.

O modo não muda as pontas, e nada move uma ponta depois que a rota começa.

O motor implementa o contrato de sessão de `src/layout/adapter.js` — eventos `tick`/`end`, `update` (arrasto), `tick()`, `stop`, `alpha`, `userPins`.

## Carregamento seletivo

O renderer faz **culling por viewport** (só desenha elementos dentro do retângulo visível, com margem) e **detalhe por tamanho na tela** (zoom × escala do subdiagrama, por elemento): o rótulo da folha some abaixo de 0,4, o título do container abaixo de 0,18, e o `detail` do nó aparece a partir de 2,5. O layout é o mesmo em qualquer aproximação.

## Estrutura

```text
.
├── index.html               # importmap: yaml → node_modules/yaml/browser
├── style.css
├── README.md
├── AGENTS.md                # regras de trabalho, para agentes
├── openspec/                # meta, specs, pendências, changes e o histórico de decisões
├── package.json             # deps: yaml; devDeps: @playwright/test, pngjs
├── playwright.config.js     # E2E local (http.server na porta 5179)
├── playwright.config.prod.js # smoke contra deploy externo (GitHub Pages)
├── src/
│   ├── main.js              # loader fino → app/boot
│   ├── editor.js            # textarea + overlay de highlight
│   ├── store.js             # estado da UI + persistência localStorage
│   ├── viewport.js          # pan/zoom/culling
│   ├── version.js           # build metadata (SHA carimbado no deploy)
│   ├── app/{boot,pipeline,wiring,gestures,console-buffer,debug-export,download,open-file,file-info}.js
│   ├── dsl/
│   │   ├── parser.js        # YAML doc → { options, connections, nodes, edges }
│   │   ├── ir.js            # parsed YAML → GraphIR (consumido por layout/router)
│   │   ├── ancestry.js      # resolução de parent/subtree
│   │   ├── attr-set.js      # NODE_ATTRS, EDGE_ATTRS, OPTION_KEYS, EDGE_STYLE_PRESETS
│   │   ├── diagnostics.js   # Levenshtein "did you mean?" pra warnings
│   │   ├── config.js        # parser do YAML de config
│   │   └── examples.js      # quad / intro / containers / forces
│   ├── layout/
│   │   ├── adapter.js       # contrato de sessão do motor (só JSDoc)
│   │   ├── {registry,collision,collapse-filter,layer-filter}.js
│   │   ├── compile-world.js # IR → mundo físico (o motor)
│   │   ├── nested.js        # escala aninhada: um mundo por container
│   │   ├── scale-of.js      # escala em que cada aresta vive
│   │   ├── room.js          # quem pede espaço, e quando: pontas, linhas e textos
│   │   ├── corridor.js      # o vão por onde passam linhas lado a lado
│   │   ├── stress-seed.js   # semente de cold start por stress
│   │   ├── regions.js       # zonas das regiões e perfil de força (puro)
│   │   ├── region-engine.js # regiões no motor: força, regra rígida, ordem
│   │   └── adapters/live/index.js
│   ├── physics/             # world, solver, integrator, collision, spatial-grid,
│   │                        # contributors/cable (a aresta puxa os nós)
│   ├── routing/
│   │   ├── route-all.js     # a rota de cada aresta, na ordem dos passos
│   │   ├── ends.js          # pontas: contato, toco, fila
│   │   ├── end-body.js      # o corpo de cada ponta, que ninguém cobre
│   │   ├── crowded.js       # onde ele e as linhas não cabem, e que vão resolve
│   │   ├── connect.js       # de um toco ao outro, no modo da aresta
│   │   ├── search.js        # caminho mais curto por fora dos nós
│   │   ├── finish.js        # raio dos vértices e curva
│   │   ├── loops.js         # laço
│   │   ├── lanes.js         # linhas no mesmo corredor, lado a lado
│   │   ├── texts.js         # o lugar do texto na linha
│   │   ├── titles.js        # o título do container, que é um nó para as arestas
│   │   └── polyline.js
│   ├── renderer/{index,nodes,edges,edge-end-styles,regions,debug,ensure-el}.js
│   ├── shapes/{outline,perimeter,snap-points}.js # a forma, o contorno e os pontos de contato
│   ├── ui/{action-fab,context-menu,menu-button}.js
│   └── controls/{layers,abstraction,drill,config-editor,yaml-highlight}.js
├── scripts/build-dist.js   # monta dist/ (cópia do conjunto deployável, sem bundler)
├── tests/                   # node --test (Node 22+) — espelha a árvore de src/
├── e2e/                     # Playwright: bootstrap, temas, roteadores, regiões, import/export, …
├── e2e-prod/                # smoke visual contra o deploy publicado
├── exemplos/                # diagramas e configs para importar no app
├── bench/prova/             # a prova: doze diagramas reais, julgados pelo autor
├── bench/dsl/               # a suíte que cobre todas as possibilidades da DSL
├── bench/layout/            # bancada headless de layout (métricas, seeds, layouts externos)
└── dist/                    # (gitignored) saída de `npm run build` — é o que vai pro Pages
```

## Testes

**Unit (Node test runner):**

```bash
node --test $(find tests -name '*.test.js')
```

Roda em poucos segundos e espelha a árvore de `src/`. `tests/docs/` confere as specs e as premissas P7 e P8. É o que se roda antes do push.

**E2E (Playwright):**

```bash
npx playwright install chromium
npx playwright test
```

Leva uns minutos e roda no CI a cada push: o site só é publicado se passar. Dois projetos: `chromium` (1280×800), com tudo, e `mobile-chromium` (Pixel 7), só com os testes de toque e de tela estreita. Cobre bootstrap, temas, tabs DSL/Config, splitter, todos os routers, drill-in, pan/zoom/drag/pinch, persistência localStorage, geometry invariants.

**Smoke contra produção (`e2e-prod`):** valida o deploy publicado (default `https://brunoleos.github.io/tensegrams/`, sobreescritível via `PLAYWRIGHT_BASE_URL`). Sem `webServer` próprio:

```bash
npx playwright test --config=playwright.config.prod.js
```

**A prova (`bench/prova`):** desenha os doze diagramas reais da coleção, barra o que é objetivo e mede o resto, com `node bench/prova/run.mjs`. O veredito é do autor, em [bench/prova/placar.md](bench/prova/placar.md). Para medir a legibilidade sem navegador, e comparar duas versões: `node bench/prova/medir.mjs --salvar antes.json`, e depois `--contra antes.json`.

**A suíte da DSL (`bench/dsl`):** cobre toda chave, forma, âncora e estilo da linguagem, todos os pares de possibilidades, todos os casos de modo × container × região, as cenas reais da prova e cada diagrama de `exemplos/` com cada config de lá, e confere em cada cena o que as specs prometem. A lista do que precisa ser coberto sai das tabelas do leitor da DSL: uma chave nova falha até uma cena a usar.

```bash
node bench/dsl/rodar.mjs --so um,pares           # uns 30 s; sem --so, uns 7 min
node bench/dsl/rodar.mjs --so pares --causa      # a menor combinação que provoca cada falha
node bench/dsl/rodar.mjs --ver "par 22"          # a descrição de uma cena, para abrir no app
node bench/dsl/folha.mjs folha.html --so um      # todas as cenas numa página, com as camadas da depuração
```

O que hoje descumpre a spec está contado em `bench/dsl/limites.json`; o teste não deixa o número subir, e `--fixar` o atualiza depois de um conserto.

**Bancada de layout (`bench/layout`):** roda os layouts do app e layouts externos sobre os mesmos cenários e mede colisão, contenção, cruzamentos, determinismo, assentamento e estabilidade do mapa mental. Não é gate de CI; um teste de fumaça em `tests/bench` garante que ela segue rodando. Detalhes em [bench/layout/README.md](bench/layout/README.md).

```bash
npm run bench:layout -- --scenarios ex:,syn:30 --variants live --seeds 1,2,3
```

## Config

Além da DSL, o painel esquerdo tem uma aba **Config** com dois modos:

- **Estruturado** (default): renderiza o YAML como uma árvore clicável. Cada valor abre um editor do seu tipo (sim ou não, lista, número com mínimo e máximo) e diz o que a chave é. O `×` devolve a chave ao padrão. Um toque no nome de um bloco o recolhe.
- **Texto**: textarea com o YAML cru — útil pra colar configs grandes.

Os dois modos compartilham o mesmo estado: editar num atualiza o outro.

### Separação de responsabilidade — DSL vs config

- **DSL — configs de alto nível.** Estrutura do diagrama (nós, arestas, containers, hierarquia) e regras de comportamento que mudam o *significado* da cena: quais elementos colidem entre si, se uma aresta atravessa a parede de um container, em qual face um anchor pousa, camadas, regiões.
- **Config — todos os números.** Tamanhos, folgas, custos da rota, forças do motor, câmera e toque: cada número que decide o desenho é uma chave, com o padrão e um comentário. No código não fica nenhum (`tests/docs/numbers-guard.test.js` confere e lista as exceções, com o motivo).

### Sobreposição

Regra: **nenhum nó se sobrepõe a outro**, por
padrão — folhas e containers, em cada subdiagrama. Um membro sempre fica
dentro do seu container.

Vale também **contra a regra declarada**: quando uma região rígida ou uma ordem
prende dois nós no mesmo lugar, e não há como ambas valerem, eles ainda se
afastam até caber, e o aviso diz qual regra cedeu. Só a mão da pessoa vence a
não sobreposição (dois nós fixados no mesmo lugar pela sessão). O texto de uma
aresta é um corpo como outro: ninguém o cobre.

- `overlap: [camada]` em **nó** — nós com uma camada em comum, no mesmo
  subdiagrama, podem se sobrepor entre si; quem está fora da camada continua
  separado deles. Dois containers que se sobrepõem levam o conteúdo junto.
- `overlap: [camada]` em **aresta** — a aresta pode passar sobre os nós dessa
  camada.

```yaml
mapa:   { overlap: [fundo] }   # pode ficar sob a nota
nota:   { overlap: [fundo] }
api:    { weight: 1 }          # não cede
cache:  { weight: 0 }          # cede tudo
```

**Pesos.** Cada nó tem um `weight` em [0, 1]; quem não declara usa o padrão da
config (`collision.weight`, 0,5). O que decide quem cede é a **diferença** de
pesos do par (ADR-0021):

```
diff  = pesoX - pesoY
fracX = 0.5 - diff/2        # fração da separação que X absorve
fracY = 0.5 + diff/2
```

Pesos iguais → 50/50; `(1, 0)` → o lado de peso 0 absorve tudo;
`(0.75, 0.25)` → 25% / 75%. Peso fora de [0, 1] é grampeado, com aviso. O
peso não vira massa, então não muda a resposta do nó a outras forças nem ao
arrasto.

Os knobs globais ficam no config:

```yaml
collision:
  nodePad: 1.5 * line
  weight: 0.5        # peso de quem não declara
  avoidNodes: true   # arestas desviam de nós
```

**Roteamento obstacle-aware.** Por padrão, toda aresta desvia dos nós que não são suas pontas (nem ancestrais delas), dos títulos dos containers em que entra e do corpo das pontas das outras, por pathfinding A*, salvo os que estão numa camada de sobreposição da aresta (`overlap`); `collision.avoidNodes: false` desliga o desvio. O desvio é recalculado a cada quadro enquanto couber em `live.routeBudget`; em diagramas maiores, durante o movimento as arestas seguem a rota simples e o desvio é refeito quando o motor assenta.

**O título de um container é um nó para as arestas.** Nenhuma o cruza, também as que saem do container. Quem termina no container pode terminar no título: por fora, na borda; por dentro, no lado de baixo dele. O título é o texto escrito, e a linha pode passar ao lado dele, pelo cabeçalho.

**A aresta é um cabo esticado.** Ela custa o seu comprimento mais uma linha de texto por dobra. Por isso puxa os seus dois nós até eles se alinharem, a rota é a mais barata, e a ponta desliza pelo lado do nó quando isso poupa uma dobra.

Arestas podem se cruzar, mas não correm uma sobre a outra. Cada trecho tem um colisor: os horizontais se separam dos horizontais, e os verticais, dos verticais, a `spacing` um do outro. Se não cabem no corredor, quem está dos dois lados dele se afasta, só naquele eixo. A parede de um container aberto conta como mais uma linha: nenhuma corre em cima dela.

**O texto de uma aresta é um corpo do tamanho do seu retângulo, no lugar em que aparece.** Nunca fica sobre um nó, um título, uma parede, outro texto ou o corpo de uma ponta, e guarda distância dele, seja qual for a camada de sobreposição: `overlap` libera nós e linhas, não o texto. Ele vai para o lugar livre da linha mais perto do meio dela. Se não há, os dois nós se afastam quando a cena para, um texto por vez em cada nó, e a linha passa por ele (`src/layout/room.js`). O texto pode ficar dentro de um container em que a aresta entra; com `text.enter: false`, fica fora. Quem pede espaço não depende do modo da linha: trocar o modo não move nó.

### Modos de roteamento

O modo diz como a aresta dobra, e só isso:

| `mode` | Traçado |
|---|---|
| `manhattan` (padrão) | só trechos horizontais e verticais |
| `straight` | trechos retos em qualquer ângulo, com vértices onde precisa dobrar |
| `curved` | uma curva, sem vértices |

`radius` arredonda os vértices de `manhattan` e `straight`; `0` deixa o canto vivo, e um valor grande faz o `straight` alternar retas e curvas amplas. O seletor da tela troca `router.mode` na config; na descrição, `mode` e `radius` numa aresta valem só para ela.

### Pontas

Como cada aresta encontra o nó, igual em todos os modos:

| Chave | Pergunta | Valores |
|---|---|---|
| `snap` | Em que ponto toca? | `shape` (padrão): os da forma · `any`: qualquer lugar do contorno · `midpoint`, `outerVertex`, `innerVertex` ou uma lista deles · `{ count, from }` · `{ angles: [...] }` |
| `angle` | Quanto pode se afastar da perpendicular? | graus, de `0` (padrão) a `90` (livre) |
| `stub` | Qual o comprimento do trecho reto junto ao nó? | medida; padrão `2 * arrow`; num lugar apertado encolhe, mas nunca a menos que o corpo da ponta |
| `neck` | Quanta linha sempre aparece atrás do desenho? | medida; padrão `0.25 * arrow` |
| `spacing` | Qual a distância entre pontas vizinhas, e entre linhas no mesmo corredor? | medida; padrão `head + 0.5 * arrow`; `0` = podem ficar uma sobre a outra |
| `style` | Que desenho? | os estilos acima |

`arrow` é o tamanho da seta daquela aresta, que cresce com a espessura. `head` é o que se desenha naquela ponta: a seta ou, sem ela, a espessura da linha. `line` também vale.

**O corpo da ponta:** o desenho mais o `neck` no comprimento, e o `spacing` na largura, ou o desenho, se for mais largo. Cada ponta tem o seu: a que não tem desenho ocupa pouco, mesmo com uma seta do outro lado. Como o texto da aresta, é um corpo que ninguém cobre, e a linha das outras arestas passa por fora dele. A ponta procura um contato livre no seu nó; se não há, quem está sobre ela se afasta só o que falta quando a cena para, e o container cresce daquele lado. Entre o corpo e a primeira dobra cabe sempre o arco de `radius`. Na depuração, «Caixas» mostra cada corpo e o colisor de cada trecho.

**Pontos de cada forma** (`snap: shape`): o meio das faces no retângulo e no container; os vértices no losango e na estrela; os dois no polígono; quatro pontos em cruz no círculo. `midpoint` é o meio de um lado, `outerVertex` um vértice saliente, e `innerVertex` um reentrante (o vale da estrela). Um tipo que a forma não tem é ignorado.

**Por ângulo:** `{ count: 3 }` dá três pontos igualmente espaçados a partir do topo; `from` muda o começo. `{ angles: [0, 90, 200] }` é a lista exata. O `0` é o topo, em sentido horário, e o ângulo estica com a forma: `{ count: 4, from: 45 }` são os cantos de qualquer retângulo.

**Quando chegam várias:** no meio de um lado, formam fila centrada nele, na ordem dos destinos. Um lado recebe as que cabem nele, e num vértice cabe uma: quem sobra procura outro contato com lugar, e por isso as saídas de uma decisão se abrem. Quando os lugares acabam, o nó sem `size` cresce do lado cheio; num vértice, ou com `size` declarado, elas se apertam.

Vale o mais específico: config, depois o nó, depois a ponta da aresta.

```yaml
# DSL
connections:
  - [pedido, validar]
validar: { shape: polygon, endpoints: { snap: midpoint, angle: 90 } }  # as pontas neste nó
centro: { shape: circle, endpoints: { snap: { count: 3 } } }
? [pedido, validar]
: { mode: curved, end: { angle: 0, style: outlineArrow } }             # só esta aresta
```

### Regiões

Regiões de atração-repulsão: lugares do
plano que puxam, empurram ou prendem o **centro** dos nós. Declaradas num
bloco `regions:` no topo; o nó entra com `region:` (nome, lista, ou região
anônima inline) e, numa região ordenável, `order:`.

**Não há posição absoluta.** Toda região tem uma âncora (`anchor`), e `x`,
`y`, `from`, `to` são deslocamentos a partir dela (ausentes valem 0). Sem
`anchor`, a região avisa e flutua com os próprios membros. Deslocar a cena
inteira não muda o diagrama (teste `tests/layout/translation-invariance.test.js`).

```yaml
regions:
  nivel1:   { shape: line, y: 0, anchor: members, k: rigid, order: x, draw: true }
  nivel2:   { shape: line, y: 10 * line, anchor: { region: nivel1 }, k: rigid }   # 10 linhas abaixo do nível 1
  proibida: { shape: rect, y: -19 * line, w: 2 * ceo.width, h: 6 * line, anchor: ceo, effect: repel, targets: all }
  orbita:   { shape: ring, r: [12.5 * line, 16 * line], anchor: hub }

ceo:  { region: nivel1, order: 1 }
cto:  { region: nivel1, order: 2 }
dev:  { region: nivel2 }
lado: { region: { shape: point, x: 1.5 * ceo.width, anchor: ceo, k: rigid } }   # sempre 1,5 largura do ceo à direita dele
hub:  {}
```

| Chave | Valores |
|---|---|
| `shape` | `point` · `line` (`y` = horizontal, `x` = vertical, ou `from`/`to`) · `segment` (`from`, `to`) · `circle` (`r`) · `ring` (`r: [interno, externo]`) · `rect` (`w`, `h`) · `frame` (rect + `band`, a faixa junto à borda) · `polygon` (`points: [[x, y], …]`, ao menos 3 vértices, deslocamentos a partir da âncora; côncavo vale) |
| `x`, `y` | deslocamento a partir da âncora (padrão 0): do ponto, do centro do círculo, anel, retângulo ou moldura |
| `effect` | `attract` (padrão) ou `repel` |
| `k` | força plena (padrão 4), ou `rigid` (cumprida quando o motor assenta) |
| `reach` | largura da rampa (comprimento; padrão `7.5 * line`); `0` = degrau |
| `anchor` | id de nó ou container, ou `{ node: id }` (a região anda com ele) · `{ layer: camada }` (centro dos nós da camada de visão) · `{ region: nome }` (o ponto de referência de outra região) · `members` (centro dos próprios membros: a região flutua com eles) · o próprio container, dentro dele (o centro do conteúdo, que pode não ser o da caixa). Não há âncora na cena (P7) |
| `targets` | `all`, ou lista de camadas de visão: age também sobre nós que não declaram a região |
| `order` | `x` ou `y`: os membros com `order` ficam nessa ordem ao longo do eixo, sem se sobrepor nele |
| `draw` | `true` desenha a região (tracejada, no fundo) |
| `parent` | id do container a que a região pertence (padrão: a raiz) |

**Pertinência.** Uma região pertence a **um** container: o de `parent:`, ou a
raiz sem ele; a região escrita dentro do nó é do container do nó. Só é membro
um nó desse container (um nó pode ser membro de várias regiões dele), a
âncora é um nó ou região desse container ou o próprio container, e `targets`
age só nos nós dele. Fora disso sai aviso. Uma região não atravessa
subdiagramas: os passos de raias diferentes não se ordenam juntos.

```yaml
regions:
  fila: { shape: line, y: 0, anchor: members, k: rigid, order: x, parent: dados }
dados: { label: Dados }
db:    { parent: dados, region: fila, order: 1 }
cache: { parent: dados, region: fila, order: 2 }
```

**Perfil** (zona de força do ADR-0011): linear e limitado. Atrair: zero no
núcleo, cresce em linha reta na rampa, `k` além dela. Repelir: `k` no núcleo,
cai em linha reta até zero na borda do alcance. Regra rígida: atrair leva o
centro ao núcleo (num círculo ou retângulo, o nó inteiro fica dentro); repelir
leva para fora do alcance. As forças escalam com a temperatura do motor e se
somam às outras: o equilíbrio emerge do balanço, não é garantido; para
garantir, use `k: rigid`.

O atrator central é uma região interna no mesmo perfil (config
`live.center`/`centerReach`), um por subdiagrama. O
atrator central puxa para o centro da própria cena (a média dos nós quando a
sessão começa), não para um ponto do mundo.
Um container é um corpo no diagrama de cima: regra rígida e
`order` valem para ele como para qualquer nó.

**Regras em conflito.** Quando duas regras não podem valer juntas, o motor não
trava: vence nó fixado na sessão, depois ordem, depois região rígida, depois a
não sobreposição. Entre duas regiões rígidas sem ponto em comum vale a última
do bloco `regions:`. Ao assentar, a barra de diagnóstico avisa (⚠) cada
região rígida, ordem ou não sobreposição que ficou de fora.

### Layer filter

Os chips de layer (segunda linha do header do preview) toggle a visibilidade por tag. O filtro é aplicado no IR (não via CSS): nós escondidos são removidos antes do layout, então o live mode redistribui os que sobraram. Esconder um container não esconde os membros: eles passam ao ancestral visível mais próximo.

**Sem layer = sempre visível por default.** Quando há mistura de nós tagueados e sem tag na mesma view, um chip extra **"(sem camada)"** aparece — togglar ele esconde os untagged.

**Multi-tag (OR-exibir):** um nó com várias layers é visível se PELO MENOS UMA das suas layers estiver visível.

**onHidden em aresta**: `omit` (default — aresta some quando endpoint é filtrado) ou `promote` (aresta reconecta no primeiro ancestral visível).

### Configuração

A config guarda os padrões do desenho e do motor; a exceção de um nó ou de uma aresta vai na descrição. Ela está sempre completa: nasce com o texto abaixo (`src/dsl/config-default.js`, a única fonte dos padrões), e uma chave apagada volta com o seu valor.

```yaml
# Padrões do desenho e do motor. A exceção de um nó ou de uma aresta vai no diagrama.
# line = a altura de uma linha de texto; arrow = o tamanho da seta de cada aresta;
# head = o desenho de cada ponta: a seta ou, sem ela, a espessura da linha.
router:
  # por onde a aresta passa
  mode: manhattan # straight | manhattan | curved
  radius: 0.5 * line # 0 = canto vivo
  clearance: [ 0.95, 0.5, 0.2, 0.05 ] # frações da folga do nó que o desvio tenta, da maior para a menor
  slack: 0.6 # fração da folga que basta a uma linha que não desvia
  finish: 0.25 # fração da folga que o canto, a curva e as linhas vizinhas não invadem
  grazing: 5 # ângulo mínimo entre a linha e o contorno do nó, em graus
  stubShrink: 0.5 # até que fração o toco encolhe num lugar apertado, sem entrar no corpo da ponta
  textGate: 0.25 * line # a que distância do texto a linha se alinha para entrar nele
  textMiddle: 0.25 # beirada do texto por onde a linha não entra, em fração do lado
  sweeps: 3 # repassadas para repartir os vértices de um nó
  rounds: 8 # vezes que straight e curved se refazem porque um texto não coube na linha
cost:
  # quanto cada coisa custa numa rota, em comprimento de linha
  turn: 1 * line # uma dobra
  keep: 1 * line # trocar de ponto de contato com a cena em movimento
  sideways: 1 * line # entrar no texto por um lado e sair por outro que não o oposto
  closer: 15 * line # cada passo de folga mais apertada
  over: 625 * line # passar por cima de alguém
  covered: 6250 * line # a seta sob um nó vizinho
  shared: 625000 * line # mais pontas num contato do que cabem nele
lanes:
  # linhas no mesmo corredor
  over: 0.0625 * line # mais perto que isto, uma está sobre a outra
  together: 0.5 * line # juntas por menos que isto, não se confundem
  window: 4 # até onde uma procura a outra, e quem faz o corredor com ela, em distâncias pedidas
  shrink: 0.85 # quanto a distância encolhe a cada vez que não cabe
  passes: 30 # repassadas de cada vez
  rounds: 12 # vezes que a distância pode encolher
curve:
  # router.mode curved
  lever: 0.5 # quanto a curva de um trecho só segue os tocos
  refine: 4 # vezes que ela se aproxima da linha para não encostar num nó
  samples: 10 # pontos por trecho, para conferir onde ela passa
loop:
  # aresta de um nó para ele mesmo
  reach: 0.6 # quanto se afasta do nó, em fração do menor lado
  pads: 1.2 # e no máximo, em folgas do nó
  least: 0.5 * line # e no mínimo
  fit: 0.75 # fração do vão até o vizinho que ele pode ocupar
  ring: 1.1 * line # entre um laço e o seguinte
endpoints:
  # como a aresta toca o nó
  snap: shape # o padrão de cada forma
  angle: 0 # 0 = perpendicular ao nó, 90 = livre
  stub: 2 * arrow # trecho reto junto ao nó
  neck: 0.25 * arrow # a linha que sempre aparece atrás do desenho da ponta; os dois juntos são o corpo que ninguém cobre
  spacing: head + 0.5 * arrow # entre pontas e entre linhas vizinhas: o que se desenha ali e um vão; 0 = podem se sobrepor
  start: { style: none }
  end: { style: filledArrow }
edge:
  # o traço da aresta
  thickness: 1.5 # em bordas (1 = a mais fina)
  arrow: 8 # tamanho da seta, em espessuras da linha
node:
  # o tamanho e a forma do nó
  width: 9 * line # largura mínima
  height: 3 * line # altura mínima
  padding: 1 * line # do texto à borda
  shapePadding: 0.5 * line # do texto ao contorno, nas formas que não são retângulo
  border: 1 # em bordas
  round: 0.375 * line # raio do canto
  polygon: 6 # lados
  star: 5 # pontas
  starValley: 0.5 # do centro ao vale, em fração do centro à ponta
  circle: 96 # lados do polígono que faz as vezes do círculo na rota
container:
  # a caixa com nós dentro
  header: 1.5 * line # altura do cabeçalho
  padding: 1.5 * line # da borda ao conteúdo
  titleInset: 0.625 * line # da borda ao título
text:
  # as fontes, e o lugar do texto da aresta
  node: 0.8125 * line # tamanho da fonte
  edge: 0.6875 * line # a do texto da aresta
  title: 0.6875 * line # o título do container
  detail: 0.275 * line # a do detalhe
  detailLine: 0.375 * line # altura de uma linha do detalhe
  detailPadding: 0.375 * line # do detalhe à borda
  titleSpacing: 0.04 # entre as letras do título, em fontes
  edgeHeight: 1.25 # altura da caixa do texto da aresta, em fontes
  baseline: 0.36 # do meio do texto à linha de base, em fontes
  cutX: 0.25 * line # recorte da linha ao lado do texto
  cutY: 0.0625 * line # e acima e abaixo dele
  fromNode: 0.25 * line # distância mínima do texto a um nó
  fromLine: 0.125 * line # e a outra linha, a uma parede ou a outro texto
  enter: true # o texto pode ficar dentro de um container em que a aresta entra
  step: 0.25 * line # de quanto em quanto se procura lugar na linha
region:
  # as regiões que não dizem o seu
  reach: 7.5 * line # o reach de quem não o declara
  k: 4 # a força de quem não a declara
  point: 0.375 * line # raio do ponto desenhado
  label: 0.375 * line # do contorno ao nome
collision:
  # ninguém cobre ninguém
  nodePad: 1.5 * line # folga de cada lado do nó
  avoidNodes: true
  weight: 0.5
  tight: 0.25 # até que fração a folga aperta para uma região rígida valer
live:
  # o motor: as forças, o passo e quando ele para
  tension: 8 # quanto a aresta puxa os seus dois nós; 0 = não puxa
  slack: 0.25 * line # a que distância do alinhamento ela começa a afrouxar
  center: 0.004
  centerReach: 125 * line
  damping: 0.82
  collision: true
  collisionK: 0.9
  textGap: 0.25 # folga do texto da aresta, em fração da folga do nó
  textPull: 0.1 # quanto o texto é puxado para o meio do vão
  textReach: 2 * line # até que distância essa força cresce
  textSwitch: 1 * line # o que o texto poupa para trocar de eixo
  substeps: 2 # partes em que cada passo se divide
  velocityCap: 2 * line # o máximo que um nó anda por passo
  restSpeed: 0.00625 * line # abaixo disto por passo, está parado
  restTicks: 20 # passos parado até o motor desligar
  alphaDecay: 0.012
  alphaMin: 0.003
  alphaKick: 0.5
  reflowKick: 0.1
  warmKick: 0.01
  roomKick: 0.04 # calor com que os nós se afastam por uma ponta, uma linha ou um texto sem lugar
  roomEvery: 30 # passos entre um pedido de lugar atendido e o seguinte
  interactionMode: frozen # frozen | flow
  routeBudget: 12 # ms por quadro para as arestas desviarem com a cena em movimento
  routeRetry: 5 # quadros até tentar de novo, dobrando a cada vez
  routeRetryMax: 160 # e no máximo
rules:
  # como as regras que não cabem juntas se resolvem
  tolerance: 0.125 * line # quanto pode faltar numa regra que vale
  passes: 6 # repassadas de todas as regras por passo
  sweeps: 4 # repassadas de uma regra sobre os seus nós
  hurt: 8 # peso de ferir uma regra diante de andar mais
  wary: 12 # repassadas em que anda devagar quem foi posto em cima de alguém
  creep: 0.0625 * line # o quanto ele anda em cada uma
  lost: 120 # repassadas até desistir de uma regra que não cabe
  loosen: 1.5 # com o vão deste tamanho, em folgas, ela volta a ser tentada
seed:
  # onde os nós nascem
  length: 10 * line # distância entre dois nós ligados
  rounds: 60 # iterações até o arranjo de partida
  radius: 11.25 * line # o círculo de partida
  ring: 2.1875 * line # entre um círculo e o seguinte
  rings: 4 # quantos círculos
  turns: 16 # direções em que um nó novo procura lugar
  step: 0.5 # quanto ele se afasta a cada volta, em fração da primeira
view:
  # a câmera e o toque
  seen: 0.03125 * line # diferença menor que isto não se vê, e não muda o desenho
  textFrom: 0.4 # tamanho na tela a partir do qual o texto aparece (1 = o de leitura)
  titleFrom: 0.18 # e o título de um container
  detailFrom: 2.5 # e o detalhe de um nó
  minZoom: 0.1 # o zoom mais afastado
  maxZoom: 8 # vezes o tamanho de leitura do container mais fundo
  deepZoom: 4096 # o teto, com containers muito reduzidos
  fitZoom: 1 # o máximo do botão Ajustar
  fitMargin: 2.5 * line # em volta da cena, ao ajustar
  around: 12.5 * line # o que se desenha além da tela
  inside: 0.6 # fração da tela que um container ocupa para se dizer que se está nele
  wheel: 1.1 # um passo da roda do mouse
  keys: 1.2 # e das teclas + e -
  buttons: 1.25 # e dos botões
  tapMove: 0.3125 * line # quanto o dedo pode andar num toque
  doubleTap: 300 # ms
  longPress: 450 # ms
  buzz: 15 # ms que o celular vibra quando o toque longo vale
debug:
  # as marcas da depuração
  mark: 0.1875 * line # tamanho das marcas
  font: 0.625 * line # tamanho dos nomes e números
  fill: 0.12 # opacidade dos fundos
  faint: 0.45 # e das linhas de apoio
  force: 4 # comprimento da flecha, por unidade de força
```

No painel, cada valor abre um editor do seu tipo, e o × o devolve ao padrão. Chave que o app não lê ou valor que não vale dá aviso, e vale o padrão. Os comprimentos seguem a regra das medidas: citam `line` (ou `arrow`, nas pontas); um número solto dá aviso.

Cada aresta é um cabo esticado: puxa os seus dois nós na horizontal e na vertical, com a mesma força (`tension`) a qualquer distância, e por isso eles se alinham. `center` é a força do atrator central por unidade de distância, até `centerReach`; dali em diante ela é constante. `damping` é a fração da velocidade que sobrevive a cada passo. `live.collision: false` desliga a separação.

### Arrasto

- Arrastar e soltar: o nó volta às forças.
- **Shift + arrastar** (desktop) ou **toque longo e arrastar** (celular): o nó fica fixo onde foi solto, inclusive depois de editar a DSL. Arrastar de novo sem o gesto o devolve às forças.
- Fixar é estado de sessão: a descrição não tem posição absoluta. Um nó fixado não é movido por regra rígida; solto sem o gesto, volta a cumpri-la.
- Por padrão (`interactionMode: frozen`), durante o arrasto os outros nós congelam.

Pra simulação contínua durante o arrasto:

```yaml
live:
  interactionMode: flow
```

## Persistência

DSL + config + escolha de router + tema + estado do drawer + camadas escondidas + container em foco + largura do painel vão pra `localStorage` (chave `tensegrams:dsl-v2`; blobs legados `tensegrams:dsl-v1` e os antigos `whiteboard:dsl-*` da marca anterior são purgados no boot). IR e posicionamento são recomputados no load.

## Famílias de diagrama

O que cada família exige e a situação em 2026-12-29. As três da prova são
fluxograma, arquitetura e máquina de estados; classe UML vem logo depois.

| Família | Precisa de | Situação |
|---|---|---|
| Fluxograma | ordem declarada numa região, texto nas arestas | saídas da decisão uma de cada lado, textos na própria linha |
| Arquitetura, C4, componentes | containers aninhados, arestas que se distinguem | linhas lado a lado; cena densa ainda tem muitos cruzamentos |
| Máquina de estados | laço, paralelas, texto nas arestas | textos na própria linha, linhas lado a lado |
| Classes UML | texto em compartimentos | espera o desenho dos nós compostos |
| Grafo geral, rede | nós, arestas, desvio de nós | arestas desviam de nós; muitas ainda se cruzam |
| Entidade-relacionamento | pé de galinha, texto na aresta | coberta, sem atributos dentro da entidade |
| Mapa mental, radial | região em anel ou ponto | com regiões |
| Árvore, organograma, camadas | uma região reta por nível, ordenada | com regiões e ordem |
| Tabela, matriz, grade | alinhamento em linhas e colunas | com retas rígidas por linha e coluna |
| Conjuntos (Venn, Euler) | camada de sobreposição, nó em mais de um conjunto | parcial: um nó só pertence a um container |
| Raias, BPMN | ordem dos passos através das raias | não coberta: uma região não atravessa containers |
| Sequência | ordem no tempo, ponta num ponto da linha | falta ancoragem por ponto |
| Linha do tempo, Gantt | posição proporcional a um dado | só a ordem |
