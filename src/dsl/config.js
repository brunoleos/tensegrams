// A configuração (spec configuracao): lida, conferida e sempre completa.
//
//   parseConfig(texto)    → { options, errors, warnings }: os valores em uso,
//                           com o padrão no lugar do que falta ou não vale
//   completeConfig(texto) → o texto com as chaves que faltam
//   editConfig(texto, caminho, valor) → o texto com uma chave trocada
//
// Os padrões vêm do texto de config-default.js; os tipos e limites, de
// config-schema.js. Uma chave que o app não lê avisa e é ignorada.
//
// Comprimentos (P8, a mesma regra da descrição) citam `line`: `1.5 * line`. O
// número solto seria um pixel. Aqui viram número, para o motor; os das pontas,
// que dependem da seta de cada aresta, viram conta (endpoint-params.js).

import { parse as parseYaml, parseDocument, isMap } from 'yaml';
import { toTree, evaluate, dimensionOf } from './expr.js';
import { LINE } from './line.js';
import { didYouMean } from './diagnostics.js';
import { CONFIG_TEXT } from './config-default.js';
import { SCHEMA, schemaAt, knownChildrenAt } from './config-schema.js';
import { readEndParam, readLength } from './endpoint-params.js';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const YAML = { schema: 'core' };
const WRITE = { lineWidth: 0 };

function resolveLength(raw, { min, unit }) {
  const t = toTree(raw);
  if (!t || t.auto) throw new Error('precisa de um comprimento');
  const refDim = (name, prop) => {
    if (name === 'line' && !prop) return 1;
    throw new Error(`"${prop ? name + '.' + prop : name}" não existe na config (só line)`);
  };
  const d = dimensionOf(t, refDim);
  if (d !== null && d !== 1) {
    throw new Error(d === 0
      ? 'comprimento sem referência: um número solto seria um pixel; escreva em line (ex. 1.5 * line)'
      : 'a conta não dá um comprimento; multiplique um número por line');
  }
  const v = evaluate(t, () => LINE);
  if (v < 0) throw new Error('precisa ser zero ou positivo');
  if (v < min * LINE) throw new Error(`precisa ser ao menos ${min} * ${unit}`);
  return v;
}

const inside = ({ min, max, whole }, v) => typeof v === 'number' && v >= min && v <= max && (!whole || Number.isInteger(v));

// Valor de uma chave, pronto para uso; lança com a explicação se não vale.
function readValue(schema, raw, warn) {
  if (schema.path[0] === 'endpoints') return readEndParam(schema.path.at(-1), raw, warn);
  // O que cita `arrow` só tem valor na hora de rotear, quando se sabe a seta.
  if (schema.unit === 'arrow') return readLength(raw);
  switch (schema.type) {
    case 'length': return resolveLength(raw, schema);
    case 'list':
      if (!Array.isArray(raw) || !raw.length || !raw.every((v) => inside(schema, v))) throw new Error(`"${JSON.stringify(raw)}" não vale (lista de números de ${schema.min} a ${schema.max})`);
      return raw;
    case 'boolean':
      if (typeof raw !== 'boolean') throw new Error(`"${raw}" não vale (true | false)`);
      return raw;
    case 'enum':
      if (!schema.values.includes(raw)) throw new Error(`"${raw}" não vale (${schema.values.join(' | ')})`);
      return raw;
    default:
      if (!inside(schema, raw)) throw new Error(`"${raw}" não vale (número${schema.whole ? ' inteiro' : ''} de ${schema.min} a ${schema.max})`);
      return raw;
  }
}

// Põe em `out` o que vale de `raw`; o que não vale avisa e deixa `out` como está.
function readInto(out, raw, path, warnings) {
  const known = knownChildrenAt(path);
  for (const [k, v] of Object.entries(raw)) {
    const at = [...path, k], name = at.join('.');
    if (!known.includes(k)) { warnings.push({ msg: `config: ${name} não existe${didYouMean(k, known)}; ignorada` }); continue; }
    if (v === null) continue; // chave sem valor: vale o padrão
    const schema = schemaAt(at);
    if (!schema) {
      if (isObject(v)) readInto(out[k] ??= {}, v, at, warnings);
      else warnings.push({ msg: `config: ${name} deve ser um mapa (${knownChildrenAt(at).join(', ')}); vale o padrão` });
      continue;
    }
    try { out[k] = readValue(schema, v, (m) => warnings.push({ msg: `config: ${name}: ${m}` })); } catch (e) { warnings.push({ msg: `config: ${name}: ${e.message}; vale o padrão` }); }
  }
  return out;
}

// Os padrões, como escritos e prontos para uso.
export const DEFAULT_RAW = parseYaml(CONFIG_TEXT, YAML);
export const DEFAULT_CONFIG = readInto({}, DEFAULT_RAW, [], []);

const copy = (v) => (isObject(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v);

// Uma config em que faltam blocos ou chaves, já lida (a do motor, na bancada e nos testes),
// completa com os padrões.
export const withDefaults = (config = {}) => Object.fromEntries([...new Set([...Object.keys(DEFAULT_CONFIG), ...Object.keys(config)])]
  .map((k) => [k, isObject(DEFAULT_CONFIG[k]) ? { ...DEFAULT_CONFIG[k], ...config[k] } : config[k]]));

export function parseConfig(text) {
  const out = { options: copy(DEFAULT_CONFIG), errors: [], warnings: [] };
  const trimmed = (text || '').trim();
  if (!trimmed) return out;
  let parsed;
  try {
    parsed = parseYaml(trimmed, YAML);
  } catch (err) {
    out.errors.push({ msg: 'config inválido: ' + (err.message || String(err)) });
    return out;
  }
  if (!isObject(parsed)) {
    out.errors.push({ msg: 'config precisa ser um mapa YAML' });
    return out;
  }
  readInto(out.options, parsed, [], out.warnings);
  return out;
}

// O texto como documento editável, ou null se não dá para lê-lo.
function documentOf(text) {
  const doc = parseDocument(text, YAML);
  return doc.errors.length || !isMap(doc.contents) ? null : doc;
}

// O texto completo como mapa, sem conferir valores (o painel), ou null se não dá
// para lê-lo.
export function readRaw(text) {
  try { const v = parseYaml(completeConfig(text), YAML); return isObject(v) ? v : null; } catch { return null; }
}

// Com o YAML quebrado, devolve o texto como está: quem o escreveu ainda vai
// consertá-lo. Comentários e ordem ficam.
export function completeConfig(text) {
  if (!(text || '').trim()) return CONFIG_TEXT;
  const doc = documentOf(text);
  if (!doc) return text;
  const from = parseDocument(CONFIG_TEXT, YAML);
  let changed = false;
  const fill = (map, defaults) => {
    for (const pair of defaults.items) {
      const own = map.items.find((p) => String(p.key) === String(pair.key));
      const empty = own && (own.value === null || own.value.value === null);
      if (!own || empty) {
        if (own) own.value = pair.value.clone(); else map.items.push(pair.clone());
        changed = true;
      } else if (isMap(own.value) && isMap(pair.value)) fill(own.value, pair.value);
    }
  };
  fill(doc.contents, from.contents);
  return changed ? doc.toString(WRITE) : text;
}

// Troca uma chave no texto; `undefined` a tira (as opcionais e as que o app não
// conhece). Com o YAML quebrado, não mexe.
export function editConfig(text, path, value) {
  const doc = documentOf(completeConfig(text));
  if (!doc) return text;
  if (value === undefined) {
    doc.deleteIn(path);
    for (let p = path.slice(0, -1); p.length && isMap(doc.getIn(p)) && !doc.getIn(p).items.length; p = p.slice(0, -1)) doc.deleteIn(p);
  } else doc.setIn(path, Array.isArray(value) ? doc.createNode(value, { flow: true }) : value);
  return doc.toString(WRITE);
}

// O padrão de uma chave, como se escreve; undefined se ela só existe por exceção.
export const defaultAt = (path) => path.reduce((v, k) => (isObject(v) ? v[k] : undefined), DEFAULT_RAW);
export const REQUIRED = SCHEMA.filter((s) => !s.optional).map((s) => s.path);
