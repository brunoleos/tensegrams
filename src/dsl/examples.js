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
: { label: AB, edgeLayers: [edges] }

? [b, c]
: { label: BC, edgeLayers: [edges] }

? [c, a]
: { label: CA, edgeLayers: [edges] }

? [c, d]
: { label: CD, edgeLayers: [edges] }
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
  snapContainerAnchor: on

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
  size: [150, 52]

api:
  label: API Gateway
  viewLayers: [public]

# Containers via "parent": hierarquia por referência, não por
# aninhamento. Um nó vira container quando é referenciado como
# parent por algum outro nó.

backend:
  label: Backend
  viewLayers: [infra]
  padding: 28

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
  size: [150, 56]

cache:
  parent: store
  label: Redis
  viewLayers: [data, infra]

# Decorações de arestas. edgeLayers (arestas que se afastam entre si)
# aceita pesos via mapa {tag: peso}; lista [tag] equivale a peso 0.

? [web, api]
: { label: HTTPS }

? [api, backend]
: { label: requests, snap: off }

? [backend, web]
: { label: callbacks }

? [web, worker]
: { label: tarefa, onHidden: promote }

? [worker, api]
: { label: callback }

? [auth, db]
: { label: sessão, edgeLayers: { feixe: 0.5 } }

? [queue, cache]
: { label: drena, edgeLayers: { feixe: 0.5 } }

? [worker, store]
: { label: grava }

# startStyle / endStyle escolhem o desenho de cada ponta. Edges são
# não-direcionadas — a ordem do par [a, b] em connections só define
# qual endpoint recebe startStyle (a) e qual recebe endStyle (b).

? [auth, queue]
: { startStyle: none, endStyle: filledArrow }

? [worker, queue]
: { startStyle: none, endStyle: filledArrow }
`,

  forces: `# Demo de regiões (atração, repulsão, rígida, ordem).
# ARRASTE os nós: as regiões puxam ou empurram o CENTRO de cada nó.
# k é a força plena; reach é a rampa onde ela cresce (ou cai) em linha reta;
# k: rigid é regra que sempre vale. draw: true desenha a região.
# Não há posição absoluta: toda região tem uma âncora (anchor) e x, y são
# deslocamentos a partir dela.
# Não há pixels: toda medida é um número na unidade do diagrama (1 = a borda
# mais fina; line = uma linha de texto) ou uma conta com variáveis (vars) e
# com o tamanho de outro nó (hub.width).

options:
  title: Demo de regiões

vars:
  raio: 200            # raio interno do anel
  faixa: 40            # largura do anel

regions:
  # Anel rígido em volta do hub (anchor: a região anda com ele).
  anel:     { shape: ring, r: [raio, raio + faixa], anchor: hub, k: rigid, draw: true }
  # Trilho: reta rígida 20 linhas abaixo do hub, com ordem ao longo de x (order no nó).
  trilho:   { shape: line, y: 20 * line, anchor: hub, k: rigid, order: x, draw: true }
  # Área proibida, acima e à esquerda do hub: repele todo nó (targets: all).
  proibida: { shape: rect, x: -(raio + faixa), y: -230, w: hub.width + 20, h: 140, anchor: hub, effect: repel, targets: all, draw: true }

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
  region: { shape: point, k: 3, reach: 300, anchor: { layer: orbita } }
`,
};
