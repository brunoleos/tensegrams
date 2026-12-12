// Schema for the structured config editor.
//
// Each entry describes ONE editable leaf path. The structured-editor walks
// the parsed config object and, for every leaf it encounters at a known
// path, renders an interactive control instead of plain text. Unknown
// paths render as read-only text (so unknown future keys stay visible).
//
// path:       array of keys from the root, e.g. ['live', 'damping']
// type:       'number' | 'boolean' | 'enum' | 'text'
// values:     for 'enum'
// min/max/step: for 'number'
// default:    the value used when the user "resets" a field
// help:       short string shown in the popover
//
// Overlap layers, node weights and edgeLayers are declared inline in the DSL;
// the config carries the global knobs (pads, avoidNodes, default weight).

export const SCHEMA = [
  // ----- live adapter -----
  { path: ['live', 'center'],           type: 'number', min: 0, max: 1,    step: 0.001, default: 0.012,
    help: 'Atrator central: força por unidade de distância ao centro da cena (dentro do alcance; além dele, satura).' },
  { path: ['live', 'centerReach'],      type: 'number', min: 0, max: 5000, step: 10,    default: 2000,
    help: 'Alcance do atrator central (em unidades; 1 = a borda mais fina): a força cresce até aqui e depois fica constante.' },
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
  { path: ['router', 'cornerRadius'], type: 'number', min: 0, max: 40, step: 1, default: 8,
    help: 'Raio dos cantos das arestas com dobras, em unidades (0 = canto vivo).' },

  // ----- collision -----
  { path: ['collision', 'nodePad'], type: 'number', min: 0, max: 60, step: 1, default: 12,
    help: 'Folga entre nós na resolução de colisão, em unidades (1 = a borda mais fina; uma linha de texto = 16).' },
  { path: ['collision', 'edgePad'], type: 'number', min: 0, max: 60, step: 1, default: 8,
    help: 'Folga de arestas no roteamento que evita obstáculos, em unidades.' },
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
