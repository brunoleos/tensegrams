// A configuração com que o app nasce (spec configuracao): todas as chaves, com
// os seus padrões. É a única fonte deles. O motor e o roteamento leem daqui os
// valores (DEFAULT_CONFIG, em config.js), o painel mostra este texto, e uma
// chave que falta na config do usuário volta com o que está escrito aqui.
//
// O texto está na forma em que a biblioteca `yaml` o escreve: completar ou
// editar uma chave não muda o resto (tests/dsl/config.test.js confere).
//
// Motivos dos valores do motor, medidos na bancada:
//   centerReach  com 37,5 linhas a cena de 100 nós ficava frouxa: inserir um nó
//                deslocava a cena 10 linhas em vez de 2 (syn:100, addNode); com
//                125, não. A força cresce até o alcance e depois é constante.
//   tension      a força do cabo de cada aresta. Entre 4 e 16, com `center` entre
//                0,001 e 0,004, a legibilidade quase não muda.
//   center       com 0,012 ele disputava com o cabo, e menos nós se alinhavam.
//   collisionK   contato P puro (ADR-0011): f = Kp·pen. O termo integral mantinha
//                ciclo-limite e dobrava o assentamento. 0,9 com 2 sub-passos
//                assenta limpo; com 1, vibra (ex:+syn:30+syn:100 × 5 seeds).
//   textGap      a folga do nó já guarda o lugar da seta; o texto só precisa não
//                encostar nos outros.
//   warmKick     com 0,05, reabrir a mesma cena de 100 nós a deslocava em até 2
//                linhas; com 0,01, um terço de linha.
export const CONFIG_TEXT = `# Padrões do desenho e do motor. A exceção de um nó ou de uma aresta vai no diagrama.
router:
  mode: manhattan # straight | manhattan | curved
  radius: 0.5 * line # 0 = canto vivo
endpoints:
  snap: shape # o padrão de cada forma
  angle: 0 # 0 = perpendicular ao nó, 90 = livre
  stub: 2 * arrow # trecho reto junto ao nó
  spacing: 1.5 * arrow # entre pontas e entre linhas vizinhas; 0 = podem se sobrepor
  start: { style: none }
  end: { style: filledArrow }
collision:
  nodePad: 1.5 * line # folga de cada lado do nó
  avoidNodes: true
  weight: 0.5
live:
  tension: 8 # quanto a aresta puxa os seus dois nós; 0 = não puxa
  center: 0.004
  centerReach: 125 * line
  damping: 0.82
  collision: true
  collisionK: 0.9
  textGap: 0.25 # folga do texto da aresta, em fração da folga do nó
  alphaDecay: 0.012
  alphaMin: 0.003
  alphaKick: 0.5
  reflowKick: 0.1
  warmKick: 0.01
  interactionMode: frozen # frozen | flow
`;
