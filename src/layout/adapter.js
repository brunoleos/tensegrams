// Layout Adapter contract (JSDoc — no TypeScript; this file has no code).
//
// Contrato de sessão do motor de layout. Há um motor só, o físico vivo
// (adapter `live`, src/layout/adapters/live/index.js → startLayoutV2 em
// src/layout/compile-world.js), que emite 'tick' a cada passo e 'end' quando
// assenta. Os leitores do contrato são o pipeline (src/app/pipeline.js), os
// gestos (src/app/gestures.js) e a bancada (bench/layout).
//
// @typedef {Object} LayoutAdapter
// @property {string} id                       // 'live'
// @property {string} label
// @property {{interactive: boolean}} caps     // interactive: aceita drag/release via update()
// @property {(ir: GraphIR, opts: LayoutOptions) => LayoutSession} start
//
// @typedef {Object} LayoutOptions             // a config mesclada (store + aba Config)
// @property {Object=} live                    // knobs do motor (ver config-schema.js), mais,
//                                             // vindos do pipeline numa re-renderização:
//                                             //   seedPositions: Map<id, rect> (warm start),
//                                             //   seedAlpha: number,
//                                             //   sceneCenter: [x, y] (centro da cena da sessão anterior),
//                                             //   userPins: Map<id, {x, y}>
// @property {{nodePad?: number, edgePad?: number, avoidNodes?: boolean}=} collision
//
// @typedef {{x:number,y:number,width:number,height:number}} Rect
//
// @typedef {Object} LayoutSession
// @property {Map<string, Rect>} positions      // leaves e containers vazios (top-left)
// @property {Map<string, Rect & {padding:number}>} containers  // containers com filhos
// @property {Rect} bounds
// @property {(event: 'tick'|'end', cb: (session) => void) => () => void} on
// @property {(patch: {drag?: DragSpec|DragSpec[], release?: string|string[], pin?: boolean}) => void} update
//                                             // DragSpec = {id, x, y} (top-left em coords de mundo)
// @property {() => void} tick                  // um passo manual (Node/testes: sem rAF)
// @property {() => void} stop
// @property {number} alpha                     // getter: temperatura atual do solver
// @property {Map<string, {x:number,y:number}>} userPins  // getter: nós fixados ao soltar
// @property {number} maxSpeed                  // getter: maior velocidade do último tick (px/tick)
// @property {number} kineticEnergy             // getter: ½·Σ m·v² do último tick
