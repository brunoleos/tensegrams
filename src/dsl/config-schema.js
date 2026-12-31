// O que cada chave da configuração aceita (spec configuracao): o tipo e os
// limites, para validar o texto e montar o editor do painel, e a ajuda. O valor
// padrão não mora aqui, e sim no texto de config-default.js.
//
// path:         caminho da chave, desde a raiz
// type:         'number' | 'length' | 'boolean' | 'enum' | 'snap'
//               'length' é um comprimento (P8), escrito com uma referência de
//               tamanho; o painel edita o coeficiente dela (`unit`)
// min/max/step: limites do número ou do coeficiente
// optional:     chave que só existe quando alguém a escreve: sem ela, vale a
//               chave comum de que ela é a exceção

import { EDGE_STYLE_PRESETS } from './attr-set.js';

export const MODES = ['manhattan', 'straight', 'curved'];

const SNAP_HELP = 'shape (o padrão da forma), any (qualquer lugar), midpoint, outerVertex, innerVertex, uma lista deles, { count, from } ou { angles }.';
// As chaves de uma ponta, comuns às duas ou só de uma.
const end = (at, who, optional) => [
  { path: [...at, 'snap'], type: 'snap', optional, help: `${who}: em que ponto do nó tocam. ${SNAP_HELP}` },
  { path: [...at, 'angle'], type: 'number', min: 0, max: 90, step: 5, optional,
    help: `${who}: quanto a chegada pode se afastar da perpendicular do contorno, em graus.` },
  { path: [...at, 'stub'], type: 'length', unit: 'arrow', min: 0, max: 8, step: 0.25, optional,
    help: `${who}: comprimento do trecho reto junto ao nó, em tamanhos da seta.` },
  { path: [...at, 'spacing'], type: 'length', unit: 'arrow', min: 0, max: 8, step: 0.25, optional,
    help: `${who}: distância entre pontas vizinhas no mesmo lado, e entre linhas no mesmo corredor, em tamanhos da seta (0 = podem se sobrepor).` },
];

export const SCHEMA = [
  { path: ['router', 'mode'], type: 'enum', values: MODES,
    help: 'Como a aresta dobra: manhattan (só na horizontal e na vertical), straight (retas em qualquer ângulo) ou curved.' },
  { path: ['router', 'radius'], type: 'length', unit: 'line', min: 0, max: 8, step: 0.125,
    help: 'Raio dos vértices em straight e manhattan, em linhas de texto (0 = canto vivo).' },
  ...end(['endpoints'], 'Todas as pontas', false),
  { path: ['endpoints', 'start', 'style'], type: 'enum', values: EDGE_STYLE_PRESETS, help: 'O desenho da ponta do início.' },
  { path: ['endpoints', 'end', 'style'], type: 'enum', values: EDGE_STYLE_PRESETS, help: 'O desenho da ponta do fim.' },
  ...end(['endpoints', 'start'], 'Só as pontas do início', true),
  ...end(['endpoints', 'end'], 'Só as pontas do fim', true),

  { path: ['collision', 'nodePad'], type: 'length', unit: 'line', min: 0, max: 4, step: 0.125,
    help: 'Folga de cada lado do nó, em linhas de texto: na separação e no desvio das arestas.' },
  { path: ['collision', 'avoidNodes'], type: 'boolean',
    help: 'Arestas desviam de todo nó que não é sua ponta, salvo os de uma camada de sobreposição da aresta (overlap).' },
  { path: ['collision', 'weight'], type: 'number', min: 0, max: 1, step: 0.05,
    help: 'Peso dos nós na separação (0 cede tudo, 1 não cede); o atributo weight do nó sobrepõe.' },

  { path: ['live', 'tension'], type: 'number', min: 0, max: 64, step: 1,
    help: 'Força com que cada aresta puxa os seus dois nós, para ficar curta e reta (0 = não puxa).' },
  { path: ['live', 'center'], type: 'number', min: 0, max: 1, step: 0.001,
    help: 'Atrator central: força por unidade de distância ao centro da cena (dentro do alcance; além dele, satura).' },
  { path: ['live', 'centerReach'], type: 'length', unit: 'line', min: 0, max: 300, step: 5,
    help: 'Alcance do atrator central, em linhas de texto: a força cresce até aqui e depois fica constante.' },
  { path: ['live', 'damping'], type: 'number', min: 0, max: 1, step: 0.01,
    help: 'Amortecimento (fração de velocidade que sobrevive a cada passo).' },
  { path: ['live', 'collision'], type: 'boolean',
    help: 'Separação de nós, containers e textos. Desligar serve para experimento.' },
  { path: ['live', 'collisionK'], type: 'number', min: 0, max: 1, step: 0.01,
    help: 'Rigidez do contato de colisão (força proporcional à penetração; 0 = não separa).' },
  { path: ['live', 'textGap'], type: 'number', min: 0, max: 1, step: 0.05,
    help: 'Folga em volta do texto de uma aresta, em fração da folga do nó.' },
  { path: ['live', 'alphaDecay'], type: 'number', min: 0.001, max: 0.1, step: 0.001,
    help: 'Velocidade de resfriamento da simulação por passo (menor = assenta mais devagar).' },
  { path: ['live', 'alphaMin'], type: 'number', min: 0.0001, max: 0.05, step: 0.0001,
    help: 'Calor em que a simulação congela.' },
  { path: ['live', 'alphaKick'], type: 'number', min: 0, max: 1, step: 0.01,
    help: 'Calor injetado ao arrastar e soltar.' },
  { path: ['live', 'reflowKick'], type: 'number', min: 0, max: 1, step: 0.01,
    help: 'Calor do reinício quando algum nó sai (removido, escondido, recolhido): os que sobram se reorganizam.' },
  { path: ['live', 'warmKick'], type: 'number', min: 0, max: 1, step: 0.005,
    help: 'Calor mínimo ao reabrir a cena depois de editar a descrição ou a config.' },
  { path: ['live', 'interactionMode'], type: 'enum', values: ['frozen', 'flow'],
    help: 'frozen: durante o arrasto os outros nós ficam suspensos. flow: simulação contínua, nada é suspenso.' },
];

const BY_PATH = new Map(SCHEMA.map((s) => [s.path.join('.'), s]));

export const schemaAt = (path) => BY_PATH.get(path.join('.')) || null;

// Chaves que existem logo abaixo de `parentPath` (vazio numa folha).
export function knownChildrenAt(parentPath) {
  const out = new Set();
  for (const { path } of SCHEMA) {
    if (path.length > parentPath.length && parentPath.every((k, i) => path[i] === k)) out.add(path[parentPath.length]);
  }
  return [...out];
}
