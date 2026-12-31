// O que um arquivo diz de si (spec persistencia-e-arquivos): título e descrição na lista
// de abrir, e nome do arquivo salvo.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileInfo, fileNameFor, titleOf } from '../../src/app/file-info.js';
import { INDEX, writeIndex } from '../../scripts/example-index.js';

describe('título e descrição', () => {
  test('diagrama: options.title, e a primeira frase do comentário', () => {
    assert.deepEqual(fileInfo('# Um fluxo com decisões. O resto\n# não entra.\n\noptions:\n  title: Pedido\n', 'x'), { title: 'Pedido', about: 'Um fluxo com decisões' });
  });
  test('sem options.title, a primeira linha do comentário é o título', () => {
    assert.deepEqual(fileInfo('# Compacta\n# Metade da folga\n# em volta dos nós. Mais.\ncollision:\n  nodePad: 0.75 * line\n', 'x'), { title: 'Compacta', about: 'Metade da folga em volta dos nós' });
    assert.deepEqual(fileInfo('# Só isto.\nlive: {}\n', 'x'), { title: 'Só isto', about: '' });
  });
  test('sem comentário, o nome do arquivo', () => {
    assert.deepEqual(fileInfo('connections:\n  - [a, b]\n', '21-novo'), { title: '21-novo', about: '' });
  });
  test('um texto quebrado não impede a lista', () => {
    for (const text of ['', '- 1\n', 'options: 3\n', 'options: { title: [\n', '\u0000']) assert.equal(titleOf(text), '', JSON.stringify(text));
  });
});

describe('nome do arquivo salvo', () => {
  const dsl = (title) => `options:\n  title: "${title}"\n`;
  test('o do diagrama, sem acento nem sinal', () => {
    assert.equal(fileNameFor('dsl', dsl('Loja virtual')), 'loja-virtual.yaml');
    assert.equal(fileNameFor('dsl', dsl('  Ação & Reação: v2/3 ')), 'acao-reacao-v2-3.yaml');
    assert.match(fileNameFor('dsl', dsl('a b '.repeat(60))), /^[a-z-]{1,60}[a-z]?\.yaml$/);
  });
  test('na aba Config, com sufixo', () => assert.equal(fileNameFor('config', dsl('Loja virtual')), 'loja-virtual-config.yaml'));
  test('sem título', () => {
    for (const text of ['', 'a: { label: A }\n', dsl('日本')]) assert.deepEqual([fileNameFor('dsl', text), fileNameFor('config', text)], ['diagrama.yaml', 'config.yaml']);
  });
});

test('índice: um arquivo novo na pasta entra, na ordem dos nomes; o que não é .yaml, não', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tsg-index-'));
  try {
    for (const d of ['diagramas', 'configs']) mkdirSync(join(dir, d));
    writeFileSync(join(dir, 'diagramas', '02-b.yaml'), 'options: { title: B }\n');
    writeFileSync(join(dir, 'diagramas', '01-a.yaml'), '# Primeiro\n# O começo.\n');
    writeFileSync(join(dir, 'diagramas', 'nota.md'), '# Nota\n');
    writeFileSync(join(dir, 'configs', '01-c.yml'), '# C\n');
    writeIndex(dir);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, INDEX), 'utf8')), {
      diagramas: [{ file: '01-a.yaml', title: 'Primeiro', about: 'O começo' }, { file: '02-b.yaml', title: 'B', about: '' }],
      configs: [{ file: '01-c.yml', title: 'C', about: '' }],
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
