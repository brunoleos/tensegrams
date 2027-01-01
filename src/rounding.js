// Tolerâncias de arredondamento: quando dois números são o mesmo número. Não são regra do
// desenho, e por isso não estão na config: só dizem o que a conta em ponto flutuante não
// distingue. Tudo o que decide o desenho mora em dsl/config-default.js.

import { LINE } from './dsl/line.js';

export const EPS = 1e-9;             // zero, num divisor ou numa diferença de custo
export const NEAR = 1e-6;            // o mesmo lugar ou a mesma direção
export const THIN = 1e-3;            // o mesmo, depois de várias contas seguidas
export const TIE = LINE / 1000;      // o mesmo lugar num mundo que anda: o arredondamento não escolhe o lado (P7)
export const POINT = LINE / 320;     // dois vértices seguidos são um só

// A mesma coordenada, vinda de duas contas, tem de cair no mesmo número.
const PLACES = 1e4;
export const round = (v) => Math.round(v * PLACES) / PLACES;
