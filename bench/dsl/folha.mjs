// A suíte da DSL para olhar: uma página com cada cena desenhada, as camadas da depuração
// por cima (src/renderer/debug.js) e as regras que ela descumpre.
//
//   node bench/dsl/folha.mjs saida.html [--so um] [--regra "seta"] [--ids "par 3,par 22"] [--so-falhas]
//
// O desenho é o da geometria, sem o app nem navegador; o texto é medido por tabela.
import { writeFileSync } from 'node:fs';
import { installDOM } from '../../tests/dom-mock.js';
import { CONJUNTOS } from './conjuntos.mjs';
import { conferir } from './regras.mjs';
import { conflictMessage } from '../../src/layout/conflicts.js';
import { desenhar } from '../desenhar.mjs';
import { outline } from '../../src/shapes/outline.js';

installDOM();
const { DEBUG_LAYERS, debugMarks } = await import('../../src/renderer/debug.js');

const args = process.argv.slice(2), arg = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? null : args[i + 1]; };
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const n1 = (v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v);
const el = (tag, attrs, text) => `<${tag}${Object.entries(attrs).filter(([k, v]) => v !== undefined && v !== null && !k.startsWith('data-')).map(([k, v]) => ` ${k}="${esc(n1(v))}"`).join('')}>${text === undefined ? '' : esc(text)}</${tag}>`;

function desenho(d) {
  const nos = new Map(d.ir.nodes.map((n) => [n.id, n])), xs = [], ys = [];
  for (const { rect: r } of d.nodes) { xs.push(r.x, r.x + r.width); ys.push(r.y, r.y + r.height); }
  for (const e of d.edges) for (const p of e.points) if (Number.isFinite(p.x)) { xs.push(p.x); ys.push(p.y); }
  const m = 30, view = { x: Math.min(...xs) - m, y: Math.min(...ys) - m, width: Math.max(...xs) - Math.min(...xs) + 2 * m, height: Math.max(...ys) - Math.min(...ys) + 2 * m };
  const corpo = [...d.nodes].sort((a, b) => b.container - a.container).map((g) => {
    const n = nos.get(g.id), r = g.rect, k = g.scale, texto = (x, y, t, more) => el('text', { x, y, 'font-size': 13 * k, class: 'rotulo', ...more }, t);
    if (g.container) return el('rect', { ...r, rx: 6 * k, class: 'caixa' }) + texto(r.x + 8 * k, r.y + 16 * k, n.label);
    const o = outline(n.hasChildren ? 'rect' : n.shape, r.width, r.height, n.sides);
    const forma = o.kind === 'rect' ? el('rect', { ...r, rx: 6 * k, class: 'no' }) : o.kind === 'ellipse' ? el('ellipse', { cx: r.x + o.cx, cy: r.y + o.cy, rx: o.rx, ry: o.ry, class: 'no' }) : el('polygon', { points: o.points.map(([x, y]) => `${n1(r.x + x)},${n1(r.y + y)}`).join(' '), class: 'no' });
    return forma + texto(r.x + r.width / 2, r.y + r.height / 2 + 4 * k, `${n.collapsed ? '▸ ' : ''}${g.id}`, { 'text-anchor': 'middle' });
  });
  const linhas = d.edges.filter((g) => g.points.every((p) => Number.isFinite(p.x))).map((g) => {
    const e = d.ir.edges.find((x) => x.id === g.id), w = (e.thickness ?? 1.5) * g.scale, estilos = d.rotas.get(g.id).styles, p = g.points;
    const ponta = (at, list) => { const from = list.find((q) => Math.hypot(q.x - at.x, q.y - at.y) > w) || list[0], l = Math.hypot(at.x - from.x, at.y - from.y) || 1, u = [(at.x - from.x) / l, (at.y - from.y) / l], s = 7 * w; return el('polygon', { points: [[0, 0], [-1, 0.5], [-1, -0.5]].map(([a, b]) => `${n1(at.x + (u[0] * a - u[1] * b) * s)},${n1(at.y + (u[1] * a + u[0] * b) * s)}`).join(' '), class: 'seta' }); };
    return el('polyline', { points: p.map((q) => `${n1(q.x)},${n1(q.y)}`).join(' '), class: 'linha', 'stroke-width': w })
      + (estilos.end !== 'none' ? ponta(p.at(-1), [...p].reverse()) : '') + (estilos.start !== 'none' ? ponta(p[0], p) : '')
      + (g.text ? el('rect', { ...g.text, class: 'fundo' }) + el('text', { x: g.text.x + g.text.width / 2, y: g.text.y + g.text.height * 0.78, 'font-size': 11 * g.scale, 'text-anchor': 'middle', class: 'texto' }, e.label.replace(/\s+/g, ' ')) : '');
  });
  const cena = { ir: d.ir, layout: { positions: d.sessao.positions, containers: d.sessao.containers, scales: d.sessao.scales, routedEdges: d.rotas }, opts: d.config, session: d.sessao, visible: view };
  const camadas = Object.keys(DEBUG_LAYERS).map((id) => `<g class="d-${id}">${debugMarks(id, cena).map(({ tag, text, title, world, class: _, ...a }) => el(tag, { ...(tag === 'text' ? { 'font-size': 10 } : { fill: 'none' }), ...a, ...(world || tag === 'text' ? {} : { 'vector-effect': 'non-scaling-stroke' }) }, text)).join('')}</g>`);
  return `<svg viewBox="${[view.x, view.y, view.width, view.height].map(n1).join(' ')}">${corpo.join('')}${linhas.join('')}${camadas.join('')}</svg>`;
}

const ids = arg('ids')?.split(','), cenas = (arg('so') || 'um').split(',').flatMap((c) => CONJUNTOS[c]()).filter((s) => !ids || ids.includes(s.id));
const blocos = [];
for (const s of cenas) {
  const d = desenhar(s.dsl, s), falhas = conferir(d);
  if ((args.includes('--so-falhas') && !falhas.length) || (arg('regra') && !falhas.some((f) => f.regra.includes(arg('regra'))))) continue;
  const avisos = d.sessao.conflicts().map(conflictMessage);
  blocos.push(`<article class="${falhas.length ? 'falha' : ''}"><h2>${esc(s.id)}</h2>${desenho(d)}${falhas.map((f) => `<p class="regra">${esc(f.regra)}: ${esc(f.casos.slice(0, 3).join('; '))}</p>`).join('')}${avisos.length ? `<p class="aviso">avisa: ${esc(avisos[0])}${avisos.length > 1 ? ` (e mais ${avisos.length - 1})` : ''}</p>` : ''}<details><summary>descrição</summary><pre>${esc(s.dsl)}${s.config ? `\n# config\n${esc(s.config)}` : ''}${Object.values(s.vista).some((v) => v?.length) ? `\n# vista: ${esc(JSON.stringify(s.vista))}` : ''}</pre></details></article>`);
}
const camadas = Object.entries(DEBUG_LAYERS);
writeFileSync(args[0], `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Suíte da DSL</title><style>
body{margin:0;background:#0f172a;color:#e2e8f0;font:14px system-ui,sans-serif}header{position:sticky;top:0;z-index:1;background:#0f172a;border-bottom:1px solid #334155;padding:10px 16px;display:flex;gap:14px;flex-wrap:wrap;align-items:center}h1{font-size:16px;margin:0 auto 0 0}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,420px),1fr));gap:12px;padding:12px}article{border:1px solid #334155;border-radius:8px;padding:10px;min-width:0}article.falha{border-color:#ef4444}h2{font-size:13px;margin:0 0 6px}svg{display:block;width:100%;height:320px}
.caixa{fill:#ffffff0a;stroke:#64748b}.no{fill:#1e3a5f;stroke:#93c5fd}.rotulo{fill:#fff}.linha{fill:none;stroke:#cbd5e1}.seta{fill:#cbd5e1}.fundo{fill:#0f172a}.texto{fill:#cbd5e1}.regra{color:#f87171;margin:4px 0}.aviso{color:#fbbf24;margin:4px 0}pre{overflow:auto;font-size:11px}label{cursor:pointer}
${camadas.map(([id]) => `body:not(:has(#v-${id}:checked)) .d-${id}{display:none}`).join('')}body:has(#v-falhas:checked) article:not(.falha){display:none}</style>
<header><h1>Suíte da DSL: ${blocos.length} cenas, ${blocos.filter((b) => b.includes('class="falha"')).length} descumprem alguma regra</h1><label><input type="checkbox" id="v-falhas"> só as que falham</label>${camadas.map(([id, { label }]) => `<label><input type="checkbox" id="v-${id}"${id === 'conflitos' ? ' checked' : ''}> ${label}</label>`).join('')}</header><main>${blocos.join('')}</main></html>\n`);
console.log(`${args[0]}: ${blocos.length} cenas`);
