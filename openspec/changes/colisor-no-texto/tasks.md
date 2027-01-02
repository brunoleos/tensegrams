## 1. O lugar do texto

- [x] 1.1 O texto fica no container da sua aresta, entra nos que ela atravessa se `text.enter` deixa, e nunca toca uma parede (`tests/routing/texts.test.js`)
- [x] 1.2 Texto com corpo fica no corpo; sai a volta que o soltava. Em toda cena da suíte, o texto está no seu colisor
- [x] 1.3 Em `straight` e `curved`, quem não cabe na linha fica onde coube na rota de medida, e a linha passa por ele; teste nos três modos

## 2. O pedido de espaço

- [x] 2.1 O motor começa só com os textos de laço, e abre espaço para outros partindo da cena assentada (`tests/layout/edge-texts.test.js`)
- [x] 2.2 Um módulo só decide quem pede: em cada nó, o de linha mais curta pela rota de medida. Usado pelo app e pela bancada
- [x] 2.3 No app, o pedido acontece quando a cena para e ninguém está arrastando; o espaço aberto passa para a sessão seguinte
- [x] 2.4 Os nós ficam nos mesmos lugares nos três modos; teste em três cenas reais
- [x] 2.5 O texto anda com os seus dois nós, e a linha não faz degrau para alcançá-lo

## 3. A parede

- [x] 3.1 A parede de um container aberto conta como uma linha, para o texto e para as arestas (`tests/routing/lanes.test.js`)

## 4. Config, depuração e documentos

- [x] 4.1 Entram `text.enter` e `live.roomKick`, sai `router.roundsMoving`. README e `exemplos/configs/01-padrao.yaml` juntos
- [x] 4.2 «Caixas» mostra o colisor no texto, «Textos» diz quem pediu espaço, e «Espaços» mede a linha até a parede (`tests/renderer/debug.test.js`)
- [x] 4.3 README: como o texto acha lugar

## 5. Provas

- [x] 5.1 Três regras novas na suíte da DSL: o texto tem um lugar só, respeita os containers, e a linha não corre sobre a parede. 2.395 cenas as cumprem
- [x] 5.2 Os testes de «espaço guardado» reescritos para a regra nova; os dois que saíram têm o motivo no proposal
- [x] 5.3 `bench/dsl/limites.json` continua vazio
- [x] 5.4 Medidas antes e depois no design
- [x] 5.5 Doze mutantes, novos ou refeitos, todos derrubados pelos testes
- [x] 5.6 E2E numa cópia: 157 passam, 5 são pulados e 4 falham. Duas são de `17-debug-export`, do navegador remoto desta máquina. As outras duas, `20-open-save:102` e `22-mvp:29`, esgotaram o tempo com a máquina carregada; repetidas, passaram as duas na segunda vez. `22-mvp:29` leva de 12 a 19 s na cena `containers`, com limite de 20 s, e antes levava de 12 a 16 s
- [x] 5.7 Página com as cenas antes e depois, com a depuração ligada, mostrada ao autor
- [x] 5.8 As doze cenas da prova cumprem as regras. O placar, com as imagens, é refeito quando o autor for julgar as cenas

## 6. Publicar

- [x] 6.1 Unit verde, diff revisado, commit e push, com o sim do autor
- [x] 6.2 E2E, publicação e smoke no CI (`6ab9d9a`): 194 passam
