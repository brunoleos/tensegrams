// Mede a legibilidade das doze cenas da prova e dos diagramas gerados, sem
// navegador: motor até parar, rota e texto.
//
//   node bench/prova/medir.mjs [--so prova|gerados] [--ids A4,E1] [--modo straight]
//                              [--live '{"tension":0}'] [--salvar a.json] [--contra b.json]
//
// `--salvar` guarda as medidas desta versão; `--contra` compara com as de outra.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { desenhar } from '../desenhar.mjs';
import { gerados } from './gerados.mjs';
import { MEDIDAS, comparar, medidas } from './medidas.mjs';

const args = process.argv.slice(2), arg = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? null : args[i + 1]; };
const dir = new URL('./diagramas/', import.meta.url);
const prova = () => Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.yaml')).sort().map((f) => [f.slice(0, -5), readFileSync(new URL(f, dir), 'utf8')]));
const sets = { prova, gerados }, only = arg('ids')?.split(',');

if (import.meta.url === `file://${process.argv[1]}`) main();

function main() {
  const out = {};
  for (const [set, load] of Object.entries(sets)) {
    if (arg('so') && arg('so') !== set) continue;
    out[set] = {};
    const tempo = { passos: 0, motor: 0, rota: 0 };
    for (const [id, dsl] of Object.entries(load())) {
      if (only && !only.includes(id)) continue;
      const d = desenhar(dsl, { config: arg('modo') ? `router: { mode: ${arg('modo')} }` : '', live: arg('live') ? JSON.parse(arg('live')) : {} });
      out[set][id] = { ...medidas(d), passos: d.passos };
      for (const k in tempo) tempo[k] += d[k];
    }
    report(set, out[set], tempo);
  }
  if (arg('salvar')) writeFileSync(arg('salvar'), `${JSON.stringify(out, null, 1)}\n`);
}

function report(set, now, tempo) {
  const before = arg('contra') ? JSON.parse(readFileSync(arg('contra'), 'utf8'))[set] : now, c = comparar(before || now, now);
  const f = (v, name) => (MEDIDAS[name].media ? v.toFixed(2) : String(Math.round(v)));
  console.log(`\n${set}: ${c.cenas} cenas, ${tempo.passos} passos, ${(tempo.motor / tempo.passos).toFixed(2)} ms por passo, rota ${Math.round(tempo.rota)} ms`);
  for (const [name, l] of Object.entries(c.linhas)) {
    console.log(`  ${MEDIDAS[name].grupo.padEnd(7)}${name.padEnd(17)}${(arg('contra') ? `${f(l.antes, name)} → ` : '').padStart(9)}${f(l.depois, name).padStart(5)}${arg('contra') ? `   melhor em ${l.melhorou}, pior em ${l.piorou}` : ''}`);
  }
  if (arg('contra')) console.log(`  nota: cabo ${(100 * c.nota.cabo).toFixed(0)}%, leitor ${(100 * c.nota.leitor).toFixed(0)}% (bússola, não veredito)`);
}
