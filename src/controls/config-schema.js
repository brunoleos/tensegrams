// Schema for the structured config editor.
//
// Each entry describes ONE editable leaf path. The structured-editor walks
// the parsed config object and, for every leaf it encounters at a known
// path, renders an interactive control instead of plain text. Unknown
// paths render as read-only text (so unknown future keys stay visible).
//
// path:       array of keys from the root, e.g. ['live', 'damping']
// type:       'number' | 'length' | 'boolean' | 'enum' | 'text'
//             'length' é um comprimento (P8): o valor é `<c> * line`, e o
//             editor mexe no coeficiente c (min/max/step valem para ele)
// values:     for 'enum'
// min/max/step: for 'number'
// default:    the value used when the user "resets" a field
// help:       short string shown in the popover
//
// Overlap layers and node weights are declared inline in the DSL;
// the config carries the global knobs (pads, avoidNodes, default weight).

export const SCHEMA = [
  // ----- live adapter -----
  { path: ['live', 'center'],           type: 'number', min: 0, max: 1,    step: 0.001, default: 0.012,
    help: 'Atrator central: força por unidade de distância ao centro da cena (dentro do alcance; além dele, satura).' },
  { path: ['live', 'centerReach'],      type: 'length', min: 0, max: 300, step: 5,    default: '125 * line',
    help: 'Alcance do atrator central, em linhas de texto: a força cresce até aqui e depois fica constante.' },
  { path: ['live', 'damping'],          type: 'number', min: 0, max: 1,    step: 0.01, default: 0.82,
    help: 'Amortecimento (fração de velocidade que sobrevive a cada tick).' },
  { path: ['live', 'collision'],        type: 'boolean', default: true,
    help: 'Kill-switch global da resolução de colisão.' },
  { path: ['live', 'collisionK'],       type: 'number', min: 0, max: 1, step: 0.01, default: 0.9,
    help: 'Rigidez do contato de colisão (força proporcional à penetração).' },
  { path: ['live', 'alphaDecay'],       type: 'number', min: 0.001, max: 0.1, step: 0.001, default: 0.012,
    help: 'Velocidade de resfriamento da simulação por tick (menor = settle mais longo).' },
  { path: ['live', 'alphaMin'],         type: 'number', min: 0.0001, max: 0.05, step: 0.0001, default: 0.003,
    help: 'Limiar de alpha em que a simulação congela.' },
  { path: ['live', 'alphaKick'],        type: 'number', min: 0, max: 1, step: 0.01, default: 0.5,
    help: 'Energia injetada em drag/release.' },
  { path: ['live', 'reflowKick'],       type: 'number', min: 0, max: 1, step: 0.01, default: 0.1,
    help: 'Calor do reinício quando algum nó sai (removido, escondido, recolhido): os que sobram se reorganizam.' },
  { path: ['live', 'warmKick'],         type: 'number', min: 0, max: 1, step: 0.005, default: 0.01,
    help: 'Energia mínima ao reabrir a cena após editar a DSL ou a config.' },
  { path: ['live', 'interactionMode'], type: 'enum',
    values: ['frozen', 'flow'], default: 'frozen',
    help: 'frozen (default): durante o arraste os outros nós ficam suspensos. flow: simulação contínua, nada é suspenso.' },

  // ----- router -----
  { path: ['router', 'cornerRadius'], type: 'length', min: 0, max: 3, step: 0.125, default: '0.5 * line',
    help: 'Raio dos cantos das arestas com dobras, em linhas de texto (0 = canto vivo).' },
  // ----- endpoints: padrão comum e por roteador (routing/endpoints.js) -----
  { path: ['router', 'endpoints', 'collide'], type: 'boolean', default: true,
    help: 'Pontas de todas as arestas: o colisor da ponta colide com as outras pontas e com os nós vizinhos (a ponta desliza pelo contorno).' },
  { path: ['router', 'endpoints', 'angle'], type: 'number', min: 0, max: 90, step: 5, default: 0,
    help: 'Pontas de todas as arestas: desvio máximo da chegada em relação à normal do contorno, em graus (0 = a normal).' },
  { path: ['router', 'endpoints', 'size'], type: 'number', min: 0.25, max: 4, step: 0.25, default: 1,
    help: 'Pontas de todas as arestas: tamanho do colisor, em tamanhos da ponta (1 = o diâmetro é o comprimento da seta).' },
  { path: ['router', 'straight', 'endpoints', 'collide'], type: 'boolean', default: true,
    help: 'Pontas de o roteador reto: o colisor da ponta colide com as outras pontas e com os nós vizinhos (a ponta desliza pelo contorno).' },
  { path: ['router', 'straight', 'endpoints', 'angle'], type: 'number', min: 0, max: 90, step: 5, default: 0,
    help: 'Pontas de o roteador reto: desvio máximo da chegada em relação à normal do contorno, em graus (0 = a normal).' },
  { path: ['router', 'straight', 'endpoints', 'size'], type: 'number', min: 0.25, max: 4, step: 0.25, default: 1,
    help: 'Pontas de o roteador reto: tamanho do colisor, em tamanhos da ponta (1 = o diâmetro é o comprimento da seta).' },
  { path: ['router', 'orthogonal', 'endpoints', 'collide'], type: 'boolean', default: true,
    help: 'Pontas de o roteador ortogonal: o colisor da ponta colide com as outras pontas e com os nós vizinhos (a ponta desliza pelo contorno).' },
  { path: ['router', 'orthogonal', 'endpoints', 'angle'], type: 'number', min: 0, max: 90, step: 5, default: 0,
    help: 'Pontas de o roteador ortogonal: desvio máximo da chegada em relação à normal do contorno, em graus (0 = a normal).' },
  { path: ['router', 'orthogonal', 'endpoints', 'size'], type: 'number', min: 0.25, max: 4, step: 0.25, default: 1,
    help: 'Pontas de o roteador ortogonal: tamanho do colisor, em tamanhos da ponta (1 = o diâmetro é o comprimento da seta).' },
  { path: ['router', 'curved', 'endpoints', 'collide'], type: 'boolean', default: true,
    help: 'Pontas de o roteador curvo: o colisor da ponta colide com as outras pontas e com os nós vizinhos (a ponta desliza pelo contorno).' },
  { path: ['router', 'curved', 'endpoints', 'angle'], type: 'number', min: 0, max: 90, step: 5, default: 0,
    help: 'Pontas de o roteador curvo: desvio máximo da chegada em relação à normal do contorno, em graus (0 = a normal).' },
  { path: ['router', 'curved', 'endpoints', 'size'], type: 'number', min: 0.25, max: 4, step: 0.25, default: 1,
    help: 'Pontas de o roteador curvo: tamanho do colisor, em tamanhos da ponta (1 = o diâmetro é o comprimento da seta).' },
  { path: ['router', 'orthogonal', 'endpoints', 'mode'], type: 'enum', values: ['stub', 'rigid'], default: 'stub',
    help: 'Ortogonal: stub = toco na normal do contato (dentro do ângulo); rigid = a ponta segue a orientação da aresta.' },

  // ----- collision -----
  { path: ['collision', 'nodePad'], type: 'length', min: 0, max: 4, step: 0.125, default: '0.75 * line',
    help: 'Folga entre nós na resolução de colisão, em linhas de texto.' },
  { path: ['collision', 'avoidNodes'], type: 'boolean', default: true,
    help: 'Arestas desviam de todo nó que não é sua ponta, salvo os de uma camada de sobreposição da aresta (overlap).' },
  { path: ['collision', 'weight'], type: 'number', min: 0, max: 1, step: 0.05, default: 0.5,
    help: 'Peso padrão dos nós na separação (0 cede tudo, 1 não cede); o atributo weight do nó sobrepõe.' },
];

// Build a path → schema lookup once (paths are arrays so we serialize).
const SCHEMA_BY_PATH = new Map(SCHEMA.map(s => [s.path.join('.'), s]));

export function schemaAt(path) {
  return SCHEMA_BY_PATH.get(path.join('.')) || null;
}

// Discoverability: what keys are KNOWN to be valid as direct children of
// `parentPath`? Derived from the schema's leaf paths (any segment that
// appears as the next-level key under parentPath).
export function knownChildrenAt(parentPath) {
  const out = new Set();
  const prefix = parentPath.join('.');
  for (const entry of SCHEMA) {
    if (entry.path.length <= parentPath.length) continue;
    const head = entry.path.slice(0, parentPath.length).join('.');
    if (head !== prefix) continue;
    out.add(entry.path[parentPath.length]);
  }
  return Array.from(out);
}

// Default value to insert when the user clicks "+ keyName". Leaves get
// their schema-declared default; intermediate (object) keys get an empty
// `{}` so the user can then recurse and add further keys inline.
export function defaultForChild(parentPath, key) {
  const leaf = schemaAt([...parentPath, key]);
  if (leaf) return leaf.default;
  return {};
}

// Human-friendly subtitle for `+ keyName` buttons. Falls back to "objeto"
// for intermediate keys; uses the schema help line for leaves.
export function helpForChild(parentPath, key) {
  const leaf = schemaAt([...parentPath, key]);
  if (leaf) return leaf.help;
  return 'objeto — clique pra abrir e adicionar campos';
}
