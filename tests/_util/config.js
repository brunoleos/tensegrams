// Os padrões da config, com os nomes que os testes usam.
import { DEFAULT_CONFIG } from '../../src/dsl/config.js';

export { DEFAULT_CONFIG };
export const NODE_MIN = { width: DEFAULT_CONFIG.node.width, height: DEFAULT_CONFIG.node.height };
export const { header: HEADER, padding: PADDING } = DEFAULT_CONFIG.container;
