# Design: números na config

## Onde está a linha

Vai para a config o número que, mudado, muda o desenho, o motor, a câmera ou o toque. Fica no código, numa lista conferida por teste, o que não é escolha sobre o diagrama:

- tolerância de arredondamento (`src/rounding.js`): quando dois números são o mesmo;
- conta de geometria: 180 graus, a cúbica da curva, a posição de um campo na memória;
- medidas da fonte, para quando não há navegador que a meça;
- o desenho de cada ponta, num quadro próprio que `edge.arrow` estica;
- limites da linguagem (de 3 a 24 lados), que são o que a DSL aceita;
- moldura do app: largura do painel do editor, espera do navegador.

0, 1 e 2 passam: nada, inteiro, dobro e metade.

## Como a config chega a quem desenha

Passada de mão em mão, e não por uma variável global: a bancada desenha a mesma cena com duas configs no mesmo processo. Cada ponta de aresta leva a config dela. O risco é alguém esquecer de passar e cair no padrão. O teste estraga os padrões depois de ler a config e exige o mesmo desenho.

A ajuda do painel é o comentário da chave no próprio texto dos padrões: uma fonte só.

## Números que viraram um só

| Antes | Agora |
| :--- | :--- |
| «não se vê»: 0,5 no alinhamento, 0,5 nas linhas vizinhas, 1/28 de dobra na busca, 0,5 no tamanho do container, 1 no laço | `view.seen` |
| folga do texto na rota (0,25) e no motor (0,25) | `live.textGap` |
| o meio do texto, em dois arquivos | `router.textMiddle` |
| quanto pode faltar numa regra, em dois arquivos | `rules.tolerance` |
| «quase rente»: 85 graus em dois lugares e 0,05 em outro | `router.grazing` |
| linha de base: 5, 3 e 0,35 da fonte | `text.baseline` |

Casos especiais que saíram: iterações da partida por tamanho de cena; as cinco distâncias escolhidas a dedo em que um nó novo procurava lugar, e a sexta, sem procurar; o teto de rodadas da busca de rota, que nunca mudava o resultado; o encolhimento do canto em passos de 25%.

## Medidas

Comparação de cada cena antes e depois, ponto a ponto, com a mesma correção do `polygon` nos dois lados: ver tasks.md. Nenhum nó anda mais de 0,006 unidade.
