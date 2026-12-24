# Design: MVP com um motor único, físico e vivo

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Objetivo e escopo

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

### Arrasto

Arrastar e soltar devolve o nó às forças. Shift + arrasto (desktop) ou toque
longo antes de arrastar (celular) fixa o nó onde foi solto. Nó com `pin` na
DSL sempre volta ao pin.

### Perdas aceitas ao apagar o motor v1

- Rótulos de aresta deixaram de ser obstáculos (o v1 os media no render e
  desviava waypoints deles); a caixa do rótulo saiu do overlay de debug.
- O desvio de arestas por waypoints simulados do v1 virou rota calculada (A*)
  a cada passo do motor.

Voltam, se voltarem, pelo modelo de arestas (bake-off).

### Limpeza de código morto

Saiu o que não tinha leitor no app (só testes, ou ninguém): na DSL,
`snapAngles` e `anchors` do nó e `options.routing.algebraic.{manhattanRebuild,
reanchorHubs}` e `options.routing.physics.aStarMidLoop` (hard cut: viram aviso
de atributo desconhecido); o caminho de waypoints do v1 em `obstacle-route`;
o termo integral da colisão (Ki; ver ADR-0011 abaixo); o registry de
contributors de `src/physics/`; campos do contrato do adapter sem leitor
(`src/layout/adapter.js` documenta o contrato real); `options`/`setOption` do
store. O routing físico antigo e o que só ele usa ficam (referência da
hipótese C).

### Regras de trabalho

- Direto na `main`, sem PR. Cada push publica o site: o gate do `AGENTS.md`
  (unit, E2E, revisão do diff, conferir o deploy) vale a cada push.
- Fase de POC: tudo é corte seco, e cada alteração começa por dizer ao
  autor o que vai quebrar, para ele aprovar (regras completas no
  `AGENTS.md`, "Fase de POC").
