# Design

## O título é um corpo da rota

O título entra na lista de quem a aresta contorna, com a folga de um nó, como o autor pediu. A versão anterior usava a folga pequena de um texto. O texto que desliza já evitava o título. O motor não muda: o título fica dentro da caixa do container, que já afasta os vizinhos.

Conta a largura do texto escrito. O primeiro protótipo usava a largura mínima de um título, 9 linhas: em A3, uma reta que passava longe do texto «UI» virava uma volta.

A alternativa era o motor reservar a faixa do cabeçalho inteira. Rejeitada pelo mesmo motivo: toda aresta que sai de um filho por cima daria a volta no container.

## Medido e deixado de fora: o cruzamento custa

A primeira versão deste change também cobrava, em `manhattan`, cada cruzamento e cada dez linhas de texto por cima de outra aresta. O autor aprovou só o título. O protótipo traça todas as arestas e passa de novo por cada uma que cruza alguém: procura outro caminho, com o preço, e fica com ele se cruzar menos.

| Alternativa | Medida | Decisão |
| :--- | :--- | :--- |
| Só o cruzamento custa | prova: 126 → 97, mas a linha sobre linha sobe de 190 para 291 (código de antes dos consertos) | rejeitada: esconde o cruzamento |
| Preço de uma linha | prova 127 → 119, gerados 67 → 63 | ganho pequeno |
| Preço de duas | prova 121, gerados 60 | ganho pequeno na prova |
| **Preço de quatro** | prova 97, gerados 60 | a melhor |
| Preço de oito | prova 94, gerados 58; o comprimento da prova sobe 2% | quase o mesmo ganho, voltas mais longas |

A primeira medida, de 2026-12-30, dava A4 de 81 para 62 com preço dois. Ela não se repetiu depois dos consertos do mesmo dia: naquela cena, um texto que cai em outro lugar muda dezenas de cruzamentos. Por isso a decisão usa o conjunto das 36 cenas, e não A4.

Com preço quatro, A4 vai de 83 para 56 cruzamentos ([imagem](esbocos/A4.png)). À vista, a melhora é pequena: os feixes ao lado de «Flagd» ficam mais apertados. A rota demora quase o dobro.
