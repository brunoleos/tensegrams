// Medidas da descrição (spec medidas, premissa P8): nenhuma dimensão em
// pixels, nem disfarçada. Um COMPRIMENTO (tamanho, posição, raio, folga,
// alcance, faixa, vértice) cita uma referência de tamanho, e o número só
// entra como coeficiente dela:
//
//   line            altura de uma linha de texto (o tema dá a razão)
//   id.width/height o tamanho de outro nó
//   vars            o bloco `vars:` no topo: nome → número (coeficiente) ou
//                   expressão; uma variável que cita line é um comprimento
//
// `x: -300` é pixel com outro nome: avisa, e a medida volta ao padrão.
// `x: -3 * line`, `x: -2 * hub.width`, `x: -passo` (com passo um
// comprimento) valem. O literal 0 vale sozinho. A ESPESSURA (`border`,
// `thickness`) é contada na própria unidade da borda — `1` é a borda mais
// fina — e por isso é um número puro.
//
// Este módulo roda ANTES do resto do IR e troca, na estrutura que veio do
// parser, cada expressão pelo número que ela vale. O resto do IR só vê
// números. Também decide o tamanho de cada nó:
//
//   size ausente ou `auto`   pelo texto (dsl/text-metrics.js), com um mínimo
//   size: [l, a]             cada um número, expressão ou `auto`
//
// Um container com filhos é um subdiagrama (spec containers): a dimensão que ele
// não declara sai do conteúdo, no motor, e por isso ninguém a cita. O tamanho de
// um nó também não cita o do próprio container nem fecha ciclo (a cita b, b cita
// a): nos três casos sai aviso e a dimensão fica `auto`.

import { toTree, evaluate, dimensionOf } from './expr.js';
import { LINE, autoNodeSize, containerTitleSize } from './text-metrics.js';

const BUILTINS = { line: LINE };
const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

// Atributos de região que são medidas (escalares ou pares).
const REGION_MEASURES = ['x', 'y', 'r', 'w', 'h', 'from', 'to', 'band', 'reach'];

export function resolveMeasures(parsed, ir, config) {
  const warn = (line, msg) => ir.warnings.push({ line: line || 0, msg });

  // ---- 1. variáveis ----
  const vars = new Map();           // nome → número
  const rawVars = parsed.vars || new Map();
  const varTrees = new Map();
  for (const [name, def] of rawVars) {
    if (!NAME_RE.test(name)) { warn(def.line, `vars: nome "${name}" inválido (letras, dígitos e _; não começa com dígito)`); continue; }
    if (name in BUILTINS || name === 'auto' || name === 'min' || name === 'max') {
      warn(def.line, `vars: "${name}" é reservado`); continue;
    }
    try {
      const tree = toTree(def.value);
      if (!tree) { warn(def.line, `vars.${name}: sem valor`); continue; }
      if (tree.auto) { warn(def.line, `vars.${name}: auto não é um valor`); continue; }
      varTrees.set(name, { tree, line: def.line });
    } catch (e) { warn(def.line, `vars.${name}: ${e.message}`); }
  }
  const visiting = new Set();
  function varValue(name) {
    if (vars.has(name)) return vars.get(name);
    if (name in BUILTINS) return BUILTINS[name];
    const d = varTrees.get(name);
    if (!d) throw new Error(`"${name}" não existe (variável de vars: ou line)`);
    if (visiting.has(name)) throw new Error(`ciclo entre variáveis (${[...visiting, name].join(' → ')})`);
    visiting.add(name);
    try {
      const v = evaluate(d.tree, (n, prop) => {
        if (prop) throw new Error(`vars não cita tamanho de nó (${n}.${prop}); use a expressão no próprio atributo`);
        return varValue(n);
      });
      vars.set(name, v);
      return v;
    } finally { visiting.delete(name); }
  }
  for (const [name, d] of varTrees) {
    try { varValue(name); } catch (e) { warn(d.line, `vars.${name}: ${e.message}`); varTrees.delete(name); }
  }
  // Dimensão de cada variável (0 = coeficiente, 1 = comprimento).
  const dims = new Map();
  function varDim(name) {
    if (name in BUILTINS) return 1;
    if (dims.has(name)) return dims.get(name);
    const d = varTrees.get(name);
    if (!d) throw new Error(`"${name}" não existe (variável de vars: ou line)`);
    const v = dimensionOf(d.tree, (n) => varDim(n)) ?? 0;
    dims.set(name, v);
    return v;
  }
  for (const [name, d] of varTrees) {
    try { varDim(name); } catch (e) { warn(d.line, `vars.${name}: ${e.message}`); varTrees.delete(name); vars.delete(name); }
  }
  const refDim = (name, prop) => (prop ? 1 : varDim(name));
  // Confere a dimensão; lança com a explicação.
  const LENGTH = 1, COUNT = 0;
  function needDim(tree, want) {
    const d = dimensionOf(tree, refDim);
    if (d === null || d === want) return;
    if (want === LENGTH && d === 0) throw new Error('comprimento sem referência de tamanho: um número solto seria um pixel; escreva em line ou no tamanho de um elemento (ex. 3 * line, 2 * a.width)');
    if (want === COUNT) throw new Error('espessura é contada em bordas (1 = a borda mais fina): um número puro, sem line');
    throw new Error(`a conta não dá um comprimento (dimensão ${d}); multiplique um número por line ou pelo tamanho de um elemento`);
  }

  // ---- 2. nós: quem existe, rótulo, quem é container ----
  const info = new Map();           // id → { label, line, raw:[w,h]|null }
  const see = (id, line) => { if (!info.has(id)) info.set(id, { label: id, line, raw: null }); return info.get(id); };
  const childCount = new Map();     // id do container → nº de filhos diretos
  const parentOf = new Map();
  for (const [id, def] of parsed.nodes) {
    const n = see(id, def.line);
    const a = def.attrs || {};
    if (a.label != null) n.label = String(a.label);
    if (a.shape != null) n.shape = String(a.shape);
    if (a.sides != null) n.sides = Number(a.sides);
    if (a.parent != null && String(a.parent) !== id) {
      const p = String(a.parent);
      parentOf.set(id, p);
      childCount.set(p, (childCount.get(p) || 0) + 1);
    }
    if ('size' in a) n.raw = a.size;
  }
  for (const c of parsed.connections || []) { see(c.a, c.line); see(c.b, c.line); }
  // `a` está dentro de `b` (b é ancestral de a)?
  const inside = (a, b) => {
    const seen = new Set();
    for (let p = parentOf.get(a); p != null && !seen.has(p); p = parentOf.get(p)) {
      if (p === b) return true;
      seen.add(p);
    }
    return false;
  };

  // ---- 3. tamanho de cada nó ----
  const sizes = new Map();          // id → { width, height }
  const autos = new Map();
  const autoOf = (id) => {
    if (!autos.has(id)) {
      const n = info.get(id);
      autos.set(id, childCount.has(id) ? containerTitleSize(n.label, config) : autoNodeSize(n.label, n.shape, n.sides, config));
    }
    return autos.get(id);
  };
  const dimTrees = new Map();       // id → [árvore|null, árvore|null]
  for (const [id, n] of info) {
    let pair = [null, null];
    if (n.raw != null) {
      if (n.raw === 'auto') pair = [null, null];
      else if (Array.isArray(n.raw) && n.raw.length === 2) {
        pair = n.raw.map((raw, i) => {
          try {
            const t = toTree(raw);
            if (t && !t.auto) needDim(t, LENGTH);
            return t && !t.auto ? t : null;
          } catch (e) { warn(n.line, `size em "${id}" (${i ? 'altura' : 'largura'}): ${e.message}; fica auto`); return null; }
        });
      } else warn(n.line, `size em "${id}" deve ser [largura, altura] ou auto`);
    }
    dimTrees.set(id, pair);
  }
  // Dimensão que sai do conteúdo de um container: não existe antes do layout.
  const auto = (id, prop) => !dimTrees.get(id)[prop === 'width' ? 0 : 1], open = (id, prop) => childCount.has(id) && auto(id, prop);
  const citable = (id, prop) => {
    if (open(id, prop)) throw new Error(`"${id}" é um container de tamanho automático, que sai do conteúdo; declare size nele para citá-lo`);
  };
  const done = new Map();           // "id.prop" → número
  const free = new Map();           // id → as dimensões que a descrição não declara
  const stack = [];
  function dim(id, prop) {
    const key = `${id}.${prop}`;
    if (done.has(key)) return done.get(key);
    if (!info.has(id)) throw new Error(`"${id}" não é um nó`);
    if (stack.includes(key)) throw new Error(`ciclo de tamanhos (${[...stack, key].join(' → ')})`);
    const tree = dimTrees.get(id)[prop === 'width' ? 0 : 1];
    let v = autoOf(id)[prop];
    if (tree) {
      stack.push(key);
      try {
        v = evaluate(tree, (name, p) => {
          if (!p) return varValue(name);
          if (inside(id, name)) throw new Error(`"${name}" contém "${id}": o tamanho de um nó não cita o do próprio container`);
          if (!info.has(name)) throw new Error(`"${name}" não é um nó`);
          citable(name, p);
          return dim(name, p);
        });
        if (!(v > 0)) throw new Error(`deu ${v}; precisa ser maior que zero`);
      } catch (e) {
        warn(info.get(id).line, `size em "${id}" (${prop === 'width' ? 'largura' : 'altura'}): ${e.message}; fica auto`);
        v = autoOf(id)[prop];
      } finally { stack.pop(); }
    }
    done.set(key, v);
    return v;
  }
  for (const id of info.keys()) {
    sizes.set(id, { width: dim(id, 'width'), height: dim(id, 'height') });
    free.set(id, { width: auto(id, 'width'), height: auto(id, 'height') });
    if (childCount.has(id)) sizes.get(id).fromContent = free.get(id);
  }

  // ---- 4. as outras medidas viram número no lugar ----
  // Fora do tamanho de nó, vale citar o de qualquer nó, menos o do container
  // automático.
  const resolve = (name, p) => {
    if (!p) return varValue(name);
    if (!info.has(name)) throw new Error(`"${name}" não é um nó`);
    citable(name, p);
    return sizes.get(name)[p];
  };
  // Devolve o número, ou undefined (com aviso) se a expressão não vale.
  const scalar = (raw, line, where, want) => {
    if (typeof raw !== 'string' && typeof raw !== 'number') return raw;
    try {
      const t = toTree(raw);
      if (!t) return raw;
      if (t.auto) throw new Error('auto não vale aqui');
      needDim(t, want);
      return evaluate(t, resolve);
    } catch (e) { warn(line, `${where}: ${e.message}`); return undefined; }
  };
  const measure = (obj, key, line, where, want = LENGTH) => {
    if (!(key in obj)) return;
    const raw = obj[key];
    if (Array.isArray(raw)) {
      const out = raw.map((r) => scalar(r, line, `${where}.${key}`, want));
      if (out.some((v) => v === undefined)) delete obj[key]; else obj[key] = out;
    } else {
      const v = scalar(raw, line, `${where}.${key}`, want);
      if (v === undefined) delete obj[key]; else obj[key] = v;
    }
  };
  const regionMeasures = (attrs, line, where) => {
    if (!attrs || typeof attrs !== 'object' || Array.isArray(attrs)) return;
    for (const k of REGION_MEASURES) measure(attrs, k, line, where);
    // polygon: lista de pares; cada coordenada é uma medida
    if (Array.isArray(attrs.points)) {
      let bad = false;
      const pts = attrs.points.map((p, i) => {
        if (!Array.isArray(p)) return p;
        const q = p.map((c) => scalar(c, line, `${where}.points[${i}]`, LENGTH));
        if (q.some((v) => v === undefined)) bad = true;
        return q;
      });
      if (bad) delete attrs.points; else attrs.points = pts;
    }
  };

  for (const [name, def] of parsed.regions || []) regionMeasures(def.attrs, def.line, `região "${name}"`);
  for (const [id, def] of parsed.nodes) {
    const a = def.attrs || {};
    measure(a, 'padding', def.line, `"${id}"`);
    measure(a, 'border', def.line, `"${id}"`, COUNT);
    const items = Array.isArray(a.region) ? a.region : [a.region];
    for (const it of items) regionMeasures(it, def.line, `region em "${id}"`);
  }
  for (const [, def] of parsed.edges || []) {
    const a = def.attrs || {};
    measure(a, 'thickness', def.line, 'aresta', COUNT);
    measure(a, 'radius', def.line, 'aresta');
  }

  return { sizes, free, vars };
}
