// O que da linguagem as cenas usam, e o que falta. A lista do que precisa aparecer sai
// das tabelas do próprio leitor da DSL: uma chave, forma, âncora ou estilo novo falta
// aqui até alguma cena o usar.
import { parse } from '../../src/dsl/parser.js';
import { parse as yaml } from 'yaml';
import { NODE_ATTRS, EDGE_ATTRS, OPTION_KEYS, RESERVED_TOP_KEYS, EDGE_STYLE_PRESETS, ON_HIDDEN_VALUES } from '../../src/dsl/attr-set.js';
import { END_PARAMS, SNAP_KINDS } from '../../src/dsl/endpoint-params.js';
import { REGION_KEYS, REGION_SHAPES } from '../../src/dsl/regions-ir.js';
import { MODES, SCHEMA } from '../../src/dsl/config-schema.js';
import { SHAPES } from '../../src/shapes/outline.js';

const LUGARES = ['nó', 'nó.start', 'nó.end', 'aresta.start', 'aresta.end'];
const SNAPS = ['shape', 'any', ...SNAP_KINDS, 'lista', 'count', 'count+from', 'angles'];
const sob = (prefixo, lista) => [...lista].map((x) => `${prefixo}${x}`);

export function exigido() {
  return new Set([
    ...sob('topo.', RESERVED_TOP_KEYS), ...sob('opção.', OPTION_KEYS),
    ...sob('nó.', NODE_ATTRS), ...sob('nó.shape=', SHAPES), ...sob('nó.size=', ['auto', 'largura', 'altura', 'as duas', 'cita nó']),
    ...sob('nó.region=', ['nome', 'escrita no nó', 'lista']), 'nó.label=várias linhas', 'nó.viewLayers=várias', 'nó.overlap=texto',
    ...sob('aresta.', EDGE_ATTRS), ...sob('aresta.mode=', MODES), ...sob('aresta.onHidden=', ON_HIDDEN_VALUES),
    ...sob('conexão.', ['simples', 'número', 'texto', 'na ordem inversa', 'laço', 'com container', 'container com o próprio filho', 'dois containers']),
    ...LUGARES.flatMap((l) => [...sob(`${l}.`, END_PARAMS), ...sob(`${l}.snap=`, SNAPS), ...sob(`${l}.style=`, EDGE_STYLE_PRESETS)]),
    ...sob('região.', REGION_KEYS), ...sob('região.shape=', REGION_SHAPES), ...sob('região.line=', ['x', 'y', 'from/to']),
    ...sob('região.effect=', ['attract', 'repel']), ...sob('região.k=', ['número', 'rigid']), 'região.reach=0', ...sob('região.order=', ['x', 'y']),
    ...sob('região.anchor=', ['nó', '{ node }', 'layer', 'region', 'members', 'próprio container']), ...sob('região.targets=', ['all', 'camadas']),
    ...sob('conta.', ['+', '-', '*', '/', '(', 'min', 'max', 'line', 'variável', '.width', '.height']),
    ...sob('config.', SCHEMA.map((s) => s.path.join('.'))), ...SCHEMA.flatMap((s) => (s.values || []).map((v) => `config.${s.path.join('.')}=${v}`)),
    ...sob('vista.', ['tudo', 'recolher', 'entrar', 'esconder', 'esconder sem camada']),
  ]);
}

const mapa = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function usado({ dsl, config, vista = {} }) {
  const out = new Set(), p = parse(dsl), add = (...x) => x.forEach((t) => out.add(t));
  add(...sob('topo.', Object.keys(Object.fromEntries(yaml(dsl, { mapAsMap: true }))).filter((k) => RESERVED_TOP_KEYS.has(k))), ...sob('opção.', Object.keys(p.options)));
  const pai = new Map([...p.nodes].map(([id, n]) => [id, n.attrs.parent])), caixas = new Set(pai.values());
  const conta = (v) => {
    if (Array.isArray(v)) return v.forEach(conta);
    if (typeof v !== 'string') return;
    for (const op of ['+', '-', '*', '/', '(', 'min', 'max', 'line', '.width', '.height']) if (v.includes(op)) add(`conta.${op}`);
    if ([...p.vars.keys()].some((n) => new RegExp(`\\b${n}\\b`).test(v))) add('conta.variável');
  };
  const ponta = (lugar, b) => {
    for (const [k, v] of Object.entries(b)) {
      if (k === 'start' || k === 'end') { ponta(`${lugar}.${k}`, v); continue; }
      add(`${lugar}.${k}`);
      if (k === 'style') add(`${lugar}.style=${v}`);
      if (k === 'snap') add(`${lugar}.snap=${Array.isArray(v) ? 'lista' : mapa(v) ? ('angles' in v ? 'angles' : 'from' in v ? 'count+from' : 'count') : v}`);
    }
  };
  const regiao = (r, dona) => {
    add(...sob('região.', Object.keys(r)), `região.shape=${r.shape}`, `região.effect=${r.effect ?? 'attract'}`, `região.k=${r.k === 'rigid' ? 'rigid' : 'número'}`);
    if (r.shape === 'line') add(`região.line=${r.from ? 'from/to' : 'x' in r ? 'x' : 'y'}`);
    if (r.reach === 0) add('região.reach=0');
    if (r.order) add(`região.order=${r.order}`);
    if (r.targets) add(`região.targets=${r.targets === 'all' ? 'all' : 'camadas'}`);
    const a = r.anchor;
    add(`região.anchor=${mapa(a) ? (a.node ? '{ node }' : a.layer ? 'layer' : 'region') : a === 'members' ? a : a === dona ? 'próprio container' : 'nó'}`);
    for (const [k, v] of Object.entries(r)) if (!['shape', 'anchor', 'label'].includes(k)) conta(k === 'points' ? v.flat() : v);
  };
  for (const [, r] of p.regions) regiao(r.attrs, r.attrs.parent);
  for (const v of p.vars.values()) conta(v.value);
  for (const [id, { attrs }] of p.nodes) {
    add(...sob('nó.', Object.keys(attrs)));
    if (attrs.shape) add(`nó.shape=${attrs.shape}`);
    if (!('size' in attrs)) add('nó.size=auto');
    else {
      const [l, a] = attrs.size.map((v) => v !== 'auto');
      add(`nó.size=${l && a ? 'as duas' : l ? 'largura' : 'altura'}`); conta(attrs.size);
      if (/\.(width|height)/.test(attrs.size.join())) add('nó.size=cita nó');
    }
    if (String(attrs.label).includes('\n')) add('nó.label=várias linhas');
    if (attrs.viewLayers?.length > 1) add('nó.viewLayers=várias');
    if (typeof attrs.overlap === 'string') add('nó.overlap=texto');
    if (attrs.region) { add(`nó.region=${Array.isArray(attrs.region) ? 'lista' : mapa(attrs.region) ? 'escrita no nó' : 'nome'}`); if (mapa(attrs.region)) regiao(attrs.region, pai.get(id)); }
    if (attrs.endpoints) ponta('nó', attrs.endpoints);
  }
  const visto = new Set();
  for (const { a, b, key } of p.connections) {
    add(`conexão.${key === undefined ? 'simples' : Number.isNaN(Number(key)) ? 'texto' : 'número'}`);
    if (a === b) add('conexão.laço');
    if (visto.has(`${b} ${a}`) && a !== b) add('conexão.na ordem inversa');
    visto.add(`${a} ${b}`);
    if (caixas.has(a) || caixas.has(b)) add('conexão.com container');
    if (caixas.has(a) && caixas.has(b) && a !== b) add('conexão.dois containers');
    if (pai.get(a) === b || pai.get(b) === a) add('conexão.container com o próprio filho');
  }
  for (const [, { attrs }] of p.edges) {
    add(...sob('aresta.', Object.keys(attrs)));
    for (const k of ['mode', 'onHidden']) if (attrs[k]) add(`aresta.${k}=${attrs[k]}`);
    for (const k of ['start', 'end']) if (attrs[k]) ponta(`aresta.${k}`, attrs[k]);
  }
  const chaves = (o, at) => { for (const [k, v] of Object.entries(o || {})) { const nome = [...at, k].join('.'); if (mapa(v) && !nome.endsWith('snap')) chaves(v, [...at, k]); else add(`config.${nome}`, `config.${nome}=${v}`); } };
  chaves(yaml(config || ''), []);
  if (vista.entrar) add('vista.entrar');
  if (vista.recolher?.length) add('vista.recolher');
  if (vista.esconder?.length) add(vista.esconder.includes('__untagged__') ? 'vista.esconder sem camada' : 'vista.esconder');
  if (!vista.entrar && !vista.recolher?.length && !vista.esconder?.length) add('vista.tudo');
  return out;
}

export function faltando(cenas) {
  const falta = exigido();
  for (const s of cenas) for (const t of usado(s)) falta.delete(t);
  return [...falta];
}
