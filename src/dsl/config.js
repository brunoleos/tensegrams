// Parse + validate the YAML config blob.
// Returns { options, errors } where `options` is safe to merge into
// adapter/router opts, and `errors` is a non-fatal list (UI surfaces them).
//
// Schema (all keys optional, unknown keys preserved verbatim so future
// adapters can read them without a parser change):
//
//   live:      { ...knobs do motor físico }
//   collision: { nodePad: <px>, edgePad: <px>, avoidNodes: <bool> }
//   router:    { ...router knobs }
//   routing:   { engine: physics, ... } (routing físico antigo, F-0017)
//
// Collision LAYERS themselves are declared inline in the DSL
// (`nodeLayers` / `edgeLayers` attributes per node/edge); only the
// global pad knobs live here.

import { parse as parseYaml, LineCounter } from 'yaml';

export function parseConfig(text) {
  const out = { options: {}, errors: [] };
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
  nodePad: 12
  edgePad: 8
router:
  cornerRadius: 8`;
