// Parse + validate the YAML config blob.
// Returns { options, errors, warnings } where `options` is safe to merge
// into adapter/router opts, `errors` says the text could not be read, and
// `warnings` lists keys that were dropped (the UI surfaces both).
//
// Schema (all keys optional, unknown keys preserved verbatim so future
// adapters can read them without a parser change):
//
//   live:      { ...knobs do motor físico }
//   collision: { nodePad: <comprimento>, avoidNodes: <bool>, weight: <0..1> }
//   router:    { ...router knobs }

//
// Comprimentos da config (P8, a mesma regra da descrição): `live.centerReach`,
// `router.cornerRadius` e `collision.nodePad` se escrevem em `line`
// (`0.75 * line`); o número solto seria um pixel. Viram número aqui, para o
// motor; um valor que não é comprimento avisa e cai no padrão.
//
// Overlap layers and node weights are declared inline in the DSL
// (`overlap`, `weight`); only the global knobs live here.

import { parse as parseYaml, LineCounter } from 'yaml';
import { toTree, evaluate, dimensionOf } from './expr.js';
import { LINE } from './text-metrics.js';

export const CONFIG_LENGTHS = [['live', 'centerReach'], ['router', 'cornerRadius'], ['collision', 'nodePad']];

function resolveLength(raw) {
  const t = toTree(raw);
  if (!t || t.auto) throw new Error('precisa de um comprimento');
  const refDim = (name, prop) => {
    if (name === 'line' && !prop) return 1;
    throw new Error(`"${prop ? name + '.' + prop : name}" não existe na config (só line)`);
  };
  const d = dimensionOf(t, refDim);
  if (d !== null && d !== 1) {
    throw new Error(d === 0
      ? 'comprimento sem referência: um número solto seria um pixel; escreva em line (ex. 0.75 * line)'
      : 'a conta não dá um comprimento; multiplique um número por line');
  }
  const v = evaluate(t, () => LINE);
  if (v < 0) throw new Error('precisa ser zero ou positivo');
  return v;
}

export function parseConfig(text) {
  const out = { options: {}, errors: [], warnings: [] };
  const trimmed = (text || '').trim();
  if (!trimmed) return out;
  let parsed;
  try {
    const lc = new LineCounter();
    parsed = parseYaml(trimmed, { schema: 'core', lineCounter: lc });
  } catch (err) {
    out.errors.push({ msg: 'config inválido: ' + (err.message || String(err)) });
    return out;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    out.errors.push({ msg: 'config precisa ser um mapa YAML' });
    return out;
  }
  for (const path of CONFIG_LENGTHS) {
    const box = parsed[path[0]];
    if (!box || typeof box !== 'object' || Array.isArray(box) || !(path[1] in box)) continue;
    try { box[path[1]] = resolveLength(box[path[1]]); } catch (e) {
      out.warnings.push({ msg: `${path.join('.')}: ${e.message}; vale o padrão` });
      delete box[path[1]];
    }
  }
  out.options = parsed;
  return out;
}

// Exemplo mostrado como `placeholder` do textarea da config: os knobs do
// motor físico e as folgas de colisão.
export const CONFIG_PLACEHOLDER = `live:
  center: 0.012
  damping: 0.82
  collision: true
collision:
  nodePad: 0.75 * line
router:
  cornerRadius: 0.5 * line`;
