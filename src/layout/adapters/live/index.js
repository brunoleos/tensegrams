// Layout adapter único: o motor físico vivo (v2), compilado da IR para o
// World de src/physics/ por src/layout/compile-world.js. Os motores antigos
// (live v1, custom, off) saíram no MVP; ver docs/DECISOES.md.

import { startLayoutV2 } from '../../compile-world.js';

export const adapter = {
  id: 'live',
  label: 'Live (forças)',
  caps: { containers: true, ports: false, layered: false, interactive: true, providesRouting: false },
  async load() { /* nada a carregar */ },
  start(ir, opts = {}) {
    return startLayoutV2(ir, opts);
  },
};
