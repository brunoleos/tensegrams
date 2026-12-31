// A suíte da DSL: desenha as cenas de cada conjunto, sem navegador, e confere as regras
// das specs em todas.
//
//   node bench/dsl/rodar.mjs [--so um,pares,principais,motor,invalidos,reais,exemplos] [--parte 1/3] [--regra "texto"] [--casos 5]
//                            [--causa] [--ver "id da cena"] [--salvar a.json] [--fixar]
//
// `--parte` roda um pedaço das cenas. `--fixar` grava em limites.json quantas cenas
// descumprem cada regra hoje: o teste não deixa esse número subir.
// `--causa` reduz cada falha à menor escolha que ainda a provoca, e junta as iguais.
// `--ver` escreve a descrição, a config e a vista da cena, para abrir no app. As cenas se
// repartem entre os núcleos da máquina.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { CONJUNTOS } from './conjuntos.mjs';
import { COMUM, cena, vale } from './eixos.mjs';
import { desenhar } from '../desenhar.mjs';
import { conferir } from './regras.mjs';
import { conferirInvalido } from './invalidos.mjs';
import { medidas } from '../prova/medidas.mjs';

// Quantas cenas descumprem cada regra.
export function contar(cenas) {
  const out = {};
  for (const s of cenas) for (const regra of new Set(s.falhas.map((f) => f.regra))) out[regra] = (out[regra] || 0) + 1;
  return out;
}

const MODOS = ['manhattan', 'straight', 'curved'];

export function rodarCena(s, conjunto) {
  if (conjunto === 'invalidos') return { id: s.id, falhas: conferirInvalido(s) };
  try {
    const d = desenhar(s.dsl, s), falhas = conferir(d, conjunto === 'principais' || conjunto === 'reais' ? MODOS : [null]);
    return { id: s.id, falhas, passos: d.passos, medidas: medidas(d) };
  } catch (e) { return { id: s.id, falhas: [{ regra: 'não quebra', casos: [String(e.stack).split('\n').slice(0, 2).join(' ')] }] }; }
}

// A menor escolha que ainda descumpre a regra: devolve cada eixo ao comum e fica com o
// que não faz falta. É o que diz a causa, e junta as falhas iguais.
function reduzir(escolha, { regra, modo }) {
  const falha = (c) => {
    if (!vale(c)) return false;
    try { return conferir(desenhar(cena(c).dsl, cena(c)), [modo ?? null], regra).length > 0; } catch { return regra === 'não quebra'; }
  };
  let c = { ...escolha }, mudou = true;
  while (mudou) {
    mudou = false;
    for (const eixo of Object.keys(COMUM)) if (c[eixo] !== COMUM[eixo] && falha({ ...c, [eixo]: COMUM[eixo] })) { c = { ...c, [eixo]: COMUM[eixo] }; mudou = true; }
  }
  return Object.keys(COMUM).filter((k) => c[k] !== COMUM[k]).map((k) => [k, c[k]]);
}

if (!isMainThread) {
  const { conjuntos, parte, partes, causa, regra } = workerData, achadas = [];
  // Uma causa já achada explica toda cena que a contém.
  const porque = (escolha, f) => {
    const igual = achadas.find((a) => a.regra === f.regra && a.causa.every(([k, v]) => escolha[k] === v));
    if (igual) return igual.causa;
    const nova = { regra: f.regra, causa: reduzir(escolha, f) };
    achadas.push(nova);
    return nova.causa;
  };
  parentPort.postMessage(conjuntos.map((c) => [c, CONJUNTOS[c]().filter((_, i) => i % partes === parte).map((s) => {
    const r = rodarCena(s, c);
    if (causa && s.escolha) for (const f of r.falhas) if (!regra || f.regra.includes(regra)) f.causa = porque(s.escolha, f).map(([k, v]) => `${k}: ${v}`).join(' + ') || 'a cena comum';
    return r;
  })]));
} else if (import.meta.url === `file://${process.argv[1]}`) await main();

async function main() {
  const args = process.argv.slice(2), arg = (n, def = null) => { const i = args.indexOf(`--${n}`); return i < 0 ? def : args[i + 1]; };
  const conjuntos = arg('so')?.split(',') || Object.keys(CONJUNTOS);
  if (arg('ver')) {
    const s = conjuntos.flatMap((c) => CONJUNTOS[c]()).find((x) => x.id === arg('ver'));
    console.log(s ? `${s.dsl}\n--- config\n${s.config}--- vista\n${JSON.stringify(s.vista)}\n--- escolha\n${JSON.stringify(s.escolha)}` : 'cena não encontrada');
    return;
  }
  const t0 = Date.now(), nucleos = availableParallelism(), [qual, de] = (arg('parte') || '1/1').split('/').map(Number), partes = nucleos * de;
  const feito = await Promise.all(Array.from({ length: nucleos }, (_, i) => new Promise((ok, erro) => new Worker(new URL(import.meta.url), { workerData: { conjuntos, parte: (qual - 1) * nucleos + i, partes, causa: args.includes('--causa'), regra: arg('regra') } }).once('message', ok).once('error', erro))));
  const saida = {};
  for (const c of conjuntos) saida[c] = feito.flatMap((p) => p.find(([x]) => x === c)[1]);
  for (const [c, cenas] of Object.entries(saida)) relatar(c, cenas, arg('regra'), Number(arg('casos', 3)));
  console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (args.includes('--fixar')) {
    const arquivo = new URL('./limites.json', import.meta.url), antes = existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, 'utf8')) : {};
    writeFileSync(arquivo, `${JSON.stringify({ ...antes, ...Object.fromEntries(Object.entries(saida).map(([c, cenas]) => [c, contar(cenas)])) }, null, 1)}\n`);
  }
  if (arg('salvar')) writeFileSync(arg('salvar'), `${JSON.stringify(saida, null, 1)}\n`);
}

function relatar(conjunto, cenas, so, casos) {
  const limpas = cenas.filter((s) => !s.falhas.length).length, por = new Map();
  for (const s of cenas) for (const f of s.falhas) { if (!por.has(f.regra)) por.set(f.regra, []); por.get(f.regra).push({ id: s.id, ...f }); }
  console.log(`\n${conjunto}: ${cenas.length} cenas, ${limpas} cumprem tudo`);
  for (const [regra, l] of [...por].sort((a, b) => b[1].length - a[1].length)) {
    if (so && !regra.includes(so)) continue;
    console.log(`  ${String(new Set(l.map((x) => x.id)).size).padStart(4)}  ${regra}`);
    if (l.some((x) => x.causa)) {
      const causas = new Map();
      for (const x of l) causas.set(x.causa, [...(causas.get(x.causa) || []), x]);
      for (const [causa, xs] of [...causas].sort((a, b) => b[1].length - a[1].length)) console.log(`          ${String(xs.length).padStart(3)} × ${causa}  (${xs[0].id}${xs[0].modo ? ` [${xs[0].modo}]` : ''})`);
    } else for (const x of l.slice(0, casos)) console.log(`          ${x.id}${x.modo ? ` [${x.modo}]` : ''}: ${x.casos.slice(0, 2).join('; ')}`);
  }
}
