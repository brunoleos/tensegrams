// Canonical attribute sets for the YAML DSL.
//
// Validators consult these to decide which keys are recognized vs.
// unknown (warning) for each kind of block.

export const OPTION_KEYS = new Set([
  'title',
]);

export const NODE_ATTRS = new Set([
  'label',
  'detail',      // texto extra, visível só de perto (spec nos)
  'parent',
  'viewLayers',
  'overlap',     // camadas de sobreposição: nós com camada em comum podem se sobrepor
  'weight',      // 0..1, quem cede na separação (ADR-0021); padrão na config
  'size',        // [largura, altura] | auto — número, expressão ou auto por dimensão (P8)
  'padding',
  'border',      // espessura da borda, em unidades (1 = a mais fina)
  'region',      // nome, lista de nomes ou região anônima (spec regioes)
  'order',       // posição numa região ordenável
  'shape',       // 'rect' (default) | 'circle' | 'diamond' | 'polygon' | 'star' (spec nos)
  'sides',       // lados do polygon (6) ou pontas da star (5)
  'endpoints',   // as pontas que tocam este nó: { snap, angle, stub, neck, spacing, style, start, end }
]);

export const EDGE_ATTRS = new Set([
  'label',
  'viewLayers',
  'overlap',     // a aresta pode passar sobre os nós dessas camadas
  'onHidden',
  'mode',        // como esta aresta dobra: manhattan | straight | curved
  'radius',      // raio dos vértices desta aresta (comprimento)
  'start',       // a ponta do início: { snap, angle, stub, neck, spacing, style }
  'end',         // a ponta do fim, idem
  'thickness',   // espessura do traço, em bordas (1 = a mais fina)
]);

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

// Limites da linguagem: de quantos a quantos lados tem um polygon ou uma star, e
// quantos pontos de contato um `snap: { count }` pode pedir.
export const SIDES_RANGE = [3, 24];
export const MAX_POINTS = 24;

// onHidden: a aresta com ponta escondida sobe ao container visível ou some.
export const ON_HIDDEN_VALUES = new Set(['promote', 'omit']);
