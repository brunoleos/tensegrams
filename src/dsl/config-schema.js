// O que cada chave da configuração aceita (spec configuracao): o tipo e os
// limites, para validar o texto e montar o editor do painel, e a ajuda. O valor
// padrão não mora aqui, e sim no texto de config-default.js.
//
// path:         caminho da chave, desde a raiz
// type:         'number' | 'length' | 'list' | 'boolean' | 'enum' | 'snap'
//               'length' é um comprimento (P8), escrito com uma referência de
//               tamanho; o painel edita o coeficiente dela (`unit`)
// min/max/step: limites do número, do coeficiente ou de cada item da lista
// whole:        só número inteiro
// help:         a ajuda do painel; sem ela, o comentário da chave no texto dos padrões
// space:        é uma distância entre elementos, e tem marca na depuração (renderer/debug.js)
// optional:     chave que só existe quando alguém a escreve: sem ela, vale a
//               chave comum de que ela é a exceção

import { parseDocument, isMap } from 'yaml';
import { EDGE_STYLE_PRESETS, SIDES_RANGE } from './attr-set.js';
import { CONFIG_TEXT } from './config-default.js';

export const MODES = ['manhattan', 'straight', 'curved'];

const SNAP_HELP = 'shape (o padrão da forma), any (qualquer lugar), midpoint, outerVertex, innerVertex, uma lista deles, { count, from } ou { angles }.';
// As chaves de uma ponta, comuns às duas ou só de uma.
const end = (at, who, optional) => [
  { path: [...at, 'snap'], type: 'snap', optional, help: `${who}: em que ponto do nó tocam. ${SNAP_HELP}` },
  { path: [...at, 'angle'], type: 'number', min: 0, max: 90, step: 5, optional,
    help: `${who}: quanto a chegada pode se afastar da perpendicular do contorno, em graus.` },
  { path: [...at, 'stub'], type: 'length', unit: 'arrow', min: 0, max: 8, step: 0.25, optional, space: true,
    help: `${who}: comprimento do trecho reto junto ao nó, em tamanhos da seta.` },
  { path: [...at, 'neck'], type: 'length', unit: 'arrow', min: 0, max: 4, step: 0.05, optional, space: true,
    help: `${who}: a linha que sempre aparece atrás da ponta. Com o desenho dela, forma um corpo que ninguém cobre.` },
  { path: [...at, 'spacing'], type: 'length', unit: 'arrow', min: 0, max: 8, step: 0.25, optional, space: true,
    help: `${who}: distância entre pontas vizinhas no mesmo lado, e entre linhas no mesmo corredor: head, o que se desenha ali (a seta ou, sem ela, a linha), mais um vão (0 = podem se sobrepor).` },
];

// Uma linha por chave: [min, max, passo] de um número, ou de um comprimento em `line`.
const block = (name, keys) => Object.entries(keys).map(([key, more]) => ({ path: [name, key], ...more }));
const number = (min, max, step, more) => ({ type: 'number', min, max, step, ...more });
const whole = (min, max) => number(min, max, 1, { whole: true });
const line = (min, max, step, more) => ({ type: 'length', unit: 'line', min, max, step, ...more });
const SPACE = { space: true };

const KEYS = [
  { path: ['router', 'mode'], type: 'enum', values: MODES,
    help: 'Como a aresta dobra: manhattan (só na horizontal e na vertical), straight (retas em qualquer ângulo) ou curved.' },
  { path: ['router', 'radius'], type: 'length', unit: 'line', min: 0, max: 8, step: 0.125,
    help: 'Raio dos vértices em straight e manhattan, em linhas de texto (0 = canto vivo).' },
  ...block('router', {
    clearance: { type: 'list', min: 0, max: 1, step: 0.05, space: true },
    slack: number(0, 1, 0.05, SPACE), finish: number(0, 1, 0.05, SPACE), grazing: number(0, 45, 1),
    stubShrink: number(0, 1, 0.05, SPACE),
    textGate: line(0, 2, 0.0625, SPACE), textMiddle: number(0, 0.5, 0.05, SPACE),
    sweeps: whole(1, 20), rounds: whole(1, 50),
  }),
  ...block('cost', {
    turn: line(0, 100, 0.25), keep: line(0, 100, 0.25), sideways: line(0, 100, 0.25), closer: line(0, 1000, 1),
    over: line(0, 1e9, 1), covered: line(0, 1e9, 1), shared: line(0, 1e9, 1),
  }),
  ...block('lanes', { over: line(0, 2, 0.03125), together: line(0, 8, 0.125, SPACE), window: number(1, 20, 0.5), shrink: number(0.05, 0.99, 0.01), passes: whole(1, 200), rounds: whole(1, 100) }),
  ...block('curve', { lever: number(0, 1, 0.05), refine: whole(0, 10), samples: whole(1, 100) }),
  ...block('loop', {
    reach: number(0, 4, 0.05, SPACE), pads: number(0, 8, 0.05, SPACE), least: line(0, 8, 0.125, SPACE),
    fit: number(0.05, 1, 0.05, SPACE), ring: line(0, 8, 0.05, SPACE),
  }),
  ...end(['endpoints'], 'Todas as pontas', false),
  { path: ['endpoints', 'start', 'style'], type: 'enum', values: EDGE_STYLE_PRESETS, help: 'O desenho da ponta do início.' },
  { path: ['endpoints', 'end', 'style'], type: 'enum', values: EDGE_STYLE_PRESETS, help: 'O desenho da ponta do fim.' },
  ...end(['endpoints', 'start'], 'Só as pontas do início', true),
  ...end(['endpoints', 'end'], 'Só as pontas do fim', true),
  ...block('edge', { thickness: number(0.25, 20, 0.25), arrow: number(1, 40, 0.5) }),
  ...block('node', {
    width: line(0, 60, 0.5), height: line(0, 60, 0.5), padding: line(0, 8, 0.0625, SPACE), shapePadding: line(0, 8, 0.0625, SPACE),
    border: number(0, 20, 0.25), round: line(0, 1, 0.0625), polygon: whole(...SIDES_RANGE), star: whole(...SIDES_RANGE),
    starValley: number(0.1, 0.95, 0.05), circle: whole(12, 720),
  }),
  ...block('container', { header: line(0, 8, 0.125, SPACE), padding: line(0, 8, 0.125, SPACE), titleInset: line(0, 8, 0.0625, SPACE) }),
  ...block('text', {
    node: line(0.1, 4, 0.0625), edge: line(0.1, 4, 0.0625), title: line(0.1, 4, 0.0625), detail: line(0.05, 4, 0.025),
    detailLine: line(0.05, 4, 0.025, SPACE), detailPadding: line(0, 4, 0.0625, SPACE), titleSpacing: number(0, 1, 0.01),
    edgeHeight: number(1, 3, 0.05), baseline: number(0, 1, 0.01), cutX: line(0, 2, 0.0625, SPACE), cutY: line(0, 2, 0.0625, SPACE),
    fromNode: line(0, 4, 0.0625, SPACE), fromLine: line(0, 4, 0.0625, SPACE), enter: { type: 'boolean' }, step: line(0.01, 4, 0.0625),
  }),
  ...block('region', { reach: line(0, 100, 0.5, SPACE), k: number(0, 100, 0.5), point: line(0, 4, 0.0625), label: line(0, 4, 0.0625, SPACE) }),

  { path: ['collision', 'nodePad'], type: 'length', unit: 'line', min: 0, max: 4, step: 0.125, space: true,
    help: 'Folga de cada lado do nó, em linhas de texto: na separação e no desvio das arestas.' },
  { path: ['collision', 'avoidNodes'], type: 'boolean',
    help: 'Arestas desviam de todo nó que não é sua ponta, salvo os de uma camada de sobreposição da aresta (overlap).' },
  { path: ['collision', 'weight'], type: 'number', min: 0, max: 1, step: 0.05,
    help: 'Peso dos nós na separação (0 cede tudo, 1 não cede); o atributo weight do nó sobrepõe.' },
  ...block('collision', { tight: number(0, 1, 0.05, SPACE) }),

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
  { path: ['live', 'textGap'], type: 'number', min: 0, max: 1, step: 0.05, space: true,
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
  ...block('live', { roomKick: number(0.005, 1, 0.005), roomEvery: whole(1, 1000) }),
  { path: ['live', 'interactionMode'], type: 'enum', values: ['frozen', 'flow'],
    help: 'frozen: durante o arrasto os outros nós ficam suspensos. flow: simulação contínua, nada é suspenso.' },
  ...block('live', {
    slack: line(0.01, 8, 0.0625), textPull: number(0, 1, 0.01), textReach: line(0, 20, 0.25), textSwitch: line(0, 20, 0.25),
    substeps: whole(1, 10), velocityCap: line(0.1, 50, 0.25), restSpeed: line(0, 1, 0.00125), restTicks: whole(1, 500),
    routeBudget: number(0, 1000, 1), routeRetry: whole(1, 1000), routeRetryMax: whole(1, 10000),
  }),
  ...block('rules', {
    tolerance: line(0, 4, 0.0625, SPACE), passes: whole(1, 50), sweeps: whole(1, 50), hurt: number(0, 100, 0.5),
    wary: whole(1, 1000), creep: line(0.001, 4, 0.0625), lost: whole(1, 10000), loosen: number(1, 10, 0.1),
  }),
  ...block('seed', {
    length: line(0.5, 100, 0.5), rounds: whole(1, 500), radius: line(0, 200, 0.25), ring: line(0, 50, 0.0625), rings: whole(1, 50),
    turns: whole(1, 360), step: number(0.05, 5, 0.05),
  }),
  ...block('view', {
    seen: line(0.001, 0.125, 0.03125), textFrom: number(0, 10, 0.05), titleFrom: number(0, 10, 0.01), detailFrom: number(0, 100, 0.1),
    minZoom: number(0.001, 1, 0.01), maxZoom: number(1, 100, 0.5), deepZoom: number(1, 1e6, 1), fitZoom: number(0.1, 10, 0.1),
    fitMargin: line(0, 20, 0.25), around: line(0, 100, 0.5), inside: number(0.05, 1, 0.05),
    wheel: number(1.01, 4, 0.05), keys: number(1.01, 4, 0.05), buttons: number(1.01, 4, 0.05),
    tapMove: line(0, 5, 0.0625), doubleTap: number(0, 5000, 10), longPress: number(0, 5000, 10), buzz: number(0, 1000, 5),
  }),
  ...block('debug', { mark: line(0.01, 4, 0.0625), font: line(0.05, 4, 0.0625), fill: number(0, 1, 0.01), faint: number(0, 1, 0.05), force: number(0, 100, 0.5) }),
];

// O comentário de cada chave e de cada bloco no texto dos padrões, que é a ajuda de quem não
// tem outra.
const notes = new Map();
(function read(map, path) {
  for (const { key, value } of map.items) {
    const at = [...path, String(key)];
    if (isMap(value) && !value.flow) { notes.set(at.join('.'), value.items[0].key.commentBefore?.trim() ?? value.commentBefore?.trim()); read(value, at); }
    else if (value.comment) notes.set(at.join('.'), value.comment.trim());
  }
})(parseDocument(CONFIG_TEXT, { schema: 'core' }).contents, []);

export const SCHEMA = KEYS.map((k) => ({ ...k, help: k.help ?? notes.get(k.path.join('.')) }));

export const blockHelp = (name) => notes.get(name);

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
