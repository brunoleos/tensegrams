# Requisitos do Tensegrams

Critérios de aceite das funcionalidades entregues, recuperados do antigo
Manifest do feat-memory (`.feat-memory/manifest/features/`, no git até o
commit `6c431cd`) e revistos contra o código e as decisões do MVP
([DECISOES.md](DECISOES.md)). Um arquivo só, editado à mão.

**Regra:** um critério só fica aqui se tiver teste ou estiver marcado
**sem teste**. Ao mexer numa funcionalidade, o critério sem teste ganha teste
no mesmo commit. Critério que diverge do código é corrigido no mesmo commit
que muda o código.

Marcas:

- ✅ vale; coberto pelos testes listados na funcionalidade (cobertura conferida
  por funcionalidade, não critério a critério);
- ✏️ texto corrigido em 2026-12-05 para o comportamento atual ou decidido;
- 🔄 muda no MVP (ver a ordem de trabalho em DECISOES.md);
- ⚠️ violado hoje ou sem teste conhecido;
- ❌ sai no MVP.

## Critérios do MVP (transversais)

Valem para todo diagrama, no motor único. São medidos na bancada
(`bench/layout`) e viram teste quando o motor único estiver no ar.

| Id | Critério | Métrica da bancada | Estado |
|---|---|---|---|
| M1 | Nós e containers que compartilham layer não se sobrepõem; filhos sempre dentro do container | viol. colisão = 0; contenção = 0 | ✅ 0 no syn:100, 3 seeds (`tests/layout/container-bodies.test.js`) |
| M2 | Menos cruzamentos de arestas, pela posição dos nós | cruzamentos contra a semente em círculo, mesmas seeds | medido: −32% (syn:100) a −55% (syn:30) com a semente por stress; sem teste automático |
| M3 | Estável ao editar: editar mexe pouco no resto e a simulação para sozinha | Δ warm, reaquecimento, ticks até `end` | ✅ emite `end` (`tests/layout/compile-world.test.js`); syn:100: reabrir desloca até 5,7 px, uma edição 4,4 px (bancada, 3 seeds) |
| M4 | Arestas desviam de nós, mesmo com o diagrama em movimento | aresta×nó | por padrão, de todo nó que não é ponta (`tests/routing/obstacle-route.test.js`); ao vivo até 12 ms por quadro, senão ao assentar |

## F-0001 · DSL → diagrama

Testes: `tests/dsl/parser.test.js`, `tests/dsl/ir.test.js`,
`tests/integration.test.js`, `e2e/01-bootstrap.spec.js`,
`e2e/03-editor-and-tabs.spec.js`, `e2e/11-unified-model.spec.js`.

- ✅ A1. Ao carregar, renderiza o diagrama de exemplo padrão com o tema dark.
- ✅ A2. Editar a DSL re-renderiza o canvas com a nova topologia.
- ✅ A3. `connections:` declara a topologia e, implicitamente, os nós que cita;
  chaves de topo são blocos de atributos por nó.
- ✅ A4. Com YAML válido, a região de erros fica escondida.
- ✏️ A5. Com YAML inválido, o erro aparece na barra de erros e a cena já
  renderizada permanece; ler a DSL nunca lança (`e2e/03-editor-and-tabs.spec.js`,
  `tests/dsl/parser.test.js`).
- ✏️ A6. Avisos da DSL (atributo desconhecido, peso fora da faixa, etc.)
  aparecem na barra, marcados com ⚠ e a linha, sem a cor de erro
  (`e2e/03-editor-and-tabs.spec.js`). Os exemplos do app não geram avisos.

## F-0002 · Motor de layout

Testes: `tests/layout/registry.test.js`, `tests/layout/adapter.test.js`,
`tests/layout/adapters/live.test.js`, `tests/layout/compile-world.test.js`,
`tests/layout/container-bodies.test.js`, `tests/layout/weights-parity.test.js`,
`tests/integration.test.js`, `e2e/05-layouts-and-routers.spec.js`.

- ✏️ A1. Há um motor só, físico e vivo; não há seletor de Layout. (Os motores
  `live` v1, `custom` e `off` saíram em 2026-12-05.)
- ✏️ A2. Nó com `pin` fica no pin (`tests/integration.test.js`).
- ✏️ A3. Nós que compartilham collision layer são separados até não haver
  sobreposição (critério M1).
- ✏️ A4. O motor expõe o contrato de sessão (`positions`, `containers`,
  `bounds`, `on`, `update`, `tick`, `stop`, `alpha`). O modelo de forças é o
  de DECISOES.md (atrator central, atrator-região, forças por tag, reação das
  arestas, colisão por layers); não é mais "só atrator central e arestas
  passivas".

## F-0003 · Estilos de aresta

Testes: `tests/routing/registry.test.js`, `tests/routing/router.test.js`,
`tests/routing/routers/*.test.js`, `e2e/05-layouts-and-routers.spec.js`.

- ✅ A1. O seletor de Roteamento traz `orthogonal` (padrão), `straight` e
  `curved`.
- ✅ A2. Com qualquer estilo, toda aresta da cena produz um path desenhado.
- ✏️ A3. Com `curved`, as arestas são curvas: saem e entram perpendiculares à
  face voltada para o outro nó e fazem um S (`curved.test.js`,
  `e2e/05-layouts-and-routers.spec.js`). Nós alinhados dão curva reta.
- ✏️ A4. `router.cornerRadius` arredonda as dobras das arestas com cantos
  (0 = canto vivo, o padrão) (`edges.test.js`, `e2e/05`).

## F-0004 · Containers e hierarquia

Testes: `tests/dsl/unified-model.test.js`, `tests/controls/drill.test.js`,
`tests/layout/collapse-filter.test.js`, `e2e/11-unified-model.spec.js`,
`e2e/12-container-collapse.spec.js`, `e2e/06-interaction.spec.js`.

- ✅ A1. Um nó vira container quando outro o referencia em `parent:`; não há
  aninhamento nem campo `kind`.
- ✅ A2. Container com `label` mostra o label; sem label, o id.
- ✅ A3. Tap na barra superior colapsa ou expande o conteúdo.
- ✅ A4. Double-tap no corpo dá drill-in; breadcrumb ou Esc voltam.
- ✅ A5. Tap simples no corpo seleciona o nó (não dá drill).

## F-0005 · Collision layers

Testes: `tests/dsl/collision-attrs.test.js`,
`tests/layout/weights-parity.test.js`, `tests/layout/collision.test.js`,
`tests/layout/collision-postpass.test.js`, `tests/routing/obstacle-route.test.js`,
`e2e/09-overlap-and-context.spec.js`, `e2e/18-foreign-node-detour.spec.js`.

- ✅ A1. Dois elementos colidem quando seus conjuntos de tags se intersectam;
  sem tag em comum, não há colisão.
- ✏️ A2. Nós que compartilham layer são separados; cada lado absorve
  0,5 − (seu peso − peso do outro)/2 da separação, com os pesos médios das
  layers compartilhadas.
- ✏️ A3. Aresta com `nodeLayers` desvia dos nós desses grupos, por rota
  calculada (A*), recalculada com o diagrama em movimento.
- ✅ A4. Sobreposição sem layer em comum é tolerada, sem erro.
- ✅ A5. Peso fora de [0, 1] é grampeado e gera aviso.
- ✏️ A6. Intensidades de `attractTo`/`repelFrom` não são pesos de colisão:
  aceitam qualquer valor não negativo (antes eram grampeadas em 1 sem aviso,
  e o exemplo `forces` perdia as forças 2 e 3).

## F-0006 · Filtro de camadas

Testes: `tests/controls/layers.test.js`, `tests/layout/layer-filter.test.js`,
`e2e/09-overlap-and-context.spec.js`.

- ✅ A1. Clicar num chip remove do SVG os nós com a tag (e as arestas
  pendentes); o filtro é aplicado na IR antes do layout.
- ✅ A2. Nó com várias layers fica visível se pelo menos uma estiver visível.
- ✅ A3. Havendo nós com e sem tag, aparece o chip "(sem camada)".
- ✅ A4. Aresta com `onHidden: promote` reconecta no ancestral visível mais
  próximo.
- ✅ A5. Com o default `onHidden: omit`, a aresta pendente é removida.

## F-0007 · Seleção e menu

Testes: `e2e/12-container-collapse.spec.js`, `e2e/06-interaction.spec.js`.

- ✅ A1. Tap num nó o seleciona e expande o FAB com as ações.
- ✅ A2. Tap no fundo limpa a seleção.
- ✅ A3. Container selecionado: FAB e menu de contexto oferecem Entrar,
  Ocultar conteúdo e Limpar seleção.
- ✅ A4. Leaf selecionado: o FAB oferece só Limpar seleção.
- ✅ A5. Botão direito num leaf não mostra menu.

## F-0008 · Pan, zoom, culling e LOD

Testes: `tests/viewport.test.js`, `e2e/06-interaction.spec.js`.

- ✅ A1. Scroll sobre o canvas dá zoom e o HUD atualiza o nível.
- ✅ A2. Arrastar o fundo vazio desloca o viewport.
- ✅ A3. A tecla F reenquadra o conteúdo.
- ✅ A4. O renderer faz culling por viewport e LOD por zoom (labels somem
  abaixo de 0,4; nós viram pontos abaixo de 0,18). Os limiares são constantes,
  não config.

## F-0009 · Arrasto

Testes: `tests/layout/adapters/live.test.js`,
`tests/layout/live-interaction.test.js`, `e2e/06-interaction.spec.js`.

- ✏️ A1. Arrastar e soltar um nó o devolve às forças (não vira pin). Este era
  o comportamento do código; o texto antigo ("vira pin onde caiu") estava
  errado.
- ✅ A2. No modo padrão `interactionMode: frozen`, durante o arrasto os outros
  nós congelam.
- ✅ A3. Arrastar um container pelo header move todos os descendentes.
- ✅ A4. Container colapsado se move como um corpo único.
- ✏️ A5. Com `interactionMode: flow`, nada congela durante o arrasto.
- ✏️ A6. Shift + arrasto (desktop) fixa o nó onde foi solto; o pin sobrevive
  a edições da DSL; arrastar de novo sem o gesto o solta. Testado no motor
  (`live-interaction.test.js`); o gesto em si, sem teste E2E.
- ✏️ A7. Toque longo (450 ms) antes de arrastar (celular) fixa o nó onde foi
  solto; o menu de contexto não abre no toque. Gesto sem teste E2E.
- ✏️ A8. Nó com `pin` na DSL volta ao pin ao ser solto
  (`live-interaction.test.js`, `live.test.js`).

## F-0010 · Abas e destaque de sintaxe

Testes: `tests/editor.test.js`, `tests/controls/yaml-highlight.test.js`,
`e2e/03-editor-and-tabs.spec.js`.

- ✅ A1. A aba DSL é a padrão; alternar mostra a Config.
- ✅ A2. Um overlay colore chaves, números, strings, comentários, o `?` da
  chave composta e palavras-chave, preservando seleção, IME e atalhos.
- ✅ A3. A paleta vem de variáveis CSS `--syntax-*`, redefinidas por tema.
- ✅ A4. O botão de toggle colapsa e expande o editor.

## F-0011 · Config estruturada

Testes: `tests/controls/config-schema.test.js`, `tests/dsl/config.test.js`,
`e2e/10-structured-config.spec.js`.

- ✅ A1. A aba Config abre no modo estruturado, com o seletor de modo.
- ✅ A2. O seletor alterna entre form e YAML cru, com o mesmo estado.
- ✅ A3. O chip `+ chave` adiciona a chave com o default do schema.
- ✅ A4. O botão × remove a chave.
- ✏️ A5. Campos numéricos impõem min/max. O schema expõe só o que o motor lê
  (`live.*`, `collision.nodePad`/`edgePad`); `router.padding` e os knobs de
  rótulo do motor antigo saíram; o default de `collisionK` é 0,9.

## F-0012 · Temas

Testes: `e2e/02-themes.spec.js`.

- ✅ A1. Escolher um tema aplica a paleta (via `data-theme`).
- ✅ A2. O tema escolhido sobrevive ao reload.

## F-0013 · Persistência

Testes: `tests/store.test.js`, `e2e/08-persistence.spec.js`,
`e2e/04-splitter.spec.js`.

- ✅ A1. No reload, DSL, config, router, tema e aba ativa são restaurados do
  localStorage.
- ✅ A2. O estado mora na chave `tensegrams:dsl-v2`; IR e posições são
  recalculados no load.
- ✅ A3. No boot, blobs legados (`tensegrams:dsl-v1`, `whiteboard:dsl-*`)
  são apagados.
- ✏️ A4. Estado salvo com layout `custom` ou `off` abre no motor único, sem
  erro (`tests/store.test.js`).

## F-0014 · Splitter

Testes: `e2e/04-splitter.spec.js`.

- ✅ A1. Arrastar o splitter muda a largura do editor.
- ✅ A2. Com foco, as setas do teclado ajustam a largura.
- ✅ A3. A largura sobrevive ao reload.

## F-0015 · Importar e exportar YAML

Testes: `tests/app/dsl-io.test.js`, `tests/app/download.test.js`,
`e2e/20-import-export.spec.js`.

- ✅ A1. Exportar com a aba DSL ativa baixa a DSL como `.yaml`.
- ✅ A2. Exportar com a aba Config ativa baixa a config.
- ✅ A3. Importar um `.yaml` de DSL atualiza store, editor e canvas.
- ✅ A4. Importar uma config atualiza o store e repopula o form.
- ✅ A5. Importar YAML inválido mostra o erro sem quebrar a aplicação.

## F-0016 · Estilos de ponta

Testes: `tests/renderer/edge-end-styles.test.js`, `tests/dsl/endpoints-attr.test.js`.

- ✅ A1. `[a, b]` e `[b, a]` são a mesma aresta; a ordem só posiciona as
  pontas (`startStyle` em `a`, `endStyle` em `b`).
- ✅ A2. Sem estilos declarados: `startStyle: none`, `endStyle: filledArrow`.
- ✅ A3. Presets: none, filledArrow, outlineArrow, crowfoot, diamond, circle.

## F-0017 · Routing físico antigo ❌

Opt-in por `routing.engine: physics`, deprecated. Sai no MVP (passo 4); fica
até a hipótese C do bake-off ser julgada, como única referência versionada de
arestas como corpos. Testes: `tests/routing/physics/`, `e2e/14`, `e2e/18`,
`e2e/19`. Os critérios antigos (A1–A4) não valem como requisito.

## F-0018 · Overlay de debug e pacote

Testes: `tests/app/debug-export.test.js`, `e2e/15-debug-overlay.spec.js`,
`e2e/17-debug-export.spec.js`.

- ✅ A1. O overlay fica dentro do grupo de pan/zoom e acompanha o conteúdo.
- ✅ A2. Marcas por node layer são diagonais ascendentes, por edge layer
  descendentes, com cor por layer.
- ✅ A3. Exportar o pacote gera JSON com os inputs mais um PNG.
- ✅ A4. Avisos da IR entram no pacote (e também na tela: F-0001 A6).

## F-0019 · Layout mobile

Testes: `e2e/07-mobile.spec.js`.

- ✅ A1. Em viewport mobile, o editor fica abaixo do preview.
- ✅ A2. O toggle do drawer esconde o textarea.
- ✅ A3. Um dedo no fundo desloca o viewport.
- ✅ A4. Pinch de dois dedos dá zoom.
