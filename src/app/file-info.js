// O que um arquivo .yaml diz de si: o título e uma linha de descrição. Usado para dar nome
// ao arquivo salvo e para montar a lista de exemplos (scripts/example-index.js).
import { parseDocument } from 'yaml';

// O `options.title` de uma descrição, ou ''. Nunca lança: o texto pode estar quebrado.
export function titleOf(text) {
  try {
    const title = parseDocument(text).getIn(['options', 'title']);
    return typeof title === 'string' || typeof title === 'number' ? String(title).trim() : '';
  } catch { return ''; }
}

// → { title, about }. Sem `options.title`, o título é a primeira linha do comentário do
// começo; sem comentário, `name`. A descrição é a primeira frase do que sobra dele.
export function fileInfo(text, name) {
  const lines = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith('#')) break;
    lines.push(line.replace(/^#+\s*/, '').trim());
  }
  const bare = (s) => s.replace(/\.$/, '');
  const title = titleOf(text) || bare(lines.shift() || '') || name;
  const rest = lines.join(' ').trim();
  return { title, about: bare(rest.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? rest) };
}

// O nome com que a aba `kind` ('dsl' | 'config') é salva: o do diagrama, sem acento nem
// sinal que um sistema de arquivos recuse.
const LONGEST = 60;
export function fileNameFor(kind, dsl) {
  const slug = titleOf(dsl).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').slice(0, LONGEST).replace(/^-+|-+$/g, '');
  if (kind === 'config') return slug ? `${slug}-config.yaml` : 'config.yaml';
  return `${slug || 'diagrama'}.yaml`;
}
