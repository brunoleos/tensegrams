// Canonical attribute sets for the YAML DSL.
//
// Validators consult these to decide which keys are recognized vs.
// unknown (warning) for each kind of block.

export const OPTION_KEYS = new Set([
  'title',
]);

export const NODE_ATTRS = new Set([
  'label',
  'detail',      // texto extra, visível só de perto (ESPECIFICACAO N6)
  'parent',
  'viewLayers',
  'overlap',     // camadas de sobreposição: nós com camada em comum podem se sobrepor
  'weight',      // 0..1, quem cede na separação (ADR-0021); padrão na config
  'size',        // [largura, altura] | auto — número, expressão ou auto por dimensão (P8)
  'padding',
  'border',      // espessura da borda, em unidades (1 = a mais fina)
  'region',      // nome, lista de nomes ou região anônima (ESPECIFICACAO 6)
  'order',       // posição numa região ordenável
  'shape',       // 'rect' (default) | 'circle' | 'diamond' | 'polygon' | 'star' (ESPECIFICACAO N2)
  'sides',       // lados do polygon (6) ou pontas da star (5)
]);

export const EDGE_ATTRS = new Set([
  'label',
  'viewLayers',
  'overlap',     // a aresta pode passar sobre os nós dessas camadas
  'onHidden',
  'start',       // a ponta do início: { style, angle, collide, size, mode }
  'end',         // a ponta do fim, idem
  'thickness',   // espessura do traço, em bordas (1 = a mais fina)
]);

// Chaves de uma ponta (`start:`/`end:` na aresta). Fora `style`, sobrescrevem
// os padrões de `router.endpoints` da config (routing/endpoints.js).
export const END_KEYS = new Set(['style', 'angle', 'collide', 'size', 'mode']);
export const END_MODES = ['stub', 'rigid'];

export const RESERVED_TOP_KEYS = new Set([
  'options',
  'connections',
  'regions',
  'vars',
]);

// Preset names for arrow / endpoint shapes. The renderer maps each to
// a drawing function; unknown names fall back to 'none'.
export const EDGE_STYLE_PRESETS = [
  'none',
  'filledArrow',
  'outlineArrow',
  'crowfoot',
  'diamond',
  'circle',
];

// Default end-styles when the edge declares neither:
//   start = no decoration ; end = filled arrow (matches the legacy
//   "always draw an arrow at the to-end" behaviour).
export const DEFAULT_EDGE_STYLE = { startStyle: 'none', endStyle: 'filledArrow' };

// onHidden: a aresta com ponta escondida sobe ao container visível ou some.
export const ON_HIDDEN_VALUES = new Set(['promote', 'omit']);
