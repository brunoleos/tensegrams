// Built-in DSL examples. The new YAML schema declares edges in
// `connections:` (each item is `[from, to]` or `[from, to, N]`) and
// uses top-level string keys for node configs + composite keys
// (`? [a, b]` + `:` on its own line) for edge decorations.
//
// Why the `?`/`:` are on separate lines: that's the canonical YAML
// composite-key syntax. Same-line `? [a, b]:` parses as a different
// (and useless) thing per the YAML 1.2 spec.

export const EXAMPLES = {
  quad: `# 4 nós + 4 arestas (triângulo c-a-b-c + perna c→d). Todos os
# nós competem na mesma layer ([top]); todas as arestas também
# ([edges]). Cenário canônico pra observar: contorno de nós alheios,
# arestas paralelas, e legibilidade de labels sobrepostos a arestas.

options:
  title: Quad

connections:
  - [a, b]
  - [b, c]
  - [c, a]
  - [c, d]

a:
  label: A

b:
  label: B

c:
  label: C

d:
  label: D

? [a, b]
: { label: AB }

? [b, c]
: { label: BC }

? [c, a]
: { label: CA }

? [c, d]
: { label: CD }
`,

  intro: `# Esqueleto de diagrama. "connections" declara a topologia;
# blocos por id apenas adicionam configuração ao nó.

options:
  title: Sistema simples

connections:
  - [api, db]
  - [api, cache]

# Nós nunca se sobrepõem. weight (0 a 1) decide quem cede quando dois se
# empurram: pesos iguais → 50/50; (1, 0) → o lado de peso 0 cede tudo.
# Para deixar nós se sobreporem, ponha-os numa mesma camada: overlap: [x].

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
`,

  containers: `# Edite à esquerda — o canvas atualiza sozinho.
# Troque o Roteamento no topo.
# O painel Layers oculta camadas inteiras.

options:
  title: Showcase de arquitetura

connections:
  - [web, api]
  - [api, backend]
  - [backend, web]
  - [web, worker]
  - [auth, queue]
  - [worker, queue]
  - [worker, store]
  - [auth, db]
  - [queue, cache]
  - [worker, api]

# Folhas no nível raiz.

web:
  label: Web
  viewLayers: [client]
  size: [10 * line, 3.5 * line]

api:
  label: API Gateway
  viewLayers: [public]

# Containers via "parent": hierarquia por referência, não por
# aninhamento. Um nó vira container quando é referenciado como
# parent por algum outro nó.

backend:
  label: Backend
  viewLayers: [infra]
  padding: 1.75 * line

auth:
  parent: backend
  label: Auth
  viewLayers: [public, security]

worker:
  parent: backend
  label: Worker
  viewLayers: [app]

queue:
  parent: backend
  label: Queue
  viewLayers: [app, data]

store:
  parent: backend
  label: Persistência
  viewLayers: [data]

db:
  parent: store
  label: Postgres
  viewLayers: [data]
  size: [web.width, web.height]   # o mesmo tamanho do web

cache:
  parent: store
  label: Redis
  viewLayers: [data, infra]

# Decorações de arestas: rótulo, uma ponta que chega com até 30° de folga
# (end: { angle }) e onHidden: promote (a aresta sobe para o container
# visível).

? [web, api]
: { label: HTTPS }

? [api, backend]
: { label: requests, end: { angle: 30 } }

? [backend, web]
: { label: callbacks }

? [web, worker]
: { label: tarefa, onHidden: promote }

? [worker, api]
: { label: callback }

? [auth, db]
: { label: sessão }

? [queue, cache]
: { label: drena }

? [worker, store]
: { label: grava }

# start / end descrevem cada ponta: o desenho (style) e, se quiser, como ela
# toca o nó (snap, angle, stub, spacing). Edges são não-direcionadas — a ordem
# do par [a, b] em connections só define qual ponta é start (a) e qual é
# end (b).

? [auth, queue]
: { start: { style: none }, end: { style: filledArrow } }

? [worker, queue]
: { start: { style: none }, end: { style: filledArrow } }
`,

  forces: `# Demo de regiões (atração, repulsão, rígida, ordem).
# ARRASTE os nós: as regiões puxam ou empurram o CENTRO de cada nó.
# k é a força plena; reach é a rampa onde ela cresce (ou cai) em linha reta;
# k: rigid é regra que sempre vale. draw: true desenha a região.
# Não há posição absoluta: toda região tem uma âncora (anchor) e x, y são
# deslocamentos a partir dela.
# Não há pixels: todo comprimento cita uma referência de tamanho — line (uma
# linha de texto) ou o tamanho de outro nó (hub.width) — e o número só entra
# como coeficiente dela. As variáveis (vars) dão nome a essas contas.

options:
  title: Demo de regiões

vars:
  raio: 12.5 * line    # raio interno do anel
  faixa: 2.5 * line    # largura do anel

regions:
  # Anel rígido em volta do hub (anchor: a região anda com ele).
  anel:     { shape: ring, r: [raio, raio + faixa], anchor: hub, k: rigid, draw: true }
  # Trilho: reta rígida 20 linhas abaixo do hub, com ordem ao longo de x (order no nó).
  trilho:   { shape: line, y: 20 * line, anchor: hub, k: rigid, order: x, draw: true }
  # Área proibida, acima e à esquerda do hub: repele todo nó (targets: all).
  proibida: { shape: rect, x: -(raio + faixa), y: -(raio + 2 * line), w: hub.width + line, h: 9 * line, anchor: hub, effect: repel, targets: all, draw: true }

connections:
  - [hub, orbit1]
  - [hub, orbit2]
  - [hub, orbit3]
  - [hub, passo1]
  - [passo1, passo2]
  - [passo2, passo3]
  - [hub, flutuante]

hub: { label: Hub }

orbit1: { label: Órbita A, region: anel, viewLayers: [orbita] }
orbit2: { label: Órbita B, region: anel, viewLayers: [orbita] }
orbit3: { label: Órbita C, region: anel, viewLayers: [orbita] }

passo1: { label: Passo 1, region: trilho, order: 1 }
passo2: { label: Passo 2, region: trilho, order: 2 }
passo3: { label: Passo 3, region: trilho, order: 3 }

# Atraído ao centro da camada orbita.
flutuante:
  label: Flutuante
  weight: 0
  region: { shape: point, k: 3, reach: 19 * line, anchor: { layer: orbita } }
`,
};
