// O índice de exemplos/, que o app lê para mostrar a lista de abrir: um site estático não
// lista pasta. Sai dos próprios arquivos (src/app/file-info.js) e não entra no git: o build
// o escreve em dist/, e `npm run serve` e o E2E, em exemplos/.
//
//   node scripts/example-index.js        escreve exemplos/indice.json
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { fileInfo } from '../src/app/file-info.js';

export const INDEX = 'indice.json';
const FOLDERS = ['diagramas', 'configs'];

// → { diagramas: [{ file, title, about }], configs: [...] }, na ordem dos nomes.
export function indexOf(dir) {
  return Object.fromEntries(FOLDERS.map((folder) => [folder, readdirSync(join(dir, folder)).filter((f) => /\.ya?ml$/.test(f)).sort()
    .map((file) => ({ file, ...fileInfo(readFileSync(join(dir, folder, file), 'utf8'), file.replace(/\.ya?ml$/, '')) }))]));
}

export function writeIndex(dir) {
  const index = indexOf(dir);
  writeFileSync(join(dir, INDEX), `${JSON.stringify(index, null, 1)}\n`);
  return index;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeIndex(fileURLToPath(new URL('../exemplos/', import.meta.url)));
