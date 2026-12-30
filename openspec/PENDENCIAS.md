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
8. **Uma linha pode passar sobre o título de um container?** Nenhuma spec diz, e o autor concorda que não ficou bom (2026-12-29). Medido em 2026-12-30 com um protótipo em que o título é um obstáculo como um texto: na prova e nos 24 gerados, os títulos riscados vão de 11 para 0, com 1.025 → 1.042 dobras e 0,3% a mais de comprimento. Recomendação: não pode.
9. **O cabo paga por cruzar?** Medido em 2026-12-30, com o título como obstáculo: cada cruzamento, e cada dez linhas de texto por cima de outra aresta, custam duas linhas de texto. Em A4, os cruzamentos vão de 81 para 62; na prova toda, de 126 para 104, e a linha sobre linha, de 190 para 153. Custa 49 dobras em 36 cenas. Cobrar só o cruzamento engana: ele cai mais, mas porque uma linha se esconde sob a outra. Os outros 62 de A4 vêm do lugar dos nós. Recomendação: sim.

## Próximos changes, em ordem

1. `concurso-de-roteamento`: protótipos fora do produto, julgados pelo autor em imagens lado a lado. As pistas do Manhattan, a linha passiva ou ativa e a sobreposição de arestas foram resolvidas em `aresta-e-um-cabo`, em 2026-12-29.
   - Ideias escolhidas pelo autor que restam: reto com ângulo mínimo de cruzamento; curvo com pistas; containers com porta e filhos virados para fora.
   - Do que não ficou bom, com o autor de acordo em 2026-12-29: cruzamentos em A4; linhas sobrepostas em `straight`; o cabo não atravessa a borda de um container.
2. `arranjo-preservado`: recarregar devolve o arranjo; um botão refaz do zero; a fixação sobrevive a esconder, recolher e entrar num container; entrar e sair não desloca a cena de fora. Aceito pelo autor em 2026-12-24.
3. `consertos-do-app`: os defeitos abaixo.
4. `corta-ancora-no-container`: sai a âncora no próprio container, que usa o centro da cena do nível (P7). Aceito pelo autor em 2026-12-24.

## Onde o app descumpre a spec

A suíte da DSL (`node bench/dsl/rodar.mjs`) acha e conta estes defeitos; `bench/dsl/limites.json` guarda quantas cenas cada regra perde hoje. Os que não têm cena estão em [docs/audits/2026-12-24](../docs/audits/2026-12-24/README.md).

| Defeito | Como ver | Spec |
| :--- | :--- | :--- |
| Região rígida que atrai deixa nós empilhados, com lugar livre ao lado: 104 de 1.090 cenas. O app avisa «não houve lugar» | `efeito: atrai e prende` | `sobreposicao` |
| A rota sai sem número e a aresta some: traço grosso, `spacing: 0` e lado curto. Em `spread()`, de `ends.js`, a divisão é por zero | `par 22` | `arestas` |
| `mode` com uma lista derruba a leitura da descrição | `aresta.mode: [1, 2, 3]` | `descricao` |
| Laço de container passa por cima dos vizinhos: o tamanho dele é uma fração do container | `container: ligado ao filho` | `arestas` |
| Laço some ao desligar uma camada ou recolher um container sem relação com ele | `par 83`, `par 29` | `visoes` |
| Desligar a camada de uma aresta não a esconde | `vista: camada da aresta` | `visoes` |
| De dentro de um container, uma região da raiz com `targets: all` age nos nós dele | `par 131` | `regioes` |
| Com `stub: 0`, a ponta pode cair na quina e chegar rente ao lado | `toco: 0` | `pontas-de-aresta` |
| Com texto que não cabe na linha, o contato muda com o modo | `par 15` | `arestas` |
| Texto de uma aresta entre um container e o seu próprio filho fica coberto | `par 93` | `sobreposicao` |
| Com cinco laços com texto no mesmo nó, um dos textos fica fora da sua linha | `par 84` | `arestas` |
| `onHidden`, `draw`, `label` e as listas de camadas aceitam valor errado sem avisar | `invalidos` | `descricao` |
| Os avisos do motor («a região não vale») não chegam à barra: ela é escrita antes dele | código: `pipeline.js` | `descricao` |
| Segmento com âncora `members` que não é centrado neles faz a cena fugir, e nada avisa | `aberto, segment, atrai e prende, membros, raiz` | `regioes` |
| Certas combinações de regras rígidas ainda fazem a cena fugir: 4 de 80 cenas ao acaso (eram 18 antes de `89b92f1`), quando três ou mais disputam o mesmo nó | auditoria | `regioes` |
| No texto da Config, a barra de espaço não funciona, e `f`, `+` e `-` mexem na câmera | auditoria | `interface` |
| A tecla `0` dá erro interno | auditoria | `navegacao` |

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
