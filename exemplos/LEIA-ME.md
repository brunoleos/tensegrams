# Exemplos para carregar no app

Vinte diagramas e vinte configurações. Cada arquivo começa com um comentário que diz o que olhar e o que tentar.

## Como carregar

1. Abra o app: <https://brunoleos.github.io/tensegrams/>.
2. **Diagrama:** na aba **DSL**, toque em **⤒** e escolha na lista.
3. **Configuração:** na aba **Config**, toque em **⤒** e escolha na lista.

A lista mostra o título de cada arquivo, na ordem dos números daqui. O botão age na aba aberta. A configuração fica valendo para os próximos diagramas; para voltar ao começo, abra «Padrão». Uma configuração só traz o que muda, e o resto entra com o padrão.

Abrir arruma a cena do zero, e por isso dá para comparar duas configurações abrindo uma depois da outra. **Desfazer**, ao lado do título, volta ao que estava na tela.

Um arquivo novo nesta pasta aparece na lista depois de publicado. O título vem de `options.title`, ou da primeira linha do comentário do começo; a descrição, da primeira frase do resto dele.

## Diagramas

| Arquivo | O que mostra | Experimente com |
| :--- | :--- | :--- |
| [01-comeco](diagramas/01-comeco.yaml) | nós, arestas e textos | |
| [02-fluxograma](diagramas/02-fluxograma.yaml) | passos em ordem e decisões | [02-reto](configs/02-reto.yaml) |
| [03-arquitetura](diagramas/03-arquitetura.yaml) | containers aninhados; recolher, abrir e entrar | [06-pontas-livres](configs/06-pontas-livres.yaml) |
| [04-titulo-do-container](diagramas/04-titulo-do-container.yaml) | ninguém cruza o título, e dá para pousar nele | [03-curvo](configs/03-curvo.yaml) |
| [05-maquina-de-estados](diagramas/05-maquina-de-estados.yaml) | laço, ida e volta, texto em toda aresta | [03-curvo](configs/03-curvo.yaml) |
| [06-formas](diagramas/06-formas.yaml) | todas as formas, borda, tamanho e detalhe | [07-pontas-nas-quinas](configs/07-pontas-nas-quinas.yaml) |
| [07-pontas](diagramas/07-pontas.yaml) | onde e como a aresta toca o nó; os seis desenhos de ponta | [10-setas-dos-dois-lados](configs/10-setas-dos-dois-lados.yaml) |
| [08-modos-na-mesma-cena](diagramas/08-modos-na-mesma-cena.yaml) | os três roteamentos lado a lado | trocar o Roteamento no topo |
| [09-regioes](diagramas/09-regioes.yaml) | prender, atrair, repelir e ordenar | Debug: Regiões e Forças |
| [10-formas-de-regiao](diagramas/10-formas-de-regiao.yaml) | as oito zonas | Debug: Regiões |
| [11-todos-no-mesmo-lugar](diagramas/11-todos-no-mesmo-lugar.yaml) | cinco nós presos ao mesmo ponto, com avisos | Debug: Conflitos |
| [12-raias](diagramas/12-raias.yaml) | raias como containers em ordem | recolher uma raia |
| [13-organograma](diagramas/13-organograma.yaml) | níveis alinhados e uma variável de distância | [05-cantos-vivos](configs/05-cantos-vivos.yaml) |
| [14-camadas-de-visao](diagramas/14-camadas-de-visao.yaml) | ligar e desligar partes pelos chips | desligar «interno» |
| [15-sobrepor-e-ceder](diagramas/15-sobrepor-e-ceder.yaml) | quem pode ficar em cima de quem, e quem cede, com aviso | Debug: Caixas e Conflitos |
| [16-medidas](diagramas/16-medidas.yaml) | tamanhos em proporção de outros, e contas | |
| [17-modelo-de-dados](diagramas/17-modelo-de-dados.yaml) | pé de galinha e outras pontas | [04-reto-com-voltas-largas](configs/04-reto-com-voltas-largas.yaml) |
| [18-rede-grande](diagramas/18-rede-grande.yaml) | 33 nós e 40 arestas | [12-compacta](configs/12-compacta.yaml), [13-arejada](configs/13-arejada.yaml), [16-cabo-forte](configs/16-cabo-forte.yaml) |
| [19-lacos-e-paralelas](diagramas/19-lacos-e-paralelas.yaml) | cinco laços, laço de container, três paralelas | [08-pontas-no-mesmo-ponto](configs/08-pontas-no-mesmo-ponto.yaml), [12-compacta](configs/12-compacta.yaml) |
| [20-com-avisos](diagramas/20-com-avisos.yaml) | erros de propósito, para ver a barra | corrigir um por um |

## Configurações

| Arquivo | O que muda |
| :--- | :--- |
| [01-padrao](configs/01-padrao.yaml) | nada: é a configuração completa com que o app nasce |
| [02-reto](configs/02-reto.yaml), [03-curvo](configs/03-curvo.yaml) | o roteamento |
| [04-reto-com-voltas-largas](configs/04-reto-com-voltas-largas.yaml), [05-cantos-vivos](configs/05-cantos-vivos.yaml) | o raio das dobras |
| [06-pontas-livres](configs/06-pontas-livres.yaml), [07-pontas-nas-quinas](configs/07-pontas-nas-quinas.yaml) | onde a aresta toca o nó |
| [08-pontas-no-mesmo-ponto](configs/08-pontas-no-mesmo-ponto.yaml), [09-pontas-espacadas](configs/09-pontas-espacadas.yaml) | a distância entre pontas e entre linhas |
| [10-setas-dos-dois-lados](configs/10-setas-dos-dois-lados.yaml), [11-sem-setas](configs/11-sem-setas.yaml) | o desenho das pontas |
| [12-compacta](configs/12-compacta.yaml), [13-arejada](configs/13-arejada.yaml) | a folga em volta dos nós |
| [21-setas-grossas](configs/21-setas-grossas.yaml) | setas grandes com folga pequena: o corpo de cada ponta e o colisor de cada linha |
| [14-sem-desvio](configs/14-sem-desvio.yaml), [19-sem-separacao](configs/19-sem-separacao.yaml) | desligam o desvio das arestas e a separação dos nós |
| [15-cabo-frouxo](configs/15-cabo-frouxo.yaml), [16-cabo-forte](configs/16-cabo-forte.yaml) | quanto a aresta puxa os nós |
| [17-devagar](configs/17-devagar.yaml), [18-arrasto-vivo](configs/18-arrasto-vivo.yaml) | o movimento |
| [20-com-avisos](configs/20-com-avisos.yaml) | erros de propósito, para ver a barra |
