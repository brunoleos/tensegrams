# Proposal: o colisor no texto

## Why

O colisor do texto de uma aresta nem sempre está onde o texto está. O motor o põe entre os dois nós antes de existir linha; depois o texto desliza pela linha, e o colisor fica para trás, afastando nós onde não há texto. Na folga padrão, 181 dos 426 textos de 44 cenas estão longe do seu colisor.

O autor, ao ver isso na depuração: «Essa reserva não faz sentido. O próprio texto ja tem seu espaço e seu colisor» e «O texto deve ter seu próprio colisor, correspondente ao seu rect, e nunca pode se sobrepor a nós, de qualquer camada».

## What Changes

- O texto é um corpo só, do tamanho do seu retângulo, no lugar em que aparece.
- Ele nunca fica sobre um nó, um título ou outro texto, seja qual for a camada de sobreposição. `overlap` libera nós e linhas, nunca o texto.
- Ele pode ficar dentro de um container em que a aresta entra, nunca em cima da parede. A chave `text.enter: false` o deixa fora.
- A parede de um container aberto conta como mais uma linha: nenhuma aresta corre em cima dela.
- Ele anda junto com os seus dois nós. Antes ficava para trás, e a linha fazia um degrau até ele.
- Ele desliza na linha. Só quando não cabe nela os dois nós abrem espaço, e a linha passa por ele ali.
- Em cada nó, um texto pede espaço por vez, o de linha mais curta primeiro. Muitos dos outros passam a caber sem pedir.
- Quem pede é decidido pela rota de medida, a mesma que escolhe as pontas. Trocar o modo da linha não move nó.
- Na depuração, a caixa roxa fica sempre no texto, e a camada «Textos» diz quais pediram espaço.

## O que quebra

- **DSL:** nada.
- **Configuração:** duas chaves novas: `text.enter`, com `true` de padrão, e `live.roomKick: 0.04`, o calor com que os nós se afastam por um texto. Sai `router.roundsMoving`, que perde o uso; `router.rounds` passa a valer só para `straight` e `curved`.
- **Desenho:** quase todo diagrama com texto muda de arranjo. Na folga padrão, 34 das 44 cenas ficam menores, 1 igual e 9 maiores; na média, a área cai 10,5%. A que mais cresce é `arquitetura-2`, 37%. Na folga compacta, a área fica igual (+0,9%).
- **Cruzamentos:** de 196 para 183 no total. Sem a cena A4, que varia à toa, sobem de 120 para 135. Na folga compacta, de 219 para 260.
- **Linhas apertadas:** com menos vão entre os nós, há mais linhas a menos de meia linha de texto uma da outra, quase todas em `arquitetura-2`.
- **Tempo até parar:** maior. O motor para, a rota diz quem não coube, e ele abre espaço e para de novo. Na mediana, de 171 para 233 passos; na cena mais lenta, de 417 para 1.216.
- **Com a cena em movimento:** os nós só abrem espaço quando ela para. Durante o arrasto, um texto sem lugar pode ficar sobre um nó por alguns quadros, como já acontece hoje.
- **Depois de arrastar:** os outros nós andam mais ao se arrumar: 6,3 linhas na mediana de nove cenas, contra 3,6.
- **Exemplos:** os arquivos não mudam; os desenhos, sim.
- **Bancada:** três regras novas na suíte da DSL. O placar da prova é refeito quando o autor for julgar as cenas.
- **Testes:** os de «espaço guardado» são reescritos para a regra nova. Saem dois, do texto que deixava o corpo por outro texto e do que voltava à linha: o texto não sai mais do colisor.

## Origem

| Item | Origem |
| :--- | :--- |
| Um colisor por texto, do tamanho do retângulo dele, no lugar dele | autor, 2026-12-31 e 2027-01-01 |
| Nunca sobre nó, de qualquer camada | autor, 2027-01-01 |
| O texto pode entrar num container, e isso é configuração | autor, 2027-01-01, depois de ver a cena A2; substitui o «fica fora dos containers alheios» do mesmo dia |
| Só naqueles em que a aresta entra, e nunca sobre a parede | proposta do agente, a confirmar |
| Nenhuma aresta corre sobre a parede | autor, 2027-01-01 («fica sobre a linha do container, ficando ilegível»); a parede como mais uma linha, proposta do agente, a confirmar |
| O texto anda com os seus dois nós | autor, 2027-01-01 (a linha de «devolve», curvada); o modo de consertar, do agente |
| Os nós só abrem espaço para quem não cabe na linha | proposta do agente, no texto da regra que o autor mandou escrever em 2027-01-01 |
| Um por vez em cada nó, da linha mais curta para a mais longa | proposta do agente, a confirmar |
| `live.roomKick`, o calor do pedido | proposta do agente, a confirmar |
| Quem pede não depende do modo da linha | proposta do agente, a confirmar; segue «o modo define apenas o roteamento» (autor, 2026-12-27) |
| O espaço aberto continua aberto numa edição e num arrasto | proposta do agente, a confirmar |

## Capabilities

### New Capabilities

### Modified Capabilities
- `arestas`: o texto é um corpo no lugar em que aparece; os nós abrem espaço só para quem não cabe.
- `sobreposicao`: a camada de sobreposição não vale para o texto; em que containers ele entra.
- `desvio-de-nos`: nenhuma aresta corre sobre a parede de um container.
- `precedencia`: «texto entre os seus dois nós» passa a valer só para o texto que não coube na linha.
- `depuracao`: o colisor de cada texto, e quem pediu espaço.

## Impact

`src/layout/` (corpos dos textos), `src/routing/` (lugar do texto na linha), `src/app/pipeline.js` (o pedido, quando a cena para), `src/renderer/debug.js`, `src/dsl/config-default.js`, `bench/`, testes e README. Vem depois de `numeros-na-config`, publicado em 2027-01-01.

## Aprovação

- 2027-01-01, autor: «sim, fica fora dos containers alheios, pode escrever o change».
- 2027-01-01, autor, depois de ver «O que quebra» e as medidas: «implemente o colisor-no-texto».
- 2027-01-01, autor, durante a implementação: «Acho que o texto pode penetrar container, sem problemas, mas é bom tornar isso uma configuração. A aresta "makes api calls to" fica sobre a linha do container, ficando ilegível.»
- 2027-01-01, autor, à pergunta «Posso publicar o `colisor-no-texto` (commit e push)?», depois do relato e das cenas: «sim».
- Os itens «a confirmar» são detalhes do agente e esperam o autor ver a versão implementada.
