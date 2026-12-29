# Pendências

Lista única, em ordem de prioridade. Pergunta respondida vira decisão num change ou numa spec e sai daqui.

## Espera o autor

1. **Julgar as doze cenas, uma a uma.** Em 2026-12-29 o autor viu `bcdfcbe`: «Está ficando muito bom, mas ainda temos um caminho a respeito da legibilidade, roteamento de arestas e posicionamento dos nós». Nenhuma cena foi aprovada ainda. As imagens estão no [placar](../bench/prova/placar.md).
2. **Vale um cabo que saiba dos cruzamentos?** Em A4, a cena mais densa, eles subiram de 59 para 80 com o alinhamento dos nós. Recomendação: esperar o veredito de A4 antes de complicar o princípio.
3. **Seta escondida atrás de um nó barra o diagrama?** A prova já barra. Recomendação: manter.
4. **Desenho dos nós compostos**, para a classe UML. O autor disse que vai propor. Pergunta que ele precisa responder: o compartimento é um nó, que recebe aresta, ou só texto dividido? Recomendação: só texto na primeira versão.
5. **Fechar a pergunta do público do pacote de depuração?** Recomendação: fechar. A parte de produto está congelada.
6. **Pôr na config os outros padrões que só existem no código?** São `thickness`, `shape`, `onHidden` e, nas regiões, `k` e `reach`. A regra «padrão na config, exceção na descrição» (autor, 2026-12-26) pede isso; a spec `descricao` proíbe pôr na config o que muda o significado da descrição. Recomendação: entram `thickness` e `onHidden`, que só mudam o desenho; `k` e `reach` ficam fixos.
7. **O que é erro e o que é aviso?** Recomendação: erro quando um trecho ficou fora do desenho; aviso quando ele vale com outro valor.
8. **Uma linha pode passar sobre o título de um container?** Nenhuma spec diz. Hoje acontece seis vezes nas doze cenas. Recomendação: não pode; o título ocupa espaço como um texto.

## Próximos changes, em ordem

1. `legivel-primeiro`: aprovado em 2026-12-24, em andamento.
2. `pontas-legiveis`: implementado em 2026-12-28. As cinco regras provisórias saíram ou viraram consequência do cabo, em `aresta-e-um-cabo`; pode ser arquivado antes dele. Inclui os modos de roteamento e a config completa.
3. `aresta-e-um-cabo`: aprovado e implementado em 2026-12-29. Tira do concurso abaixo as pistas do Manhattan, a linha passiva ou ativa e a sobreposição.
4. `concurso-de-roteamento`: protótipos fora do produto, julgados pelo autor em imagens lado a lado.
   - Ideias escolhidas pelo autor: Manhattan com pistas; reto com ângulo mínimo de cruzamento (as dobras livres foram para `pontas-legiveis`); curvo com pistas; containers com porta e filhos virados para fora.
   - Também decide se a linha segue passiva, com a folga garantindo o caminho, ou se empurra os nós. O autor pediu pesquisa entre as duas.
   - Do veredito de E3: «setas e arestas se cruzando».
   - Pedido do autor, 2026-12-26: com duas ligações entre os mesmos nós, o usuário escolhe se as pontas caem no mesmo ponto ou se separam (`spacing`, em `pontas-legiveis`), e se as arestas podem se sobrepor.
   - Ponto de partida, em 2026-12-28: nas doze cenas nenhuma aresta passa sobre nó. O que resta é aresta sobre aresta: trechos em comum em A2, A4 e F2, onde várias disputam o mesmo corredor.
5. `arranjo-preservado`: recarregar devolve o arranjo; um botão refaz do zero; a fixação sobrevive a esconder, recolher e entrar num container; entrar e sair não desloca a cena de fora. Aceito pelo autor em 2026-12-24.
6. `consertos-do-app`: os defeitos abaixo.
7. `corta-ancora-no-container`: sai a âncora no próprio container, que usa o centro da cena do nível (P7). Aceito pelo autor em 2026-12-24.

## Onde o app descumpre a spec

Detalhe e reprodução em [docs/audits/2026-12-24](../docs/audits/2026-12-24/README.md).

| Defeito | Spec |
| :--- | :--- |
| No texto da Config, a barra de espaço não funciona, e `f`, `+` e `-` mexem na câmera | `interface` |
| Laço some ao desligar uma camada ou recolher um container sem relação com ele | `visoes` |
| Desligar a camada de uma aresta não a esconde | `visoes` |
| Certas combinações de regras rígidas ainda fazem a cena fugir: 4 de 80 cenas ao acaso (eram 18 antes de `89b92f1`); a cena foge, e não só cresce, quando três ou mais regiões rígidas disputam o mesmo nó, ou com âncora `members` sobreposta | `regioes` |
| A tecla `0` dá erro interno | `navegacao` |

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
