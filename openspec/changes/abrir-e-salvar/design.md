# Design

## De onde vem a lista

O GitHub Pages não lista pasta, então a lista precisa de um índice.

| Alternativa | Decisão |
| :--- | :--- |
| Índice no git, com teste que acusa se ele envelheceu | rejeitada: quem põe um arquivo na pasta teria de lembrar do índice, e o CI falharia |
| Ler a página de pasta do servidor local e um índice no site | rejeitada: dois caminhos, e o testado não seria o publicado |
| **Índice gerado dos arquivos, pelo mesmo script no build e ao servir localmente** | escolhida |

O app e o script leem o título com a mesma função. A do app dá o nome do arquivo salvo.

## Título das configs

Uma config não tem `options.title`, e uma chave nova só para isso mudaria a linguagem. O nome do arquivo não serve: não tem acento («Padrao», «Pontas espacadas»). Fica a primeira linha do comentário, que já existe em todo arquivo. A regra é uma só: `options.title`, senão a primeira linha do comentário, senão o nome do arquivo. A descrição é a primeira frase do resto do comentário.

## Arrumar do zero e desfazer

Medido no app em 2026-12-30, com a config padrão: 564 × 768 de largura e altura; depois de abrir a arejada e voltar à padrão, 631 × 1099; ao recarregar, 564 × 768. A cena nova partia das posições da anterior.

O motor já recebe de onde partir: as posições, os textos, os pinos e o centro da sessão anterior. Abrir passa «nada», e a cena nasce como na primeira vez. «Desfazer» passa o que a sessão tinha antes de abrir, e por isso devolve o arranjo, e não só o texto.

Ao trocar texto e vista juntos, o app recomeçava o motor uma vez por mudança, e a sessão intermediária continuava andando sem ninguém ver. Agora a troca é uma só, e um recomeço que ficou para trás é descartado.
