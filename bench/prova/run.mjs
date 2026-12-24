// Roda a prova (spec prova): desenha cada descrição da coleção no app, do
// zero, com a configuração padrão e o estilo ortogonal; guarda a imagem, barra
// o que é objetivo, mede o resto e conta o custo. O veredito é do autor, em
// placar.md.
//
//   node bench/prova/run.mjs [--only F1,E2] [--out pasta]
//
// Usa o Chromium do Playwright do projeto. Para um navegador já no ar:
//   --ws ws://host:porta/ --pw /caminho/playwright-core/index.mjs
// (o cliente precisa ser da mesma versão do servidor).
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';
import { differences, cost } from './descricao.mjs';
import { analyze } from './geometria.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const arg = (name, def = null) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? def : process.argv[i + 1]; };
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();

const WAIT = 25_000; // quanto se espera o desenho assentar

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };

// O app servido do disco, sem servidor: funciona também com navegador remoto.
async function serve(context) {
  await context.route('**/*', (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    const file = resolve(ROOT, `.${path === '/' ? '/index.html' : path}`);
    if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] || 'text/plain', body: readFileSync(file) });
  });
}

// Roda na página: a geometria desenhada, em unidades do diagrama.
async function readDrawing() {
  const { edgeScaleFn } = await import('/src/layout/scale-of.js');
  const ir = window.__currentIR__, layout = window.__currentLayout__;
  const world = document.querySelector('g.nodes').parentNode;
  const back = world.getScreenCTM().inverse();
  const toWorld = (x, y) => { const p = new DOMPoint(x, y).matrixTransform(back); return [p.x, p.y]; };
  const rectOf = (el) => { const b = el.getBoundingClientRect(); const [x, y] = toWorld(b.x, b.y), [X, Y] = toWorld(b.right, b.bottom); return { x, y, width: X - x, height: Y - y }; };
  const trace = (el, step) => {
    const m = back.multiply(el.getScreenCTM()), n = el.getTotalLength(), k = Math.hypot(m.a, m.b) || 1, out = [];
    const N = Math.max(1, Math.ceil((n * k) / step));
    for (let i = 0; i <= N; i++) { const p = el.getPointAtLength((n * i) / N).matrixTransform(m); out.push([p.x, p.y]); }
    return out;
  };
  const scaleOf = edgeScaleFn(ir, layout.scales), nodeScale = (id) => layout.scales?.get(id) ?? 1;
  const nodes = ir.nodes.map((n) => {
    const r = layout.positions.get(n.id) || layout.containers.get(n.id);
    const g = document.querySelector(`g.node[data-id="${CSS.escape(n.id)}"]`);
    const shape = g?.querySelector('.node-rect'), header = g?.querySelector('.container-header, .node-header');
    return {
      id: n.id, parent: n.parent || null, container: !!n.hasChildren, overlap: [...(n.overlap || [])],
      rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      poly: shape && shape.tagName !== 'rect' ? trace(shape, 3 * nodeScale(n.id)) : null,
      header: header ? rectOf(header) : null, drawn: !!g, scale: nodeScale(n.id),
    };
  });
  const edges = [], labels = [];
  for (const e of ir.edges) {
    const g = [...document.querySelectorAll('g.edge')].find((x) => x.dataset.id === e.id);
    const path = g && [...g.querySelectorAll('path')].find((p) => p.getAttribute('d') && !p.closest('mask'));
    edges.push({ id: e.id, source: e.source, target: e.target, points: path ? trace(path, 2 * scaleOf(e)) : [], heads: [e.startStyle !== 'none' && 'start', e.endStyle !== 'none' && 'end'].filter(Boolean), thickness: e.thickness ?? 1.5, scale: scaleOf(e) });
    const text = g?.querySelector('text.edge-label');
    if (e.label && text) labels.push({ edge: e.id, text: e.label.replace(/\s+/g, ' '), rect: rectOf(text) });
  }
  return { nodes, edges, labels, minScale: Math.min(1, ...nodes.map((n) => n.scale)) };
}

// Um contexto por diagrama: páginas do mesmo contexto dividem o localStorage, e
// duas ao mesmo tempo mediriam o mesmo desenho.
async function draw(browser, dsl, image) {
  const context = await browser.newContext({ viewport: { width: 1500, height: 1050 } });
  await serve(context);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('http://localhost:5179/index.html');
  await page.evaluate((d) => localStorage.setItem('tensegrams:dsl-v2', JSON.stringify({ dsl: d, routerId: 'orthogonal', ui: { editorState: 'collapsed' } })), dsl);
  await page.reload();
  const t0 = Date.now();
  // Não assentar é resultado do desenho, e não erro da prova: segue e registra.
  const settled = await page.waitForFunction(() => document.documentElement.dataset.layout === 'settled', null, { timeout: WAIT })
    .then(() => true, (e) => { if (e.name !== 'TimeoutError') throw e; return false; });
  const seconds = (Date.now() - t0) / 1000;
  await page.click('#fit');
  await page.waitForTimeout(700);
  await page.locator('svg#canvas').screenshot({ path: image });
  // O texto pequeno demais na tela some: conta-se quantos, e para medir ele volta.
  const hidden = await page.evaluate(() => [...document.querySelectorAll('g.node text, g.edge > text')]
    .filter((t) => t.textContent.trim() && !t.matches('.node-detail') && t.style.display !== 'none' && getComputedStyle(t).display === 'none').length);
  await page.addStyleTag({ content: '.lod-far > text, .lod-far .edge-label { display: inline !important; }' });
  const drawing = await page.evaluate(readDrawing);
  await context.close();
  return { ...drawing, errors, settled, seconds, hidden };
}

const only = arg('only')?.split(',');
const ids = readdirSync(join(HERE, 'diagramas')).filter((f) => f.endsWith('.yaml')).map((f) => f.slice(0, -5)).filter((id) => !only || only.includes(id)).sort();
const version = git('rev-parse', '--short', 'HEAD');
const dirty = git('status', '--porcelain', '--', 'src', 'style.css', 'index.html') !== '';
const out = resolve(arg('out', join(HERE, 'resultados', version)));
mkdirSync(out, { recursive: true });

const { chromium } = await import(arg('pw') ? pathToFileURL(resolve(arg('pw'))).href : '@playwright/test');
const browser = arg('ws') ? await chromium.connect(arg('ws')) : await chromium.launch();

const results = [];
async function one(id) {
  const dsl = readFileSync(join(HERE, 'diagramas', `${id}.yaml`), 'utf8');
  const original = JSON.parse(readFileSync(join(HERE, 'originais', `${id}.json`), 'utf8'));
  const parsed = parse(dsl), ir = buildIR(parsed);
  const wrong = [...differences(ir, original), ...ir.warnings.map((w) => `aviso: ${w.msg}`)];
  const d = await draw(browser, dsl, join(out, `${id}.png`));
  // O que foi desenhado é mesmo este diagrama?
  if (d.nodes.length !== ir.nodes.length || d.edges.length !== ir.edges.length) throw new Error(`${id}: a página desenhou outro diagrama`);
  const a = analyze(d);
  const missing = d.nodes.filter((n) => !n.drawn).map((n) => `nó não desenhado: ${n.id}`);
  results.push({
    id, familia: original.familia, titulo: original.titulo, versao: version + (dirty ? ' (com mudanças sem commit)' : ''),
    descricaoInfiel: wrong, barrado: [...(d.settled ? [] : [`não assentou em ${WAIT / 1000} s`]), ...d.errors.map((e) => `erro na página: ${e}`), ...missing, ...(d.hidden ? [`textos que não aparecem: ${d.hidden}`] : []), ...a.barrado],
    medidas: { ...a.medidas, textosEscondidos: d.hidden, menorEscala: Number(d.minScale.toPrecision(2)) }, custo: cost(parsed), segundos: Math.round(d.seconds * 10) / 10,
  });
}
// Dois por vez: o navegador é compartilhado com outros usos da máquina.
const queue = [...ids];
await Promise.all([0, 1].map(async () => { while (queue.length) await one(queue.shift()); }));
await browser.close();
results.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
writeFileSync(join(out, 'resultado.json'), `${JSON.stringify(results, null, 1)}\n`);
for (const r of results) {
  const m = r.medidas, c = r.custo;
  console.log(`${r.id}  ${r.segundos} s  ${r.descricaoInfiel.length ? 'DESCRIÇÃO INFIEL ' : ''}${r.barrado.length ? `barrado (${r.barrado.length})` : 'vai ao autor'}  comum ${m.trechoComum} tronco ${m.tronco} cruz ${m.cruzamentos} âng ${m.menorAngulo ?? '–'} atrás ${m.atrasDoProprioNo} riscados ${m.textosRiscados} escondidos ${m.textosEscondidos} escala ${m.menorEscala}  custo ${c.relacoes} relações, ${c.numeros} números`);
}
