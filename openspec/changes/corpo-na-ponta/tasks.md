## 1. O corpo

- [x] 1.1 `neck` na config, no nó e na ponta da aresta; saem `router.stubHead` e `router.stubLeast` (`tests/dsl/endpoint-params.test.js`, `tests/dsl/config.test.js`)
- [x] 1.2 O corpo de cada ponta, com e sem desenho (`tests/routing/end-body.test.js`)
- [x] 1.3 O toco, a dobra, o arredondamento e o laço param no corpo (`tests/routing/endpoints.test.js`, `tests/routing/finish.test.js`, `tests/routing/loops.test.js`)
- [x] 1.4 O texto não fica sobre o corpo de nenhuma ponta (`tests/routing/texts.test.js`)

- [x] 1.5 A caixa de cada ponta sai do desenho dela: `head` nos comprimentos, e o novo padrão do `spacing` (`tests/dsl/endpoint-params.test.js`, `tests/routing/end-body.test.js`)
- [x] 1.6 A linha vai por fora do corpo das pontas alheias, nos três modos (`tests/routing/end-body.test.js`)
- [x] 1.7 Um lado recebe só as pontas que cabem, e duas paralelas ficam retas (`tests/routing/endpoints.test.js`)

## 2. Abrir espaço

- [x] 2.1 A rota diz quem está sobre qual ponta (`tests/routing/crowded.test.js`)
- [x] 2.2 Os dois se afastam o que falta: nós da aresta, terceiro nó, texto, parede e laço (`tests/layout/room.test.js`)
- [x] 2.3 Os três modos dão os mesmos lugares, e uma edição mantém o vão aberto (`tests/layout/room.test.js`)
- [x] 2.4 O lugar da ponta vence a região rígida, com aviso (`tests/layout/room.test.js`)
- [x] 2.5 A linha do laço sobre a ponta de outro nó, e a dobra antes da parede (`tests/routing/crowded.test.js`)

## 3. Consertos

- [x] 3.1 A linha presa entre duas paredes fica no meio (`tests/routing/lanes.test.js`)
- [x] 3.2 A ponta rente ao próprio texto ainda acha caminho (`tests/routing/endpoints.test.js`)

- [x] 3.3 Três linhas que pedem uma volta ficam numa fila só (`tests/routing/lanes.test.js`)

## 4. Colisores de trecho, dobra e nó que cresce

- [x] 4.1 Horizontais se separam de horizontais, e verticais, de verticais; a rota diz quem aperta o corredor e quanto falta (`tests/routing/lanes.test.js`, `tests/routing/crowded.test.js`)
- [x] 4.2 Os dois lados do corredor se afastam, só no eixo dele; o que ninguém usa mais se fecha (`tests/layout/corridor.test.js`)
- [x] 4.3 O arco inteiro cabe entre a seta e a primeira dobra (`tests/routing/end-body.test.js`, `tests/layout/corridor.test.js`)
- [x] 4.4 O nó sem `size` cresce no lado cheio, depois de tudo (`tests/layout/corridor.test.js`)
- [x] 4.5 O texto guarda distância da caixa das pontas (`tests/routing/texts.test.js`)
- [x] 4.6 Pedir de novo a cada `live.roomEvery` passos (`tests/layout/corridor.test.js`)
- [x] 4.7 Sai `assign.js`, que ninguém usa mais

## 5. Depuração e documentos

- [x] 5.1 «Caixas», «Pontas» e «Espaços» mostram o corpo, o `neck`, o vão aberto e a distância que a linha guarda de uma ponta (`tests/renderer/debug.test.js`)
- [x] 5.2 O colisor de cada trecho, o tamanho de antes do nó que cresceu e a cota dos corredores (`tests/renderer/debug.test.js`)
- [x] 5.3 README, `exemplos/configs/01-padrao.yaml` e a pergunta 10 de `PENDENCIAS.md`

## 6. Provas

- [x] 6.1 Quatro regras novas na suíte da DSL: ninguém sobre o corpo de uma ponta, nem linha alheia; nenhum trecho em cima de outro; nenhuma dobra em bico; `07-pontas` com `12-compacta` cumpre todas
- [x] 6.2 Medidas no design, com o código final
- [x] 6.3 Mutantes novos derrubados, numa cópia do repositório
- [x] 6.4 Página com as cenas antes e depois, com a depuração ligada, mostrada ao autor

## 7. Publicar

- [x] 7.1 Unit verde, diff revisado, commit e push, com o sim do autor
- [ ] 7.2 E2E, publicação e smoke no CI
