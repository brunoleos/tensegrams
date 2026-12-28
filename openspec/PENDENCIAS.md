# Pendências

Lista única, em ordem de prioridade. Pergunta respondida vira decisão num change ou numa spec e sai daqui.

## Espera o autor

1. **Aprovar `pontas-legiveis`**, reescrito em 2026-12-27 com as decisões do explore: pontos de contato por forma, bloco `endpoints`, modos `straight`, `manhattan` e `curved`, config sempre completa. Falta o sim sobre «O que quebra» e os itens «a confirmar». A quina que recebe ponta já está feita.
2. **Seta escondida atrás de um nó barra o diagrama?** A prova já barra. Recomendação: manter.
3. **Desenho dos nós compostos**, para a classe UML. O autor disse que vai propor. Pergunta que ele precisa responder: o compartimento é um nó, que recebe aresta, ou só texto dividido? Recomendação: só texto na primeira versão.
4. **Fechar a pergunta do público do pacote de depuração?** Recomendação: fechar. A parte de produto está congelada.
5. **Confirmar o orçamento do deslizamento das pontas?** Já está no app: quando o quadro estoura 12 ms, as pontas só deslizam depois que o motor assenta. Recomendação: sim.
6. **Pôr na config os outros padrões que só existem no código?** São `thickness`, `shape`, `onHidden` e, nas regiões, `k` e `reach`. A regra «padrão na config, exceção na descrição» (autor, 2026-12-26) pede isso; a spec `descricao` proíbe pôr na config o que muda o significado da descrição. Recomendação: entram `thickness` e `onHidden`, que só mudam o desenho; `k` e `reach` ficam fixos.
7. **O que é erro e o que é aviso?** Recomendação: erro quando um trecho ficou fora do desenho; aviso quando ele vale com outro valor.

## Próximos changes, em ordem

1. `legivel-primeiro`: aprovado em 2026-12-24, em andamento.
2. `pontas-legiveis`: escrito; espera o autor. Inclui os modos de roteamento e a config completa.
3. `concurso-de-roteamento`: protótipos fora do produto, julgados pelo autor em imagens lado a lado.
   - Ideias escolhidas pelo autor: Manhattan com pistas; reto com ângulo mínimo de cruzamento (as dobras livres foram para `pontas-legiveis`); curvo com pistas; containers com porta e filhos virados para fora.
   - Também decide se a linha segue passiva, com a folga garantindo o caminho, ou se empurra os nós. O autor pediu pesquisa entre as duas.
   - Do veredito de E3: «setas e arestas se cruzando».
   - Pedido do autor, 2026-12-26: com duas ligações entre os mesmos nós, o usuário escolhe se as pontas caem no mesmo ponto ou se separam (`spacing`, em `pontas-legiveis`), e se as arestas podem se sobrepor.
   - Ponto de partida: na cena de 20 nós, 3 ou 4 das 26 arestas passam sobre nós. Dobrar a folga não resolve, porque o corredor exigido cresce junto. Com o corredor em 11,5 unidades em vez de 12, os casos caíram de 35 para 1 em 14 cenas.
4. `arranjo-preservado`: recarregar devolve o arranjo; um botão refaz do zero; a fixação sobrevive a esconder, recolher e entrar num container; entrar e sair não desloca a cena de fora. Aceito pelo autor em 2026-12-24.
5. `consertos-do-app`: os defeitos abaixo.
6. `corta-ancora-no-container`: sai a âncora no próprio container, que usa o centro da cena do nível (P7). Aceito pelo autor em 2026-12-24.

## Onde o app descumpre a spec

Detalhe e reprodução em [docs/audits/2026-12-24](../docs/audits/2026-12-24/README.md).

| Defeito | Spec |
| :--- | :--- |
| Na cena E2 da prova, `init` e `bound` assentam um sobre o outro, com o texto do laço no meio | `sobreposicao` |
| Aresta passa sobre nó alheio quando não há caminho com folga (concurso de roteamento) | `desvio-de-nos` |
| No texto da Config, a barra de espaço não funciona, e `f`, `+` e `-` mexem na câmera | `interface` |
| Com o YAML da Config quebrado, `+ chave` no painel apaga a configuração | `configuracao` |
| Laço some ao desligar uma camada ou recolher um container sem relação com ele | `visoes` |
| Valor inválido na configuração, como `damping: 0,9`, quebra as posições até recarregar | `configuracao` |
| Chave desconhecida ou valor inválido na configuração não avisa (aceito pelo autor em 2026-12-24; vai em `pontas-legiveis`) | `configuracao` |
| `edgeRestLength`, `collisionPadding`, `velocityCap` e `restSpeed` aceitam número solto | `premissas` |
| Desligar a camada de uma aresta não a esconde | `visoes` |
| A ponta do laço não toca o contorno de losango e estrela (vai em `pontas-legiveis`) | `pontas-de-aresta` |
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
