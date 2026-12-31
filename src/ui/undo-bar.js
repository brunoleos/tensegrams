// A faixa que aparece depois de abrir um arquivo: diz o que abriu e oferece «Desfazer».
import { createMenuButton } from './menu-button.js';

export function createUndoBar(root) {
  const hide = () => { root.hidden = true; root.replaceChildren(); };
  return {
    hide,
    show(title, onUndo) {
      const said = document.createElement('span');
      said.textContent = `Abriu «${title}»`;
      root.replaceChildren(said, createMenuButton('Desfazer', onUndo, { className: 'btn undo' }), createMenuButton('×', hide, { className: 'btn icon-btn', ariaLabel: 'Fechar o aviso' }));
      root.hidden = false;
    },
  };
}
