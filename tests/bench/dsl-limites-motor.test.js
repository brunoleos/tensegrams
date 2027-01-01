// Cada número da config, no menor e no maior valor que ela aceita: nenhuma regra é
// descumprida. É a prova de que os limites do esquema são bons. (Dois arquivos, para
// rodarem ao mesmo tempo.)
import { conferirLimites } from './limites-da-config.js';

conferirLimites('node container region collision live rules seed view debug'.split(' '));
