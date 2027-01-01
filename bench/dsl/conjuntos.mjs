// As cenas da suíte, em conjuntos (id → escolha de um valor por eixo):
//
//   um          um valor por vez, o resto no comum: diz qual possibilidade quebra
//   pares       todo par de valores de eixos diferentes aparece em ao menos uma cena:
//               diz quais possibilidades quebram juntas
//   principais  todos os casos de container × região × efeito × âncora; o modo se
//               confere em cima de cada um, porque ele não mexe nos nós
//   motor       cada número da config nos dois limites que ela aceita
//   invalidos   um valor errado de cada tipo em cada chave (invalidos.mjs)
//   reais       as doze cenas da prova e os diagramas gerados, nos três modos: cheias, com
//               o que as pequenas não provocam
//   exemplos    cada diagrama de exemplos/ com cada config de lá
//
// Todas as combinações de todos os eixos seriam perto de 10^17 cenas. Pares é o meio-termo
// conhecido do teste combinatório: quase todo defeito depende de um ou dois valores.
import { readFileSync, readdirSync } from 'node:fs';
import { EIXOS, COMUM, cena, umPorVez, vale } from './eixos.mjs';
import { invalidos } from './invalidos.mjs';
import { mulberry32 } from '../layout/lib/scenarios.mjs';
import { gerados } from '../prova/gerados.mjs';
import { SCHEMA } from '../../src/dsl/config-schema.js';

const nomes = Object.keys(EIXOS);

// Os pares que uma cena pode ter: os que fazem sentido em alguma escolha.
export function paresPossiveis() {
  const out = new Set();
  nomes.forEach((x, i) => nomes.slice(i + 1).forEach((y) => {
    for (const v of EIXOS[x]) for (const w of EIXOS[y]) if (vale({ [x]: v, [y]: w }) && completar({ [x]: v, [y]: w }, mulberry32(7))) out.add(chave(x, v, y, w));
  }));
  return out;
}
const chave = (x, v, y, w) => `${x}=${v} & ${y}=${w}`;
export const paresDe = (c) => nomes.flatMap((x, i) => nomes.slice(i + 1).map((y) => chave(x, c[x], y, c[y])));

// Preenche o que falta de uma escolha com valores ao acaso que façam sentido; `valor`
// ordena os candidatos de cada eixo. Null se não há como.
function completar(base, random, valor = null) {
  for (let t = 0; t < 40; t++) {
    const c = { ...base };
    let ok = vale(c);
    for (const x of misturar(nomes.filter((n) => !(n in base)), random)) {
      if (!ok) break;
      const cabe = misturar(EIXOS[x], random).filter((v) => vale({ ...c, [x]: v }));
      if (!cabe.length) { ok = false; break; }
      c[x] = valor ? cabe.reduce((m, v) => (valor(c, x, v) > valor(c, x, m) ? v : m)) : cabe[0];
    }
    if (ok) return c;
  }
  return null;
}
function misturar(lista, random) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Guloso: cada cena parte de um par que falta e escolhe, eixo a eixo, o valor que
// cobre mais pares ainda sem cena.
export function pares() {
  const falta = paresPossiveis(), random = mulberry32(20261230), out = [];
  const novo = (c, x, v) => nomes.reduce((n, y) => (y === x || c[y] === undefined ? n : n + (falta.has(nomes.indexOf(x) < nomes.indexOf(y) ? chave(x, v, y, c[y]) : chave(y, c[y], x, v)) ? 1 : 0)), 0);
  while (falta.size) {
    const [a, b] = [...falta][0].split(' & ').map((s) => { const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)]; });
    const c = completar({ [a[0]]: a[1], [b[0]]: b[1] }, random, novo);
    for (const p of paresDe(c)) falta.delete(p);
    out.push(c);
  }
  return out;
}

function* principais() {
  for (const container of EIXOS.container) for (const regiao of EIXOS.regiao) for (const efeito of EIXOS.efeito) for (const ancora of EIXOS.ancora) for (const lugar of ['raiz', 'container']) {
    const c = { ...COMUM, container, regiao, efeito, ancora, lugar };
    if (vale(c)) yield [[container, regiao, efeito, ancora, lugar].join(', '), c];
  }
}

// Os números que a config aceita, no menor e no maior.
function* motor() {
  const base = cena({ container: 'aberto', regiao: 'circle', texto: 'curto' });
  for (const s of SCHEMA) {
    const valores = s.type === 'enum' ? s.values : s.type === 'boolean' ? [true, false] : s.type === 'snap' ? ['any'] : s.type === 'list' ? [`[ ${s.min} ]`, `[ ${s.max} ]`] : [s.min, s.max];
    for (const v of valores) {
      const escrito = s.type === 'length' && v !== 0 ? `${v} * ${s.unit}` : String(v);
      yield [`${s.path.join('.')}: ${escrito}`, { ...base, config: s.path.reduceRight((o, k) => (o === null ? { [k]: escrito } : { [k]: o }), null) }];
    }
  }
}
const yaml = (o, pad = '') => Object.entries(o).map(([k, v]) => (typeof v === 'object' ? `${pad}${k}:\n${yaml(v, `${pad}  `)}` : `${pad}${k}: ${v}\n`)).join('');

// Os arquivos de uma pasta, por nome sem a extensão.
const pasta = (caminho) => { const dir = new URL(`../../${caminho}/`, import.meta.url); return readdirSync(dir).filter((f) => f.endsWith('.yaml')).sort().map((f) => [f.slice(0, -5), readFileSync(new URL(f, dir), 'utf8')]); };
const reais = () => [...pasta('bench/prova/diagramas'), ...Object.entries(gerados())].map(([id, dsl]) => ({ id, dsl }));
// Os `com-avisos` têm erros de propósito.
const exemplos = () => {
  const de = (tipo) => pasta(`exemplos/${tipo}`).filter(([id]) => !id.endsWith('com-avisos'));
  return de('configs').flatMap(([c, config]) => de('diagramas').map(([id, dsl]) => ({ id: `${id} × ${c}`, dsl, config })));
};

const comCena = (lista) => [...lista].map(([id, escolha]) => ({ id, escolha, ...cena(escolha) }));
export const CONJUNTOS = {
  um: () => comCena(umPorVez()),
  pares: () => comCena(pares().map((c, i) => [`par ${i + 1}`, c])),
  principais: () => comCena(principais()),
  motor: () => [...motor()].map(([id, s]) => ({ id, ...s, config: yaml(s.config) })),
  invalidos,
  reais,
  exemplos,
};
