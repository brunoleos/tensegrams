# Tensegrams — DSL e visualizador de diagramas

SPA standalone para desenhar diagramas via DSL em YAML, com auto-layout e auto-routing pluggáveis. ES modules vanilla, sem bundler; única dep de runtime é `yaml` (npm), carregada no navegador via importmap.

## Rodar localmente

```bash
npm install        # instala yaml (browser usa importmap, Node usa exports.node)
python3 -m http.server 5173 --bind 127.0.0.1
```

Abre `http://127.0.0.1:5173/`. ES modules não funcionam via `file://` — é preciso servir por HTTP.

Em dev **não há passo de build**: o navegador carrega `src/` e o `yaml` (via importmap) direto da raiz do repo.

## Build (deploy)

Como não há bundler, "build" é só montar o **conjunto deployável** em `dist/` — `index.html`, `style.css`, `src/` e a subárvore `node_modules/yaml/browser` (o que o importmap resolve), preservando os caminhos relativos. Fica de fora tudo que não é servido: `tests/`, `e2e/`, `.git/`, o resto de `node_modules/`.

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
   no tamanho natural — dentro de um container, o "100%" dele.
7. **Importar / Exportar**: ao lado das abas **DSL/Config** há dois botões (`⤒` exportar, `⤓` importar) que agem na **aba ativa**. Exportar baixa a DSL ou a config como arquivo `.yaml`; importar carrega um `.yaml` de volta (substitui o conteúdo da aba e re-renderiza). YAML inválido aparece na barra de erros, sem quebrar a cena.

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

Estilos (`style`): `none`, `filledArrow`, `outlineArrow`, `crowfoot`, `diamond`, `circle`. Padrão: `start.style: none`, `end.style: filledArrow` ("seta no destino").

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

### Atributos de aresta

| Chave | Significado |
|---|---|
| `label` | Texto exibido sobre a aresta |
| `viewLayers` | Lista de tags pra filtro de visibilidade |
| `overlap` | Lista de camadas: a aresta pode passar sobre os nós dessas camadas (por padrão, desvia de todo nó que não é ponta) |
| `onHidden` | `omit\|promote` — comportamento quando um endpoint é filtrado |
| `start`, `end` | A ponta: `{ style, angle, collide, size, mode }`. `style` é o desenho (lista acima); os outros sobrescrevem, só nessa ponta, os padrões de endpoint da config (ver Endpoints) |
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
dentro estão em outra escala; ver Escala aninhada) nem fechar um ciclo; nos
dois casos sai um aviso e a dimensão fica automática. Erro numa medida nunca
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
vizinha, contornando um canto do nó por fora. Vários laços no mesmo nó
(`[a, a, 1]`, `[a, a, 2]`…) vão para cantos diferentes — primeiro os que não
encostam em outro nó nem têm arestas para aquele lado — e, a partir do
quinto, crescem em volta dos anteriores. O laço não entra no motor (não puxa
nem empurra o nó) nem no desvio de obstáculos.

### Hierarquia por referência

Containers não são declarados por aninhamento. Um nó vira container quando alguém o referencia em `parent:`.

**Escala aninhada.** Um container com filhos é um **subdiagrama com escala
própria**. No diagrama de cima ele é um corpo como outro qualquer, com o
`size` declarado ou um tamanho automático que cresce com o número de filhos
diretos; o conteúdo é resolvido num mundo só dele e desenhado dentro do
contorno, reduzido para caber (nunca ampliado). Escalas compõem: um nó dois
níveis para dentro está na escala dos dois. Consequências:

- o que acontece dentro de um container (arrastar, reorganizar, recolher)
  não move nada fora dele;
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

**Motor de layout** — um só, físico e vivo (`src/physics/`, compilado da IR por `src/layout/compile-world.js`, exposto pelo adapter `live`). Forças: colisão (todo par se separa, salvo camada de sobreposição; contato proporcional à penetração; containers com filhos são corpos compostos) e regiões de atração-repulsão (`src/layout/regions.js`, `region-engine.js`), inclusive as internas: o atrator central e a coesão de container, no mesmo perfil linear limitado. Assenta sozinho: emite `end` quando nenhum nó se move mais que 0,1 unidade/tick por 20 ticks. Objetivo, critérios e o modelo de arestas em teste: [docs/DECISOES.md](docs/DECISOES.md).

**Edge routers** (`src/routing/routers/`)
- `orthogonal` (padrão) — Manhattan
- `straight` — linha reta
- `curved` — Bezier

O motor implementa o contrato de sessão de `src/layout/adapter.js` — eventos `tick`/`end`, `update` (arrasto), `tick()`, `stop`, `alpha`, `userPins`.

## Carregamento seletivo

O renderer faz **culling por viewport** (só desenha elementos dentro do retângulo visível, com margem) e **detalhe por tamanho na tela** (zoom × escala do subdiagrama, por elemento): o rótulo da folha some abaixo de 0,4, o título do container abaixo de 0,18, e o `detail` do nó aparece a partir de 2,5. O layout é o mesmo em qualquer aproximação.

## Estrutura

```text
.
├── index.html               # importmap: yaml → node_modules/yaml/browser
├── style.css
├── README.md
├── AGENTS.md                # instruções canônicas para agentes
├── package.json             # deps: yaml; devDeps: @playwright/test, pngjs
├── playwright.config.js     # E2E local (http.server na porta 5179)
├── playwright.config.prod.js # smoke contra deploy externo (GitHub Pages)
├── src/
│   ├── main.js              # loader fino → app/boot
│   ├── editor.js            # textarea + overlay de highlight
│   ├── store.js             # estado da UI + persistência localStorage
│   ├── viewport.js          # pan/zoom/culling
│   ├── version.js           # build metadata (SHA carimbado no deploy)
│   ├── app/{boot,pipeline,wiring,gestures,console-buffer,debug-export,download,dsl-io}.js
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
│   │   ├── stress-seed.js   # semente de cold start por stress
│   │   ├── regions.js       # zonas das regiões e perfil de força (puro)
│   │   ├── region-engine.js # regiões no motor: força, regra rígida, ordem
│   │   └── adapters/live/index.js
│   ├── physics/             # world, solver, integrator, collision, spatial-grid,
│   │                        # contributors/connectivity-spring
│   ├── routing/
│   │   ├── {router,registry,geometry,crossings,face-select}.js
│   │   ├── {anchor-utils,clip-anchors,obstacle-route,loops}.js
│   │   ├── endpoints.js     # pontas: contorno, ângulo, toco, colisor
│   │   ├── routers/{straight,orthogonal,curved}.js
│   │   └── physics/{index,solver,bodies,constraints,topology,warm-start,forces,forces-edge-central,forces-endpoint-bbox}.js
│   ├── renderer/{index,nodes,edges,edge-end-styles,collision-debug,ensure-el}.js
│   ├── shapes/outline.js   # contorno do nó (forma declarada)
│   ├── shapes/perimeter.js # o contorno percorrido por comprimento (pontas deslizam nele)
│   ├── ui/{action-fab,context-menu,menu-button}.js
│   └── controls/{layers,abstraction,drill,config-editor,config-schema,yaml-highlight}.js
├── scripts/build-dist.js   # monta dist/ (cópia do conjunto deployável, sem bundler)
├── tests/                   # node --test (Node 22+) — espelha a árvore de src/
├── e2e/                     # Playwright (19 specs): bootstrap, temas, layouts×routers, import/export, …
├── e2e-prod/                # smoke visual contra o deploy publicado
├── bench/layout/            # bancada headless de layout (métricas, seeds, layouts externos)
└── dist/                    # (gitignored) saída de `npm run build` — é o que vai pro Pages
```

## Testes

**Unit (Node test runner):**

```bash
node --test $(find tests -name '*.test.js')
```

Cobertura ampla: parser, IR builder, todos os layouts/routers, solver físico de routing, projeção de abstração, store, renderer (com mock de DOM), LOD/culling, endpoint styles, import/export, integração end-to-end. ~751 casos em ~72 arquivos (espelhando a árvore de `src/`).

**E2E (Playwright):**

```bash
npx playwright install chromium
npx playwright test
```

Dois projetos: `chromium` (1280×800) e `mobile-chromium` (Pixel 7). Cobre bootstrap, temas, tabs DSL/Config, splitter, todos os routers, drill-in, pan/zoom/drag/pinch, persistência localStorage, geometry invariants.

**Smoke contra produção (`e2e-prod`):** valida o deploy publicado (default `https://brunoleos.github.io/tensegrams/`, sobreescritível via `PLAYWRIGHT_BASE_URL`). Sem `webServer` próprio:

```bash
npx playwright test --config=playwright.config.prod.js
```

**Bancada de layout (`bench/layout`):** roda os layouts do app e layouts externos sobre os mesmos cenários e mede colisão, contenção, cruzamentos, determinismo, assentamento e estabilidade do mapa mental. Não é gate de CI; um teste de fumaça em `tests/bench` garante que ela segue rodando. Detalhes em [bench/layout/README.md](bench/layout/README.md).

```bash
npm run bench:layout -- --scenarios ex:,syn:30 --variants live,live+spring --seeds 1,2,3
```

## Config

Além da DSL, o painel esquerdo tem uma aba **Config** com dois modos:

- **Estruturado** (default): renderiza o YAML como uma árvore clicável. Cada valor abre um popover com o editor apropriado (toggle, dropdown, número com min/max). Adicionar/remover chaves via botões `+`/`×`.
- **Texto**: textarea com o YAML cru — útil pra colar configs grandes.

Os dois modos compartilham o mesmo estado: editar num atualiza o outro.

### Separação de responsabilidade — DSL vs config

- **DSL — configs de alto nível.** Estrutura do diagrama (nós, arestas, containers, hierarquia) e regras de comportamento que mudam o *significado* da cena: quais elementos colidem entre si, se uma aresta atravessa a parede de um container, em qual face um anchor pousa, camadas, regiões.
- **Config — configs de baixo nível.** Knobs algorítmicos do motor que não afetam topologia nem regra visível: feel da animação (`center`, `damping`, `collisionK`, resfriamento), `collision.nodePad`.

### Sobreposição

Regra (docs/ESPECIFICACAO.md, S1–S5): **nenhum nó se sobrepõe a outro**, por
padrão — folhas e containers, em cada subdiagrama. Um membro sempre fica
dentro do seu container.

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
  nodePad: 0.75 * line
  weight: 0.5        # peso de quem não declara
  avoidNodes: true   # arestas desviam de nós
```

**Roteamento obstacle-aware.** Por padrão, toda aresta desvia dos nós que não são suas pontas (nem ancestrais delas), por pathfinding A*, salvo os que estão numa camada de sobreposição da aresta (`overlap`); `collision.avoidNodes: false` desliga o desvio. O desvio é recalculado a cada quadro enquanto couber em 12 ms; em diagramas maiores, durante o movimento as arestas seguem a rota simples e o desvio é refeito quando o motor assenta.

Arestas não têm regra entre si — podem se cruzar.

### Endpoints

Cada ponta de aresta toca o contorno da forma do nó e chega dentro de um
**ângulo** máximo em relação à normal do contorno. Quando a perna não cabe
no ângulo, ganha um **toco** curto na direção permitida. A ponta tem um
**colisor** circular, do tamanho da seta (cresce com a espessura): colide
com as outras pontas e com os nós vizinhos, e a ponta **desliza** pelo
contorno do próprio nó para se livrar — nunca empurra nó. Assim, arestas
paralelas não correm uma sobre a outra. Quinas não recebem ponta.

| Parâmetro | Valores |
|---|---|
| `collide` | `true` (padrão) / `false` — se o colisor colide |
| `angle` | graus, de `0` (a normal; padrão) a `90` |
| `size` | coeficiente do tamanho da ponta (padrão `1`: o diâmetro é o comprimento da seta) |
| `mode` | só no ortogonal: `stub` (padrão; toco na normal, o resto ortogonal) ou `rigid` (a ponta segue a orientação da aresta; o ângulo não se aplica) |

Por roteador: no **reto**, a ponta primeiro desliza até a reta caber no
ângulo, senão toco; no **curvo**, o ponto de controle sai na direção
permitida; no **ortogonal**, conforme `mode`.

```yaml
# config
router:
  endpoints: { collide: true, angle: 0, size: 1 }   # padrão de todos
  straight:
    endpoints: { angle: 30 }                        # só no reto
  orthogonal:
    endpoints: { mode: rigid }
```

```yaml
# DSL: por ponta
connections:
  - [a, b]
? [a, b]
: { start: { style: circle, collide: false }, end: { style: filledArrow, angle: 45 } }
```

### Regiões

Regiões de atração-repulsão (docs/ESPECIFICACAO.md, seção 6): lugares do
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
| `k` | força plena (padrão 4), ou `rigid` (regra que sempre vale) |
| `reach` | largura da rampa (comprimento; padrão `7.5 * line`); `0` = degrau |
| `anchor` | id de nó ou container, ou `{ node: id }` (a região anda com ele) · `{ layer: camada }` (centro dos nós da camada de visão) · `{ region: nome }` (o ponto de referência de outra região) · `members` (centro dos próprios membros: a região flutua com eles) · o próprio container, dentro dele (centro do container). Não há âncora na cena (P7) |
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
trava: vence a de maior precedência (fixar na sessão, depois regiões rígidas e
ordem, depois a não sobreposição; ESPECIFICACAO seção 9). Ao assentar, a barra
de diagnóstico avisa (⚠) cada regra que ficou de fora: duas regiões rígidas de
um nó sem ponto em comum (vale a declarada por último), nó fixado fora da sua
região rígida, ordem invertida, nós sobrepostos sem camada de sobreposição em
comum.

### Layer filter

Os chips de layer (segunda linha do header do preview) toggle a visibilidade por tag. O filtro é aplicado no IR (não via CSS): nós escondidos são removidos antes do layout, então o live mode redistribui os que sobraram. Esconder um container esconde toda sua subtree.

**Sem layer = sempre visível por default.** Quando há mistura de nós tagueados e sem tag na mesma view, um chip extra **"(sem camada)"** aparece — togglar ele esconde os untagged.

**Multi-tag (OR-exibir):** um nó com várias layers é visível se PELO MENOS UMA das suas layers estiver visível.

**onHidden em aresta**: `omit` (default — aresta some quando endpoint é filtrado) ou `promote` (aresta reconecta no primeiro ancestral visível).

### Knobs do motor

```yaml
live:
  center: 0.012
  centerReach: 125 * line
  damping: 0.82
  collision: true
  interactionMode: frozen
collision:
  nodePad: 0.75 * line
router:
  cornerRadius: 0.5 * line
```

`center` (atrator central: força por unidade de distância até `centerReach`, depois constante) e `damping` controlam o *feel* da animação; `collision: false` desliga a separação. Os comprimentos da config (`centerReach`, `nodePad`, `cornerRadius`) seguem a regra das medidas: são escritos em `line` (`0.75 * line`); número solto dá aviso e vale o padrão. No modo estruturado, o editor desses campos é o coeficiente de `line`. Chaves desconhecidas são preservadas (forward-compat).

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

## Status

Migração da DSL e do config para YAML concluída (hard cut, v1 → v2). Suítes: **751/751 unit** verdes; **e2e** com 233 specs ativos + 7 skip (240 no total) nos dois projetos — verde sob a política de retry do CI (`retries: 1`). Rodando local sem retry, specs sensíveis a timing/snapshot golden podem precisar de re-run (a suíte roda sequencial de propósito).

Próximos passos abertos:
- Editor estruturado para a DSL (espelho do que existe pra config): chips por nó / por aresta com schema-driven popovers.
- Mais presets de ponta de aresta sob demanda.
