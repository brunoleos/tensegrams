// Cada número da config, no menor e no maior valor que ela aceita: nenhuma regra é
// descumprida. É a prova de que os limites do esquema são bons. (Dois arquivos, para
// rodarem ao mesmo tempo.)
import { conferirLimites } from './limites-da-config.js';

conferirLimites('router cost lanes curve loop endpoints edge text'.split(' '));
