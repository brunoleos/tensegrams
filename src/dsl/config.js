// Parse + validate the YAML config blob.
// Returns { options, errors, warnings } where `options` is safe to merge
// into adapter/router opts, `errors` says the text could not be read, and
// `warnings` lists keys that were dropped (the UI surfaces both).
//
// Schema (all keys optional, unknown keys preserved verbatim so future
// adapters can read them without a parser change):
//
//   live:      { ...knobs do motor físico }
//   collision: { nodePad: <unidades>, avoidNodes: <bool>, weight: <0..1> }
//   router:    { ...router knobs }
//
// `routing` (o routing físico antigo, F-0017) e `collision.edgePad` (folga
// entre arestas, que só ele usava) saíram em 2026-12-13: são ignorados, com
// aviso.
//
// Overlap layers and node weights are declared inline in the DSL
// (`overlap`, `weight`); only the global knobs live here.

import { parse as parseYaml, LineCounter } from 'yaml';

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
  if ('routing' in parsed) {
    out.warnings.push({ msg: 'routing saiu com o routing físico antigo: as arestas são sempre roteadas pelo roteador escolhido, com desvio de nós (A*)' });
    const { routing, ...rest } = parsed;
    parsed = rest;
  }
  const col = parsed.collision;
  if (col && typeof col === 'object' && !Array.isArray(col) && 'edgePad' in col) {
    out.warnings.push({ msg: 'collision.edgePad saiu: arestas não se afastam entre si (a folga em volta dos nós é collision.nodePad)' });
    const { edgePad, ...restCol } = col;
    parsed = { ...parsed, collision: restCol };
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
router:
  cornerRadius: 8`;
