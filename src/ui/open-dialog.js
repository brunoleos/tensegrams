// A lista de abrir: os exemplos do servidor para a aba, e por fim um arquivo do aparelho.
import { createMenuButton } from './menu-button.js';

const TITLES = { dsl: 'Abrir diagrama', config: 'Abrir configuração' };

// `root`: o <dialog>. `list(kind)` → [{ file, title, about }]; `read(kind, file)` → texto;
// `onOpen(kind, texto, título)`; `onDevice(kind)` chama o seletor do sistema.
export function createOpenDialog(root, { list, read, onOpen, onDevice }) {
  const [title, items, status] = ['h2', 'ul', '[role="status"]'].map((s) => root.querySelector(s));
  let kind = 'dsl';

  async function pick({ file, title: name }) {
    const from = kind;
    try {
      const text = await read(from, file);
      root.close();
      onOpen(from, text, name);
    } catch { status.textContent = `Não foi possível abrir «${name}». Tente de novo.`; }
  }

  function row(example) {
    const li = document.createElement('li'), b = createMenuButton('', () => pick(example), { className: 'open-item' });
    for (const [tag, text] of [['strong', example.title], ['span', example.about]]) if (text) b.appendChild(Object.assign(document.createElement(tag), { textContent: text }));
    li.appendChild(b);
    return li;
  }

  async function open(which) {
    kind = which;
    title.textContent = TITLES[kind];
    items.replaceChildren();
    status.textContent = 'Carregando…';
    root.showModal();
    try {
      const found = await list(which);
      if (kind !== which) return;
      items.replaceChildren(...found.map(row));
      items.scrollTop = 0;
      status.textContent = '';
    } catch { status.textContent = 'Os exemplos não chegaram do servidor.'; }
  }

  root.querySelector('[data-close]').addEventListener('click', () => root.close());
  root.querySelector('[data-device]').addEventListener('click', () => { root.close(); onDevice(kind); });
  // Um toque fora da lista cai no próprio <dialog>.
  root.addEventListener('click', (ev) => { if (ev.target === root) root.close(); });
  // As teclas daqui não chegam ao diagrama: Esc fecha a lista, e não o container.
  root.addEventListener('keydown', (ev) => ev.stopPropagation());

  return { open };
}
