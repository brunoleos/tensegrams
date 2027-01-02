// A configuração com que o app nasce (spec configuracao): todas as chaves, com
// os seus padrões. É a única fonte deles, e nenhum número que decide o desenho mora em
// outro lugar (tests/docs/numbers-guard.test.js). O motor e o roteamento leem daqui os
// valores (DEFAULT_CONFIG, em config.js), o painel mostra este texto, e uma
// chave que falta na config do usuário volta com o que está escrito aqui.
//
// O texto está na forma em que a biblioteca `yaml` o escreve: completar ou
// editar uma chave não muda o resto (tests/dsl/config.test.js confere).
//
// Motivos dos valores, medidos na bancada:
//   live.centerReach  com 37,5 linhas a cena de 100 nós ficava frouxa: inserir um nó
//                deslocava a cena 10 linhas em vez de 2 (syn:100, addNode); com
//                125, não. A força cresce até o alcance e depois é constante.
//   live.tension a força do cabo de cada aresta. Entre 4 e 16, com `center` entre
//                0,001 e 0,004, a legibilidade quase não muda.
//   live.slack   com uma linha inteira, os nós paravam quase alinhados, e a aresta
//                ficava com um degrau.
//   live.center  com 0,012 ele disputava com o cabo, e menos nós se alinhavam.
//   live.collisionK   contato P puro (ADR-0011): f = Kp·pen. O termo integral mantinha
//                ciclo-limite e dobrava o assentamento. 0,9 com 2 sub-passos
//                assenta limpo; com 1, vibra (ex:+syn:30+syn:100 × 5 seeds).
//   live.velocityCap  sem limite o pico chegava a 368 com nós empilhados.
//   live.textGap a folga do nó já guarda o lugar da seta; o texto só precisa não
//                encostar nos outros.
//   live.roomKick     com 0,012, os nós afastados não voltavam a se alinhar; com 0,1, a cena
//                leva 20% mais passos, e A4 não para em 3.000.
//   live.warmKick     com 0,05, reabrir a mesma cena de 100 nós a deslocava em até 2
//                linhas; com 0,01, um terço de linha.
//   cost.turn    sem o custo da dobra, um Z limpo perdia para três dobras que poupavam
//                poucas unidades.
//   router.clearance  a primeira cobre a fração de unidade que o motor deixa entre dois nós
//                encostados na folga: sem ela, o corredor entre os dois estaria fechado.
export const CONFIG_TEXT = `# Padrões do desenho e do motor. A exceção de um nó ou de uma aresta vai no diagrama.
# line = a altura de uma linha de texto; arrow = o tamanho da seta de cada aresta;
# head = o desenho de cada ponta: a seta ou, sem ela, a espessura da linha.
router:
  # por onde a aresta passa
  mode: manhattan # straight | manhattan | curved
  radius: 0.5 * line # 0 = canto vivo
  clearance: [ 0.95, 0.5, 0.2, 0.05 ] # frações da folga do nó que o desvio tenta, da maior para a menor
  slack: 0.6 # fração da folga que basta a uma linha que não desvia
  finish: 0.25 # fração da folga que o canto, a curva e as linhas vizinhas não invadem
  grazing: 5 # ângulo mínimo entre a linha e o contorno do nó, em graus
  stubShrink: 0.5 # até que fração o toco encolhe num lugar apertado, sem entrar no corpo da ponta
  textGate: 0.25 * line # a que distância do texto a linha se alinha para entrar nele
  textMiddle: 0.25 # beirada do texto por onde a linha não entra, em fração do lado
  sweeps: 3 # repassadas para repartir os vértices de um nó
  rounds: 8 # vezes que straight e curved se refazem porque um texto não coube na linha
cost:
  # quanto cada coisa custa numa rota, em comprimento de linha
  turn: 1 * line # uma dobra
  keep: 1 * line # trocar de ponto de contato com a cena em movimento
  sideways: 1 * line # entrar no texto por um lado e sair por outro que não o oposto
  closer: 15 * line # cada passo de folga mais apertada
  over: 625 * line # passar por cima de alguém
  covered: 6250 * line # a seta sob um nó vizinho
  shared: 625000 * line # mais pontas num contato do que cabem nele
lanes:
  # linhas no mesmo corredor
  over: 0.0625 * line # mais perto que isto, uma está sobre a outra
  together: 0.5 * line # juntas por menos que isto, não se confundem
  window: 4 # até onde uma procura a outra, e quem faz o corredor com ela, em distâncias pedidas
  shrink: 0.85 # quanto a distância encolhe a cada vez que não cabe
  passes: 30 # repassadas de cada vez
  rounds: 12 # vezes que a distância pode encolher
curve:
  # router.mode curved
  lever: 0.5 # quanto a curva de um trecho só segue os tocos
  refine: 4 # vezes que ela se aproxima da linha para não encostar num nó
  samples: 10 # pontos por trecho, para conferir onde ela passa
loop:
  # aresta de um nó para ele mesmo
  reach: 0.6 # quanto se afasta do nó, em fração do menor lado
  pads: 1.2 # e no máximo, em folgas do nó
  least: 0.5 * line # e no mínimo
  fit: 0.75 # fração do vão até o vizinho que ele pode ocupar
  ring: 1.1 * line # entre um laço e o seguinte
endpoints:
  # como a aresta toca o nó
  snap: shape # o padrão de cada forma
  angle: 0 # 0 = perpendicular ao nó, 90 = livre
  stub: 2 * arrow # trecho reto junto ao nó
  neck: 0.25 * arrow # a linha que sempre aparece atrás do desenho da ponta; os dois juntos são o corpo que ninguém cobre
  spacing: head + 0.5 * arrow # entre pontas e entre linhas vizinhas: o que se desenha ali e um vão; 0 = podem se sobrepor
  start: { style: none }
  end: { style: filledArrow }
edge:
  # o traço da aresta
  thickness: 1.5 # em bordas (1 = a mais fina)
  arrow: 8 # tamanho da seta, em espessuras da linha
node:
  # o tamanho e a forma do nó
  width: 9 * line # largura mínima
  height: 3 * line # altura mínima
  padding: 1 * line # do texto à borda
  shapePadding: 0.5 * line # do texto ao contorno, nas formas que não são retângulo
  border: 1 # em bordas
  round: 0.375 * line # raio do canto
  polygon: 6 # lados
  star: 5 # pontas
  starValley: 0.5 # do centro ao vale, em fração do centro à ponta
  circle: 96 # lados do polígono que faz as vezes do círculo na rota
container:
  # a caixa com nós dentro
  header: 1.5 * line # altura do cabeçalho
  padding: 1.5 * line # da borda ao conteúdo
  titleInset: 0.625 * line # da borda ao título
text:
  # as fontes, e o lugar do texto da aresta
  node: 0.8125 * line # tamanho da fonte
  edge: 0.6875 * line # a do texto da aresta
  title: 0.6875 * line # o título do container
  detail: 0.275 * line # a do detalhe
  detailLine: 0.375 * line # altura de uma linha do detalhe
  detailPadding: 0.375 * line # do detalhe à borda
  titleSpacing: 0.04 # entre as letras do título, em fontes
  edgeHeight: 1.25 # altura da caixa do texto da aresta, em fontes
  baseline: 0.36 # do meio do texto à linha de base, em fontes
  cutX: 0.25 * line # recorte da linha ao lado do texto
  cutY: 0.0625 * line # e acima e abaixo dele
  fromNode: 0.25 * line # distância mínima do texto a um nó
  fromLine: 0.125 * line # e a outra linha, a uma parede ou a outro texto
  enter: true # o texto pode ficar dentro de um container em que a aresta entra
  step: 0.25 * line # de quanto em quanto se procura lugar na linha
region:
  # as regiões que não dizem o seu
  reach: 7.5 * line # o reach de quem não o declara
  k: 4 # a força de quem não a declara
  point: 0.375 * line # raio do ponto desenhado
  label: 0.375 * line # do contorno ao nome
collision:
  # ninguém cobre ninguém
  nodePad: 1.5 * line # folga de cada lado do nó
  avoidNodes: true
  weight: 0.5
  tight: 0.25 # até que fração a folga aperta para uma região rígida valer
live:
  # o motor: as forças, o passo e quando ele para
  tension: 8 # quanto a aresta puxa os seus dois nós; 0 = não puxa
  slack: 0.25 * line # a que distância do alinhamento ela começa a afrouxar
  center: 0.004
  centerReach: 125 * line
  damping: 0.82
  collision: true
  collisionK: 0.9
  textGap: 0.25 # folga do texto da aresta, em fração da folga do nó
  textPull: 0.1 # quanto o texto é puxado para o meio do vão
  textReach: 2 * line # até que distância essa força cresce
  textSwitch: 1 * line # o que o texto poupa para trocar de eixo
  substeps: 2 # partes em que cada passo se divide
  velocityCap: 2 * line # o máximo que um nó anda por passo
  restSpeed: 0.00625 * line # abaixo disto por passo, está parado
  restTicks: 20 # passos parado até o motor desligar
  alphaDecay: 0.012
  alphaMin: 0.003
  alphaKick: 0.5
  reflowKick: 0.1
  warmKick: 0.01
  roomKick: 0.04 # calor com que os nós se afastam por uma ponta, uma linha ou um texto sem lugar
  roomEvery: 30 # passos entre um pedido de lugar atendido e o seguinte
  interactionMode: frozen # frozen | flow
  routeBudget: 12 # ms por quadro para as arestas desviarem com a cena em movimento
  routeRetry: 5 # quadros até tentar de novo, dobrando a cada vez
  routeRetryMax: 160 # e no máximo
rules:
  # como as regras que não cabem juntas se resolvem
  tolerance: 0.125 * line # quanto pode faltar numa regra que vale
  passes: 6 # repassadas de todas as regras por passo
  sweeps: 4 # repassadas de uma regra sobre os seus nós
  hurt: 8 # peso de ferir uma regra diante de andar mais
  wary: 12 # repassadas em que anda devagar quem foi posto em cima de alguém
  creep: 0.0625 * line # o quanto ele anda em cada uma
  lost: 120 # repassadas até desistir de uma regra que não cabe
  loosen: 1.5 # com o vão deste tamanho, em folgas, ela volta a ser tentada
seed:
  # onde os nós nascem
  length: 10 * line # distância entre dois nós ligados
  rounds: 60 # iterações até o arranjo de partida
  radius: 11.25 * line # o círculo de partida
  ring: 2.1875 * line # entre um círculo e o seguinte
  rings: 4 # quantos círculos
  turns: 16 # direções em que um nó novo procura lugar
  step: 0.5 # quanto ele se afasta a cada volta, em fração da primeira
view:
  # a câmera e o toque
  seen: 0.03125 * line # diferença menor que isto não se vê, e não muda o desenho
  textFrom: 0.4 # tamanho na tela a partir do qual o texto aparece (1 = o de leitura)
  titleFrom: 0.18 # e o título de um container
  detailFrom: 2.5 # e o detalhe de um nó
  minZoom: 0.1 # o zoom mais afastado
  maxZoom: 8 # vezes o tamanho de leitura do container mais fundo
  deepZoom: 4096 # o teto, com containers muito reduzidos
  fitZoom: 1 # o máximo do botão Ajustar
  fitMargin: 2.5 * line # em volta da cena, ao ajustar
  around: 12.5 * line # o que se desenha além da tela
  inside: 0.6 # fração da tela que um container ocupa para se dizer que se está nele
  wheel: 1.1 # um passo da roda do mouse
  keys: 1.2 # e das teclas + e -
  buttons: 1.25 # e dos botões
  tapMove: 0.3125 * line # quanto o dedo pode andar num toque
  doubleTap: 300 # ms
  longPress: 450 # ms
  buzz: 15 # ms que o celular vibra quando o toque longo vale
debug:
  # as marcas da depuração
  mark: 0.1875 * line # tamanho das marcas
  font: 0.625 * line # tamanho dos nomes e números
  fill: 0.12 # opacidade dos fundos
  faint: 0.45 # e das linhas de apoio
  force: 4 # comprimento da flecha, por unidade de força
`;
