// Layout adapter único: o motor físico vivo (v2), compilado da IR para o
// World de src/physics/ por src/layout/compile-world.js, um mundo por nível
// de container (escala aninhada: src/layout/nested.js). Os motores antigos
// (live v1, custom, off) saíram no MVP; ver docs/DECISOES.md.

import { startNested } from '../../nested.js';

export const adapter = {
  id: 'live',
  label: 'Live (forças)',
  caps: { interactive: true },
  start(ir, opts = {}) {
    return startNested(ir, opts);
  },
};
