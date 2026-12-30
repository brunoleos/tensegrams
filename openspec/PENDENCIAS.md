# Pendências

Lista única, em ordem de prioridade. Pergunta respondida vira decisão num change ou numa spec e sai daqui.

## Espera o autor

1. **Julgar as doze cenas, uma a uma.** Em 2026-12-29 o autor viu `bcdfcbe`: «Está ficando muito bom, mas ainda temos um caminho a respeito da legibilidade, roteamento de arestas e posicionamento dos nós». Nenhuma cena foi aprovada ainda. As imagens estão no [placar](../bench/prova/placar.md).
2. **Aceitar as nove camadas da depuração** do change `depuracao-completa`, pedido em 2026-12-30.
3. **Seta escondida atrás de um nó barra o diagrama?** A prova já barra. Recomendação: manter.
4. **Desenho dos nós compostos**, para a classe UML. O autor disse que vai propor. Pergunta que ele precisa responder: o compartimento é um nó, que recebe aresta, ou só texto dividido? Recomendação: só texto na primeira versão.
5. **Fechar a pergunta do público do pacote de depuração?** Recomendação: fechar. A parte de produto está congelada.
6. **Pôr na config os outros padrões que só existem no código?** São `thickness`, `shape`, `onHidden` e, nas regiões, `k` e `reach`. A regra «padrão na config, exceção na descrição» (autor, 2026-12-26) pede isso; a spec `descricao` proíbe pôr na config o que muda o significado da descrição. Recomendação: entram `thickness` e `onHidden`, que só mudam o desenho; `k` e `reach` ficam fixos.
7. **O que é erro e o que é aviso?** Recomendação: erro quando um trecho ficou fora do desenho; aviso quando ele vale com outro valor.
8. **A folga entre nós pode apertar para uma região rígida valer?** Já acontecia; desde 2026-12-30 tem limite, um quarto da folga, e volta inteira quando nem assim a região vale. Um nó nunca cobre outro. Recomendação: sim.
9. **Avisar quando o conteúdo de um container encolhe a ponto de não se ler?** Com `size` pequeno e folga interna larga, o conteúdo some, e nada diz por quê. Recomendação: sim, abaixo de 0,4, a mesma medida em que o rótulo some.

10. **Cruzar passa a custar para o cabo?** Medido em 2026-12-30: os cruzamentos caem de 194 para 157 nas 36 cenas, com 43 dobras a mais, e a rota demora quase o dobro. Em A4 o número melhora muito, e a imagem, pouco. Medidas e imagem no [design](changes/titulo-como-no/design.md) de `titulo-como-no`. Recomendação: não, por enquanto.

## Próximos changes, em ordem

1. `titulo-como-no`: aprovado pelo autor em 2026-12-30.
2. `concurso-de-roteamento`: protótipos fora do produto, julgados pelo autor em imagens lado a lado. As pistas do Manhattan, a linha passiva ou ativa e a sobreposição de arestas foram resolvidas em `aresta-e-um-cabo`, em 2026-12-29.
   - Ideias escolhidas pelo autor que restam: reto com ângulo mínimo de cruzamento; curvo com pistas; containers com porta e filhos virados para fora.
   - Do que não ficou bom, com o autor de acordo em 2026-12-29: cruzamentos em A4; linhas sobrepostas em `straight`; o cabo não atravessa a borda de um container.
3. `arranjo-preservado`: recarregar devolve o arranjo; um botão refaz do zero; a fixação sobrevive a esconder, recolher e entrar num container; entrar e sair não desloca a cena de fora. Aceito pelo autor em 2026-12-24.
4. `corta-ancora-no-container`: sai a âncora no próprio container, que usa o centro da cena do nível (P7). Aceito pelo autor em 2026-12-24.

## Onde o app descumpre a spec

A suíte da DSL (`node bench/dsl/rodar.mjs`) acha e conta os defeitos; `bench/dsl/limites.json` guarda quantas cenas cada regra perde hoje. Os da lista de 2026-12-30 foram consertados no mesmo dia. Restam oito cenas de pares em 147, em combinações raras:

| Defeito | Como ver | Spec |
| :--- | :--- | :--- |
| Laço num nó de forma com poucos contatos divide o ponto com outra aresta, ou volta sobre si | `par 84`, `par 99`, `par 101` | `arestas` |
| Laço de um nó sem camada em comum passa sobre o container vizinho | `par 85` | `desvio-de-nos` |
| Texto sem lugar livre fica sobre outro texto, ou fora da sua linha | `par 86`, `par 26` | `arestas` |
| Seta grossa entre um container sem folga interna e o próprio filho: não sobra lugar | `par 50` | `pontas-de-aresta` |
| Dois nós ainda se encostam numa região rígida com texto longo e container reduzido | `par 90` | `sobreposicao` |

## Adiado

- **Raias com ordem através delas:** depois da pesquisa (autor, dezembro de 2026).
- **Contorno exato da forma no desvio:** depois (especificação de 2026-12-07). Os ângulos por lista e a ancoragem por ponto, adiados na mesma data, voltaram em `pontas-legiveis` a pedido do autor, em 2026-12-26.
- **Ordem de desenho.** Regra aprovada, ainda não feita: «Nós que podem se sobrepor têm ordem de desenho definida: a ordem de declaração, ou um valor explícito.»
- **Desvio ao vivo acima de 30 nós:** fora da promessa da pesquisa (autor, 2026-12-24).

## Resolvido nesta rodada, 2026-12-24

- **Fluxo `next` → `main`:** não há; push direto na `main`, e o CI barra a publicação.
- **Direção de fluxo:** a ordem declarada em região basta.
- **Texto da aresta com colisor, que desliza:** substituído por `legivel-primeiro`. A regra antiga era: «O texto da aresta fica legível: não sob um nó, não sobre outro texto. Não é obstáculo: tem um colisor retangular e desliza ao longo da própria aresta até um lugar livre; cede a nós e a endpoints.»
- **Limites de cruzamento e estabilidade:** deixam de fechar o MVP; quem fecha é o placar da prova.
