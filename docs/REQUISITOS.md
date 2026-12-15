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
- 🐞 bug conhecido: há teste que o expõe, marcado `skip: 'bug: …'` (node) ou
  `test.fixme` (Playwright), e ele passa a valer quando o bug for corrigido.

Auditoria de 2026-12-05 (testes lidos um a um e teste de mutação,
`node scripts/mutate.mjs`): onde o critério cita testes, eles falham se o
comportamento quebrar; os critérios marcados 🐞 ou ⚠️ dizem o que falta.
- ❌ sai no MVP.

## Critérios do MVP (transversais)

Valem para todo diagrama, no motor único. São medidos na bancada
(`bench/layout`) e viram teste quando o motor único estiver no ar.

| Id | Critério | Métrica da bancada | Estado |
|---|---|---|---|
| M1 | Nenhum nó ou container se sobrepõe a outro, salvo camada de sobreposição em comum; filhos sempre dentro do container | viol. colisão = 0; contenção = 0 | ✅ irmãos separados em todos os níveis e filhos dentro do interior do container (`tests/layout/nested.test.js`, `tests/layout/adapters/live.test.js`). A contenção vale por construção (o conteúdo é enquadrado no interior do container) |
| M2 | Menos cruzamentos de arestas, pela posição dos nós | cruzamentos contra a semente em círculo, mesmas seeds | ✅ medido: −32% (syn:100) a −55% (syn:30) com a semente por stress; teste: syn:30, 3 seeds, ≥ 20% menos que o círculo (`tests/layout/seed-and-spawn.test.js`) |
| M3 | Estável ao editar: editar mexe pouco no resto e a simulação para sozinha | Δ warm, reaquecimento, ticks até `end` | ✅ emite `end` (`tests/layout/compile-world.test.js`); nó novo nasce em lugar livre (`tests/layout/seed-and-spawn.test.js`); no app, acrescentar um nó ao exemplo `containers` desloca os outros < 25 px (`e2e/22-mvp-edit-and-detour.spec.js`); syn:100: reabrir desloca até 5,7 px, uma edição 4,4 px (bancada, 3 seeds) |
| M4 | Arestas desviam de nós, mesmo com o diagrama em movimento | aresta×nó | ✅ por padrão, de todo nó que não é ponta, nos três estilos, também durante o arrasto (`tests/routing/obstacle-route.test.js`, `tests/integration.test.js`, `e2e/22-mvp-edit-and-detour.spec.js`); ao vivo até 12 ms por quadro, senão ao assentar. O ortogonal (o padrão) roteia entre stubs perpendiculares às faces: antes, `enforcePerpendicularLegs` desfazia o desvio (corrigido em 2026-12-05) |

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

Testes: `tests/layout/registry.test.js`,
`tests/layout/adapters/live.test.js`, `tests/layout/compile-world.test.js`,
`tests/layout/nested.test.js`, `tests/layout/weights-parity.test.js`,
`tests/layout/seed-and-spawn.test.js`,
`tests/layout/engine-observables.test.js`, `tests/physics/solver-schedule.test.js`,
`tests/integration.test.js`, `e2e/05-layouts-and-routers.spec.js`.

- ✏️ A1. Há um motor só, físico e vivo; não há seletor de Layout. (Os motores
  `live` v1, `custom` e `off` saíram em 2026-12-05.)
- ✏️ A2. Nó num ponto rígido (`region: { shape: point, x, y, k: rigid }`,
  o antigo `pin`) fica no ponto (`tests/integration.test.js`,
  `tests/dsl/regions-ir.test.js`).
- ✏️ A3. Nós que compartilham collision layer são separados até não haver
  sobreposição (critério M1).
- Observáveis da sessão (`bounds`, energia cinética finita com nó pinado,
  limite de velocidade com nós empilhados de verdade):
  `tests/layout/engine-observables.test.js`.
- ✏️ A4. O motor expõe o contrato de sessão (`positions`, `containers`,
  `bounds`, `on`, `update`, `tick`, `stop`, `alpha`, `regions`). O modelo de
  forças: colisão, regiões (inclusive as internas: atrator central e coesão
  de container, no perfil linear limitado) e, opcional, a reação das arestas
  (mola). Forças por tag (`attractTo`/`repelFrom`) saíram em 2026-12-09.

## F-0003 · Estilos de aresta

Testes: `tests/routing/registry.test.js`, `tests/routing/router.test.js`,
`tests/routing/routers/*.test.js`, `e2e/05-layouts-and-routers.spec.js`.

- ✅ A1. O seletor de Roteamento traz `orthogonal` (padrão), `straight` e
  `curved`.
- ✅ A2. Com qualquer estilo, toda aresta da cena produz um path desenhado.
- ✏️ A3. Com `curved`, as arestas são curvas: saem e entram perpendiculares à
  face voltada para o outro nó, com as tangentes para fora, nos dois eixos e
  nos dois sentidos, e fazem um S (`curved.test.js`,
  `e2e/05-layouts-and-routers.spec.js`). Nós alinhados dão curva reta. O
  desvio de uma curva vira spline Catmull-Rom com tangente contínua
  (`edges.test.js`).
- ✏️ A4. `router.cornerRadius` arredonda as dobras das arestas com cantos
  (0 = canto vivo, o padrão) (`edges.test.js`, `e2e/05`).
- ✅ A5. Laço (`[a, a]`): sai e volta ao contorno do nó por um arco do lado de
  fora de um canto, sem cruzar o nó, nos três roteadores, com rótulo e ponta
  (`tests/routing/loops.test.js`, `e2e/27-loop.spec.js`). Vários laços vão
  para cantos diferentes, primeiro os que não encostam em outro nó nem têm
  arestas para aquele lado; a partir do quinto, crescem em anéis. Acompanha
  o tamanho do nó (escala do subdiagrama).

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

## F-0005 · Sobreposição e pesos

Testes: `tests/dsl/collision-attrs.test.js`,
`tests/layout/weights-parity.test.js`, `tests/layout/collision.test.js`,
`tests/layout/nested.test.js`, `tests/routing/obstacle-route.test.js`,
`tests/layout/engine-observables.test.js`, `e2e/09-overlap-and-context.spec.js`,
`e2e/22-mvp-edit-and-detour.spec.js`.

- ✏️ A1. Por padrão nenhum nó se sobrepõe a outro (folha, container, folha
  com container alheio); nós com camada de sobreposição (`overlap`) em comum
  podem se sobrepor, e quem está fora da camada continua separado deles
  (`live.test.js`, `collision.test.js`, `physics/collision.test.js`). Mudou
  em 2026-12-07 (ESPECIFICACAO S1–S3); antes, só se separavam nós com
  `nodeLayers` em comum.
- ✏️ A2. Cada lado de uma separação absorve 0,5 − (seu peso − peso do
  outro)/2; o peso é o `weight` do nó, ou o padrão `collision.weight` (0,5).
  Vale entre folhas e entre container e folha (`weights-parity.test.js`): o
  container é um corpo no diagrama de cima.
- ✏️ A3. A aresta desvia de todo nó que não é ponta, por rota calculada
  (A*), recalculada com o diagrama em movimento, salvo os nós numa camada de
  sobreposição da aresta (`obstacle-route.test.js`: rota ótima, sem
  atravessar obstáculo, folga `nodePad`; `integration.test.js`;
  `e2e/18-foreign-node-detour.spec.js`, no app, com o diagrama assentado).
- ✏️ A4. A sobreposição se decide em cada subdiagrama, entre os nós dele:
  irmãos não se sobrepõem em nenhum nível (`nested.test.js`). Containers na
  mesma camada de sobreposição levam o conteúdo junto (ESPECIFICACAO S3a,
  revista em 2026-12-12).
- ✏️ A5. `weight` fora de [0, 1] é grampeado e gera aviso; `nodeLayers` gera
  aviso com a migração (`collision-attrs.test.js`).
- ❌ A6. `attractTo`/`repelFrom` saíram em 2026-12-09 (viraram regiões
  ancoradas numa camada; ver F-0020).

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
`tests/layout/live-interaction.test.js`, `e2e/06-interaction.spec.js`,
`e2e/21-drag-pin.spec.js`.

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
  (`live-interaction.test.js`) e no app (`e2e/21-drag-pin.spec.js`).
- ✏️ A7. Toque longo (450 ms) antes de arrastar (celular) fixa o nó onde foi
  solto (`e2e/21-drag-pin.spec.js`, com eventos de toque sintéticos); o menu
  de contexto não abre no toque: ⚠️ sem teste.
- ✏️ A8. Nó num ponto rígido da DSL volta ao ponto ao ser solto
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
  (`live.*`, `collision.*`); `router.padding`, `collision.edgePad` e os knobs
  de rótulo do motor antigo saíram; o default de `collisionK` é 0,9.

## F-0012 · Temas

Testes: `e2e/02-themes.spec.js`.

- ✅ A1. Escolher um tema aplica a paleta (via `data-theme`; o fundo muda).
- ✅ A2. O tema escolhido sobrevive ao reload.

## F-0013 · Persistência

Testes: `tests/store.test.js`, `e2e/08-persistence.spec.js`,
`e2e/04-splitter.spec.js`.

- ✅ A1. No reload, DSL, config, router, tema e aba ativa são restaurados do
  localStorage.
- ✅ A2. O estado mora na chave `tensegrams:dsl-v2`; IR e posições são
  recalculados no load.
- ✅ A3. No boot, blobs legados (`tensegrams:dsl-v1`, `whiteboard:dsl-*`)
  são apagados (`tests/store.test.js`; antes sem teste).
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

Testes: `tests/renderer/edge-end-styles.test.js`, `tests/dsl/ir.test.js`.

- ✅ A1. `[a, b]` e `[b, a]` são a mesma aresta; a ordem só posiciona as
  pontas (`start:` em `a`, `end:` em `b`).
- ✅ A2. Sem estilos declarados: `start.style: none`, `end.style:
  filledArrow`; estilo desconhecido avisa e fica o padrão.
- ✅ A3. Presets: none, filledArrow, outlineArrow, crowfoot, diamond, circle.

## F-0017 · Routing físico antigo — removido

Saiu em 2026-12-13 (corte seco, passo 4 do MVP). A última versão com ele é o
commit `933567f`, referência da hipótese C.
Testes: `tests/dsl/ir.test.js`, `tests/dsl/config.test.js`.

- ✅ A1. `options.routing` na DSL cai no aviso de opção desconhecida.
- ✅ A2. `snap` e `snapGroups` no nó e `edgeLayers`, `style` e `endpoints` na
  aresta caem no aviso de atributo desconhecido.

## F-0018 · Overlay de debug e pacote

Testes: `tests/app/debug-export.test.js`, `e2e/15-debug-overlay.spec.js`,
`e2e/17-debug-export.spec.js`.

- ✅ A1. O overlay fica dentro do grupo de pan/zoom e acompanha o conteúdo.
- ✅ A2. Uma marca diagonal ascendente por camada de sobreposição (no nó e na
  aresta), com cor por camada.
- ✅ A3. Exportar o pacote gera JSON com os inputs mais um PNG.
- ✅ A4. Avisos da IR entram no pacote (e também na tela: F-0001 A6).

## F-0019 · Layout mobile

Testes: `e2e/07-mobile.spec.js`.

- ✅ A1. Em viewport mobile, o editor fica abaixo do preview.
- ✅ A2. O toggle do drawer esconde o textarea.
- ✅ A3. Um dedo no fundo desloca o viewport.
- ✅ A4. Pinch de dois dedos dá zoom.

## F-0020 · Regiões e ordem

Testes: `tests/layout/regions.test.js`, `tests/layout/region-engine.test.js`,
`tests/layout/regions-world.test.js`, `tests/dsl/regions-ir.test.js`,
`tests/renderer/regions.test.js`, `tests/layout/translation-invariance.test.js`,
`tests/layout/conflicts.test.js`, `tests/layout/nested.test.js`,
`e2e/23-regions.spec.js`, `e2e/28-rule-conflicts.spec.js`.

- ✅ A1. Bloco `regions:` com zonas point, line, segment, circle, ring, rect,
  frame e polygon (côncavo vale); erro de forma ou parâmetro vira aviso e a
  região é ignorada.
- ✅ A2. O nó entra com `region:` (nome, lista ou região anônima inline);
  região desconhecida gera aviso.
- ✅ A3. Perfil linear limitado: atrair é zero no núcleo, cresce na rampa e
  satura em `k`; repelir é `k` no núcleo e cai até zero no alcance; `reach: 0`
  é degrau.
- ✅ A4. `k: rigid`: atrair leva o centro ao núcleo (num círculo ou
  retângulo, o nó inteiro dentro); repelir leva para fora do alcance.
- ✅ A5. Toda região tem âncora, e `x`, `y`, `from`, `to` são deslocamentos a
  partir dela: um nó ou container (a região anda com ele, inclusive no
  arrasto), o centro de uma camada de visão, o ponto de referência de outra
  região, `members` (centro dos próprios membros) ou, dentro de um
  container, o próprio container (deslocamentos a partir dele valem como
  declarados). Sem `anchor`: aviso, e a região flutua com os membros.
  Não há âncora na cena (P7). Âncora inexistente e ciclo de âncoras entre
  regiões: aviso.
- ✅ A6. `targets: all` ou camadas: a região age sobre nós que não a declaram.
- ✅ A7. Ordem: numa região com `order: x|y`, os nós com `order` ficam na
  ordem declarada ao longo do eixo, separados nele, também depois de um
  arrasto que tenta invertê-la; nascem já ordenados.
- ✅ A8. `draw: true` desenha a região (tracejada, no fundo; cor pelo efeito).
- ✅ A9. O atrator central e a coesão de container são regiões internas no
  mesmo perfil; dentro do alcance, a mesma força de antes.
- ✅ A10. `pin`, `constraint`, `attractTo`, `repelFrom` saíram (corte seco):
  caem no aviso de atributo desconhecido.
- ✅ A11. Regra rígida com ação e reação: a correção é repartida entre o nó
  e a âncora (pesos; âncora imóvel ou de peso 1 não recua; âncora `members`
  não desloca o centro do grupo), e um conjunto espremido não faz a cena
  fugir (`tests/layout/regions-world.test.js`).
- ✅ A12. Regra rígida e `order` valem para container com filhos (é um
  corpo no diagrama de cima), sem aviso (`tests/layout/nested.test.js`).
- ✅ A13. Não há posição absoluta (ESPECIFICACAO P7): deslocar a cena inteira
  desloca o resultado pelo mesmo vetor, nos exemplos, com nó fixado na
  sessão e com cada tipo de âncora; um nó sozinho, longe da origem, fica
  onde nasceu.
- ✅ A14. Nó arrastado ou fixado na sessão não é movido por regra rígida;
  um ponto rígido ancorado num nó mantém a posição relativa exata sem a
  cena deslizar.
- ✅ A15. Regras que não podem valer juntas avisam (⚠) quando o motor
  assenta, sem travar o posicionador (ESPECIFICACAO R7, T4, seção 9):
  regiões rígidas de um nó sem ponto em comum (vale a declarada por
  último), nó fixado na sessão fora da sua região rígida (fixar vence),
  ordem invertida e nós sobrepostos sem camada de sobreposição em comum.
  Corrigir a descrição tira o aviso.
- ✅ A16. A região pertence a um container (`parent:`; sem ele, à raiz; a
  escrita no nó, ao container do nó). Nó de outro container que a declara:
  aviso, e fica fora dela; âncora fora do container: aviso, e a região
  flutua com os membros; `parent` que não é container: aviso, e a região é
  ignorada. A região só age no subdiagrama do seu container, `targets`
  inclusive.

## F-0021 · Medidas sem pixels

Testes: `tests/dsl/expr.test.js`, `tests/dsl/text-metrics.test.js`,
`tests/dsl/measures.test.js`, `tests/dsl/measures-ir.test.js`,
`tests/dsl/config.test.js`, `tests/docs/p8-guard.test.js`,
`tests/renderer/nodes.test.js`, `tests/renderer/edges.test.js`,
`e2e/24-measures.spec.js`, `e2e/09-overlap-and-context.spec.js`,
`e2e/10-structured-config.spec.js`.

- ✅ A1. Bloco `vars:`: nome → número ou expressão; variável cita variável
  em qualquer ordem; ciclo, nome reservado ou inválido geram aviso.
- ✅ A2. Expressões com `+ - * /`, parênteses, `min`, `max`, `line`,
  variáveis e `id.width` / `id.height`; erro de sintaxe, nome inexistente e
  divisão por zero geram aviso com a causa.
- ✅ A3. Sem `size`, o nó tem o tamanho do texto mais a margem, nunca menor
  que o mínimo; rótulo de várias linhas cresce na altura; no navegador o
  texto cabe dentro do nó.
- ✅ A4. `size: [l, a]` aceita número, expressão ou `auto` por dimensão;
  referência ao tamanho de outro nó, em cadeia e fora de ordem.
- ✅ A5. Ciclo de tamanhos e referência a container com filhos: aviso, e a
  dimensão fica automática.
- ✅ A6. Medidas de região, `padding`, `border` e `thickness` aceitam
  expressão; inválida: aviso e vale o padrão.
- ✅ A7. `border` muda a espessura da borda do nó e `thickness` a do traço da
  aresta, no desenho.
- ✅ A8. Comprimento em número solto (um `size` ou um `x` escrito só com um
  número, ou a soma `2 * line + 4`) gera aviso de "número solto seria um pixel" e vale o
  padrão; espessura com `line` gera aviso; o `0` literal vale.
- ✅ A9. Na config, `nodePad`, `cornerRadius` e `centerReach` são escritos
  em `line`; número solto ou referência que não é `line` avisam e valem o
  padrão; o painel estruturado edita o coeficiente e grava `n * line`.
- ✅ A10. Nenhuma DSL do repositório (exemplos, README, docs, testes, E2E)
  tem comprimento em número solto nem âncora na cena, salvo as marcadas
  `p8: de propósito` (os testes do próprio aviso).

## F-0022 · Escala aninhada

Testes: `tests/layout/nested.test.js`, `tests/layout/stress-seed.test.js`,
`tests/dsl/measures.test.js`,
`tests/renderer/nodes.test.js`, `tests/renderer/edges.test.js`,
`tests/routing/obstacle-route.test.js`, `e2e/25-nested-scale.spec.js`.

- ✅ A1. O container tem no diagrama de cima o `size` declarado, ou um
  tamanho automático que cresce com o número de filhos diretos (netos não
  contam).
- ✅ A2. O conteúdo fica dentro do interior do container (contorno menos
  cabeçalho e folga), reduzido por um fator ≤ 1 e centrado; conteúdo menor
  que o interior não é ampliado.
- ✅ A3. Escalas compõem: o tamanho desenhado de um nó é o tamanho local
  vezes a escala do nível; dois níveis para dentro, o produto dos fatores.
- ✅ A4. Dentro não move fora: acrescentar um filho (container de tamanho
  declarado), arrastar um filho ou recolher o container não desloca o
  container nem os nós de fora.
- ✅ A5. Arrasto em qualquer nível: o nó fica sob o cursor; durante o
  arrasto o enquadramento do nível fica congelado; arrastar o container leva
  o conteúdo; fixar ao soltar vale dentro de um container e atravessa a
  edição.
- ✅ A6. A aresta vive na escala do subdiagrama que contém as duas pontas:
  traço, texto, raio dos cantos e folgas do desvio nessa escala.
- ✅ A7. Região com membros dentro de um container vale lá dentro e é
  desenhada na escala de lá; âncora em outro subdiagrama gera aviso.
- ✅ A9. Ao nascer, o conteúdo de um container fica virado para os vizinhos
  de fora (rotação ou espelho da semente; `tests/layout/stress-seed.test.js`,
  `tests/layout/nested.test.js`); numa edição, fica como estava.
- ✅ A8. No app: o nó de dentro é desenhado na escala do nível; o texto
  pequeno demais na tela some e reaparece ao aproximar; o título do
  container fica.

## F-0023 · Zoom sem porcentagem e detalhe de perto

Testes: `tests/app/view-location.test.js`, `tests/viewport.test.js`,
`tests/renderer/nodes.test.js`, `tests/dsl/measures-ir.test.js`,
`e2e/26-view.spec.js`, `e2e/06-interaction.spec.js`.

- ✅ A1. O HUD não mostra porcentagem: mostra o lugar — `Tudo`, ou os
  rótulos dos containers que contêm o centro da tela e ocupam ao menos 60%
  dela, de fora para dentro. Container recolhido não é lugar.
- ✅ A2. Ajustar enquadra os nós e as regiões desenhadas finitas, sem
  passar do tamanho de leitura: uma cena pequena não é ampliada. Com um
  elemento selecionado, enquadra só ele, até o tamanho de leitura dele (num
  container, o do conteúdo); sem seleção, a cena inteira.
- ✅ A3. Tamanho de leitura (`Aa`): zoom × escala do lugar = 1, mantendo o
  centro da tela.
- ✅ A4. Limite de aproximação: 8 vezes o tamanho de leitura do subdiagrama
  mais fundo (8 sem escala aninhada).
- ✅ A5. `detail` no nó: texto extra sob o rótulo, visível a partir de 2,5
  na tela (zoom × escala); não muda o tamanho do nó; o que não cabe é
  cortado com reticências; lista ou mapa gera aviso.
- ✅ A6. Enquadrar a seleção: com um nó ou container selecionado, Ajustar
  enquadra só ele (A2; `e2e/26-view.spec.js`).

## F-0024 · Forma do nó

Testes: `tests/shapes/outline.test.js`, `tests/renderer/nodes.test.js`,
`tests/routing/endpoints.test.js`, `tests/dsl/measures-ir.test.js`,
`e2e/29-node-shapes.spec.js`.

- ✅ A1. `shape: rect | circle | diamond | polygon | star` desenha a forma
  declarada, inscrita na caixa do nó e encostando nos quatro lados dela;
  `sides` dá os lados do polígono (6) ou as pontas da estrela (5), de 3 a 24.
  Valor inválido avisa e fica o padrão.
- ✅ A2. Tamanho automático: a caixa cresce até o texto caber dentro da
  forma; o círculo é quadrado. Tamanho declarado vale como está.
- ✅ A3. As pontas das arestas tocam o contorno da forma, não a caixa, nos
  três roteadores e no laço; a direção de chegada não muda.
- ✅ A4. Para as regras de espaço (sobreposição, desvio), o nó continua
  ocupando a caixa (ESPECIFICACAO N4).
- ✅ A5. Container é sempre retângulo: `shape` num container avisa e sai.


## F-0025 · Endpoints

Decisão do autor, 2026-12-15 (ESPECIFICACAO V6).
Testes: `tests/routing/endpoints.test.js`, `tests/dsl/ir.test.js`,
`tests/dsl/config.test.js`, `tests/controls/config-schema.test.js`,
`e2e/30-endpoints.spec.js`.

- ✅ A1. A ponta toca o contorno da forma (retângulo, círculo, losango,
  polígono, estrela), fora das quinas.
- ✅ A2. Ângulo de chegada: `angle: 0` chega na normal; entre 0 e 90, no
  máximo esse desvio; quando a perna não cabe, um toco na direção
  permitida, do diâmetro do colisor.
- ✅ A3. Reto: a ponta desliza pelo contorno até a reta caber no ângulo;
  senão, toco. Curvo: o ponto de controle sai na direção permitida.
  Ortogonal: `mode: stub` (padrão) põe o toco na normal e mantém o resto
  ortogonal; `mode: rigid` mantém tudo ortogonal.
- ✅ A4. Colisor circular do tamanho da ponta (cresce com a espessura;
  `size` é coeficiente): duas pontas no mesmo lugar se separam deslizando
  pelo contorno, também as de arestas paralelas; a ponta sai de baixo de um
  nó vizinho; nenhum nó é movido. `collide: false` desliga.
- ✅ A5. Padrões em `router.endpoints` e `router.<roteador>.endpoints` da
  config (valor inválido avisa e vale o padrão); a aresta sobrescreve por
  ponta em `start:`/`end:` (com `style`), e o inválido avisa.
- ✅ A6. `options.snapContainerAnchor`, `snap` na aresta e
  `startStyle`/`endStyle` saíram (corte seco).
