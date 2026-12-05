// Registry de layout. Há um motor só (o físico vivo, v2); o registry fica
// como ponto único de resolução para o pipeline e para a bancada.

export const DEFAULT_LAYOUT_ID = 'live';

const BUILTIN = {
  live: () => import('./adapters/live/index.js').then(m => m.adapter),
};

const DESCRIPTORS = [
  { id: 'live', label: 'Live (forças)', lazy: false, caps: { containers: true, layered: false, interactive: true, providesRouting: false } },
];

const cache = new Map();

export function getLayoutAdapter(id = DEFAULT_LAYOUT_ID) {
  if (!cache.has(id)) {
    const builtin = BUILTIN[id];
    if (!builtin) return Promise.reject(new Error(`unknown layout adapter: ${id}`));
    cache.set(id, builtin());
  }
  return cache.get(id);
}

export function listLayoutAdapters() {
  return DESCRIPTORS.slice();
}
