// Ponte para os módulos do repositório Tensegrams (somente leitura).
// Override com TENSEGRAMS_REPO=/outro/caminho (ex.: um worktree).
import { fileURLToPath, pathToFileURL } from 'node:url';

// Default: a raiz do repositório que contém esta bancada (bench/layout/lib → ../../..).
export const REPO = process.env.TENSEGRAMS_REPO || fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '');
const u = (p) => pathToFileURL(`${REPO}/${p}`).href;

const [parser, ir, examples, live, routes, collision, config, ends] = await Promise.all([
  import(u('src/dsl/parser.js')),
  import(u('src/dsl/ir.js')),
  import(u('src/dsl/examples.js')),
  import(u('src/layout/adapters/live/index.js')),
  import(u('src/routing/route-all.js')),
  import(u('src/layout/collision.js')),
  import(u('src/dsl/config.js')),
  import(u('src/dsl/endpoint-params.js')),
]);

export const parse = parser.parse;
export const buildIR = ir.buildIR;
export const EXAMPLES = examples.EXAMPLES;
export const ADAPTERS = { live: live.adapter };
// O tamanho da seta de uma aresta, com a config dos padrões.
export const arrowOf = (e) => ends.arrowOf(e, config.DEFAULT_CONFIG);

// As rotas do app no modo reto, sem desvio: a bancada mede o arranjo dos nós, e a
// linha direta entre os dois contatos é o que ele oferece às arestas.
const straight = config.parseConfig('router: { mode: straight }').options;
export function straightRoutes(graph, positions, containers) {
  const resolver = collision.buildCollisionResolver(graph, { avoidAllNodes: true });
  return routes.routeAll(graph, { positions, containers }, { config: straight, resolver, detour: false });
}

export function irFromYaml(src) {
  return buildIR(parse(src));
}
