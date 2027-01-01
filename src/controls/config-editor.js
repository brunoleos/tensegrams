// O painel da configuração (spec configuracao): todas as chaves, cada uma com o
// valor em uso num botão que abre um editor do tipo dela (número com limites,
// sim ou não, lista). O × devolve a chave ao padrão. Cada bloco se recolhe com um toque no
// nome dele, e começa aberto.
//
// O painel não guarda nem escreve o texto: avisa qual chave mudou, e quem chama
// a troca no YAML, com os comentários no lugar (dsl/config.js, editConfig).

import { blockHelp, schemaAt, knownChildrenAt } from '../dsl/config-schema.js';
import { defaultAt } from '../dsl/config.js';

const INDENT = '  ';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// onChange(caminho, valor): `undefined` tira a chave (a opcional e a que o app
// não conhece).
export function createStructuredConfigEditor(root, { onChange }) {
  let current = {};
  let popover = null;
  const folded = new Set();   // os blocos que o usuário recolheu

  // `obj`: a config completa, como escrita; null se o YAML está quebrado.
  function setValue(obj) {
    current = obj;
    render();
  }

  function render() {
    root.innerHTML = '';
    const pre = document.createElement('div');
    pre.className = 'cfg-pre';
    if (!current) {
      pre.textContent = 'O YAML da config tem um erro. Conserte no modo YAML para editar aqui.';
      root.appendChild(pre);
      return;
    }
    pre.setAttribute('role', 'tree');
    renderNode(pre, current, [], 0);
    root.appendChild(pre);
  }

  function renderNode(parent, value, path, indent) {
    const schema = schemaAt(path);
    if (schema || value === null || typeof value !== 'object' || Array.isArray(value)) {
      renderLeaf(parent, value, path, schema);
      return;
    }
    const keys = Object.keys(value);
    parent.appendChild(text('{'));
    parent.appendChild(br());
    keys.forEach((k, i) => {
      const at = [...path, k];
      if (!indent && isBlock(at) && value[k] && typeof value[k] === 'object') { parent.appendChild(foldable(k, value[k], i < keys.length - 1)); return; }
      parent.appendChild(text(repeat(INDENT, indent + 1)));
      parent.appendChild(text(`"${k}": `));
      renderNode(parent, value[k], at, indent + 1);
      if (i < keys.length - 1) parent.appendChild(text(','));
      const back = backBtn(at, value[k]);
      if (back) parent.appendChild(back);
      parent.appendChild(br());
    });
    parent.appendChild(text(repeat(INDENT, indent) + '}'));
  }

  function foldable(name, value, comma) {
    const box = document.createElement('details'), head = document.createElement('summary');
    box.className = 'cfg-block';
    box.open = !folded.has(name);
    box.addEventListener('toggle', () => { if (box.open) folded.delete(name); else folded.add(name); });
    const note = document.createElement('span');
    note.className = 'cfg-note';
    note.textContent = blockHelp(name) || '';
    head.append(text(`${INDENT}"${name}": `), note);
    box.appendChild(head);
    box.appendChild(text(INDENT));
    renderNode(box, value, [name], 1);
    if (comma) box.appendChild(text(','));
    return box;
  }

  function renderLeaf(parent, value, path, schema) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'cfg-chip ' + (schema ? `cfg-chip-${schema.type}` : 'cfg-chip-readonly');
    chip.textContent = formatValue(value);
    chip.title = schema ? schema.help : 'o app não lê esta chave';
    if (schema) chip.addEventListener('click', (ev) => openPopover(ev.currentTarget, path, schema, value));
    else chip.disabled = true;
    parent.appendChild(chip);
  }

  // O ×: numa chave fora do padrão, volta a ele; na que o app não lê, a tira.
  function backBtn(path, value) {
    const known = schemaAt(path), standard = defaultAt(path);
    if (known ? same(value, standard) : standard !== undefined || isBlock(path)) return null;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cfg-remove';
    b.title = standard === undefined ? 'tirar esta chave' : `voltar ao padrão (${formatValue(standard)})`;
    b.textContent = '×';
    b.addEventListener('click', () => onChange(path, standard));
    return b;
  }

  // ---------- popover editor ----------

  function openPopover(anchor, path, schema, value) {
    closePopover();
    const standard = defaultAt(path);
    const commit = (next) => onChange(path, next);
    const pop = document.createElement('div');
    pop.className = 'cfg-popover';
    pop.setAttribute('role', 'dialog');
    pop.innerHTML = '';
    pop.appendChild(textNode(schema.help, 'cfg-popover-help'));

    let getValue;
    switch (schema.type) {
      case 'number':    getValue = numberEditor(pop, schema, value, standard); break;
      case 'length':    getValue = lengthEditor(pop, schema, value, standard); break;
      case 'boolean':   getValue = boolEditor(pop, value); break;
      case 'enum':      getValue = enumEditor(pop, schema, value);   break;
      case 'list':      getValue = listEditor(pop, value);           break;
      case 'text':      getValue = textEditor(pop, value);           break;
      default:          getValue = () => value;
    }

    const actions = document.createElement('div');
    actions.className = 'cfg-popover-actions';
    const ok = btn('aplicar', () => { commit(getValue()); closePopover(); });
    ok.classList.add('primary');
    const cancel = btn('cancelar', closePopover);
    const reset = btn('padrão', () => { commit(standard); closePopover(); });
    actions.append(reset, cancel, ok);
    pop.appendChild(actions);

    document.body.appendChild(pop);
    placePopover(pop, anchor);
    popover = pop;
    setTimeout(() => document.addEventListener('mousedown', outside, { capture: true }), 0);
  }

  function placePopover(pop, anchor) {
    // Embaixo da chave; sem lugar, em cima, sempre dentro da tela.
    const r = anchor.getBoundingClientRect(), { width, height } = pop.getBoundingClientRect(), gap = 6;
    const below = r.bottom + gap, top = below + height <= window.innerHeight ? below : r.top - gap - height;
    pop.style.left = `${Math.max(gap, Math.min(window.innerWidth - width - gap, r.left))}px`;
    pop.style.top = `${Math.max(gap, Math.min(window.innerHeight - height - gap, top))}px`;
  }

  function closePopover() {
    if (!popover) return;
    popover.remove();
    popover = null;
    document.removeEventListener('mousedown', outside, { capture: true });
  }
  function outside(ev) {
    if (popover && !popover.contains(ev.target)) closePopover();
  }

  return { setValue, render, dispose: closePopover };
}

// ---------- editor flavors ----------

function numberEditor(pop, schema, value, standard) {
  const inp = document.createElement('input');
  inp.type = 'number';
  if (schema.min  != null) inp.min  = schema.min;
  if (schema.max  != null) inp.max  = schema.max;
  if (schema.step != null) inp.step = schema.step;
  inp.value = value ?? standard ?? schema.min;
  pop.appendChild(inp);
  setTimeout(() => inp.focus(), 0);
  return () => {
    const n = Number(inp.value);
    return inp.value !== '' && Number.isFinite(n) ? n : value;
  };
}

// Comprimento (P8): edita o coeficiente da referência (`line`) e devolve
// `<c> * line`. Um valor que não está nessa forma (uma conta escrita à mão) abre
// como texto, para não ser reescrito sem querer.
export function coefficientOf(value, unit) {
  if (value === 0 || value === '0') return 0;
  const m = /^\s*(-?\d+(?:\.\d+)?|-?\.\d+)\s*\*\s*(\w+)\s*$/.exec(String(value ?? ''));
  return m && m[2] === unit ? Number(m[1]) : null;
}
function lengthEditor(pop, schema, value, standard) {
  const c = coefficientOf(value ?? standard, schema.unit);
  if (c === null) return textEditor(pop, value);
  const row = document.createElement('div');
  row.className = 'cfg-length';
  const inp = document.createElement('input');
  inp.type = 'number';
  if (schema.min  != null) inp.min  = schema.min;
  if (schema.max  != null) inp.max  = schema.max;
  if (schema.step != null) inp.step = schema.step;
  inp.value = c;
  row.append(inp, document.createTextNode(` × ${schema.unit}`));
  pop.appendChild(row);
  setTimeout(() => inp.focus(), 0);
  return () => {
    const n = Number(inp.value);
    if (inp.value === '' || !Number.isFinite(n)) return value;
    return n === 0 ? 0 : `${n} * ${schema.unit}`;
  };
}

function boolEditor(pop, value) {
  return choiceEditor(pop, value, [
    { label: 'true',  value: true  },
    { label: 'false', value: false },
  ]);
}

function enumEditor(pop, schema, value) {
  const sel = document.createElement('select');
  for (const v of schema.values) {
    const o = document.createElement('option');
    o.value = String(v); o.textContent = String(v);
    if (v === value) o.selected = true;
    sel.appendChild(o);
  }
  pop.appendChild(sel);
  return () => sel.value;
}

function textEditor(pop, value) {
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.value = value ?? '';
  pop.appendChild(inp);
  setTimeout(() => inp.focus(), 0);
  return () => inp.value;
}

// Lista de números, separados por vírgula. O que não se lê volta como estava.
export const listOf = (written, before) => { const list = String(written).replace(/[[\]]/g, '').split(',').map((v) => Number(v.trim() || NaN)); return list.every(Number.isFinite) ? list : before; };
function listEditor(pop, value) {
  const read = textEditor(pop, value.join(', '));
  return () => listOf(read(), value);
}

function choiceEditor(pop, current, options) {
  const wrap = document.createElement('div');
  wrap.className = 'cfg-choices';
  let chosen = current;
  for (const opt of options) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cfg-choice' + (eqValue(opt.value, current) ? ' on' : '');
    b.textContent = opt.label;
    b.addEventListener('click', () => {
      chosen = opt.value;
      for (const x of wrap.children) x.classList.remove('on');
      b.classList.add('on');
    });
    wrap.appendChild(b);
  }
  pop.appendChild(wrap);
  return () => chosen;
}

// ---------- helpers ----------

function eqValue(a, b) {
  if (a === b) return true;
  if (a == null && b == null) return true;
  return false;
}

function formatValue(v) {
  if (v === null) return 'null';
  if (typeof v === 'string') return `"${v}"`;
  if (Array.isArray(v)) return `[${v.join(', ')}]`;
  return String(v);
}

// Um bloco que o app conhece (tem chaves dele lá dentro).
const isBlock = (path) => knownChildrenAt(path).length > 0;

function text(s) { const t = document.createTextNode(s); return t; }
function br()    { const e = document.createElement('br'); return e; }
function textNode(s, cls) {
  const d = document.createElement('div');
  d.className = cls;
  d.textContent = s;
  return d;
}
function btn(label, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}
function repeat(s, n) { return s.repeat(Math.max(0, n)); }
