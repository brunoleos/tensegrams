// Valores errados em cada chave da DSL e da config. A spec `descricao` promete duas
// coisas: nada derruba o desenho, e o que não vale avisa. Aqui, cada chave recebe um
// valor de cada tipo que ela não aceita.
import { NODE_ATTRS, EDGE_ATTRS } from '../../src/dsl/attr-set.js';
import { END_PARAMS } from '../../src/dsl/endpoint-params.js';
import { REGION_KEYS } from '../../src/dsl/regions-ir.js';
import { SCHEMA } from '../../src/dsl/config-schema.js';
import { desenhar } from '../desenhar.mjs';

const LIXO = { 'palavra que não existe': 'xyzzy', 'número solto': '37', negativo: '-3 * line', lista: '[1, 2, 3]', mapa: '{ xyz: 1 }', 'lógico': 'true', conta: '"2 * * line"', 'nó que não existe': 'ninguem.width' };
// O que cada chave aceita, entre os valores de cima (o texto aceita o que se lê como texto).
const TEXTO = ['palavra que não existe', 'número solto', 'negativo', 'lógico', 'conta', 'nó que não existe'], PALAVRA = ['palavra que não existe', 'negativo', 'conta', 'nó que não existe'];
const ACEITA = {
  'nó.label': TEXTO, 'nó.detail': TEXTO, 'nó.viewLayers': PALAVRA, 'nó.overlap': PALAVRA, 'nó.border': ['número solto'], 'nó.order': ['número solto'],
  'aresta.label': TEXTO, 'aresta.viewLayers': PALAVRA, 'aresta.overlap': PALAVRA, 'aresta.thickness': ['número solto'],
  'ponta.angle': ['número solto'],
  'região.x': ['negativo'], 'região.y': ['negativo'], 'região.k': ['número solto'], 'região.targets': [...PALAVRA, 'lista'], 'região.label': TEXTO, 'região.draw': ['lógico'],
};
// Chaves que só algumas zonas usam entram numa que as use.
const ZONA = { x: 'shape: point', y: 'shape: point', r: 'shape: circle', w: 'shape: rect, h: 9 * line', h: 'shape: rect, w: 9 * line', from: 'shape: segment, to: [9 * line, 0]', to: 'shape: segment, from: [0, 0]', band: 'shape: frame, w: 40 * line, h: 30 * line', points: 'shape: polygon' };

const base = ({ no = '', aresta = '', regiao = 'shape: circle, r: 9 * line, anchor: b' }) => `regions:
  zona: { ${regiao} }
connections:
  - [a, b]
  - [b, c]
a: { region: zona${no ? `, ${no}` : ''} }
c: { parent: caixa }
caixa: { label: Caixa }
? [a, b]
: { ${aresta} }
`;

// → [{ id, dsl, config, chave, valor, aceita }]
export function invalidos() {
  const out = [], add = (grupo, chave, monta) => {
    for (const [tipo, valor] of Object.entries(LIXO)) out.push({ id: `${grupo}.${chave}: ${valor}`, chave, tipo, aceita: (ACEITA[`${grupo}.${chave}`] || []).includes(tipo), ...monta(valor) });
  };
  for (const k of NODE_ATTRS) if (k !== 'region') add('nó', k, (v) => ({ dsl: base({ no: `${k}: ${v}` }) }));
  add('nó', 'region', (v) => ({ dsl: base({}).replace('region: zona', `region: ${v}`) }));
  for (const k of EDGE_ATTRS) add('aresta', k, (v) => ({ dsl: base({ aresta: `${k}: ${v}` }) }));
  for (const k of END_PARAMS) {
    add('ponta', k, (v) => ({ dsl: base({ aresta: `end: { ${k}: ${v} }` }) }));
    add('ponta', k, (v) => ({ dsl: base({ no: `endpoints: { start: { ${k}: ${v} } }` }) }));
  }
  for (const k of REGION_KEYS) {
    const resto = ['shape', 'anchor'].includes(k) ? (k === 'shape' ? 'r: 9 * line, anchor: b' : 'shape: circle, r: 9 * line') : `${ZONA[k] || 'shape: circle, r: 9 * line'}, anchor: b`;
    add('região', k, (v) => ({ dsl: base({ regiao: `${resto}, ${k}: ${v}` }) }));
  }
  for (const s of SCHEMA) {
    const aceita = s.type === 'boolean' ? ['lógico'] : s.type === 'number' && 37 <= s.max ? ['número solto'] : [];
    for (const [tipo, valor] of Object.entries(LIXO)) out.push({ id: `config.${s.path.join('.')}: ${valor}`, tipo, aceita: aceita.includes(tipo), dsl: base({}), config: `${s.path.reduceRight((v, k) => `{ ${k}: ${v} }`, valor).slice(2, -2)}\n` });
  }
  return out;
}

// → as falhas, na forma de conferir() em regras.mjs.
export function conferirInvalido(s) {
  const casos = defeitos(s);
  return casos.length ? [{ regra: casos[0].startsWith('aceito') ? 'o que não vale avisa' : 'valor errado não derruba o desenho', casos }] : [];
}
function defeitos({ dsl, config = '', aceita }) {
  try {
    const d = desenhar(dsl, { config });
    if (d.lida.nodes.length < 4 || d.rotas.size !== d.ir.edges.length) return ['o resto do diagrama não foi desenhado'];
    if ([...d.sessao.positions.values()].some((r) => !Object.values(r).every(Number.isFinite))) return ['posição que não é um número'];
    if (!aceita && !d.avisos.length) return ['aceito em silêncio'];
    return aceita && d.avisos.length ? [`avisou à toa: ${d.avisos[0].msg}`] : [];
  } catch (e) { return [`quebrou: ${String(e.stack).split('\n').slice(0, 2).join(' ')}`]; }
}
