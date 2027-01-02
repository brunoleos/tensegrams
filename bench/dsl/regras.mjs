// O que as specs prometem para qualquer cena, conferido na geometria do desenho. Cada
// regra devolve a lista do que a descumpre; vazia é o certo. `d` vem de desenhar().
//
// Medida aqui é fronteira, e não gosto: o que é só pior ou melhor fica em
// bench/prova/medidas.mjs.
import { analyze } from '../prova/geometria.mjs';
import { comRotas } from '../desenhar.mjs';
import { arrowOf, endLengths, endParams } from '../../src/dsl/endpoint-params.js';
import { LINE } from '../../src/dsl/line.js';
import { formOf, outline } from '../../src/shapes/outline.js';
import { perimeter } from '../../src/shapes/perimeter.js';
import { snapPoints } from '../../src/shapes/snap-points.js';
import { shareOverlap } from '../../src/layout/collision.js';
import { queryZone } from '../../src/layout/regions.js';
import { segmentHits } from '../../src/routing/search.js';

const MODOS = ['manhattan', 'straight', 'curved'];
const EPS = 0.6;           // menos que isto não se vê (uma borda fina vale 1)
const GRAU = Math.PI / 180;
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const centro = (r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const nome = (e) => `${e.source}–${e.target}${e.parallelKey ? ` (${e.parallelKey})` : ''}`;
const porId = (lista) => new Map(lista.map((x) => [x.id, x]));

function* paresDe(lista) { for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) yield [lista[i], lista[j]]; }

// Com licença para sobrepor, um nó pode ficar em cima da ponta de uma aresta, e a rota dela
// não tem como ser boa: as regras de rota só julgam as outras.
function julgaveis(d) {
  if (d.julgaveis) return d.julgaveis;
  const nos = porId(d.ir.nodes), dentro = (a, b) => { for (let n = nos.get(a.id); n; n = nos.get(n.parent)) if (n.id === b.id) return true; return false; };
  const juntos = new Set();
  for (const [a, b] of paresDe(d.nodes)) {
    const p = a.rect, q = b.rect;
    if (p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height && !dentro(a, b) && !dentro(b, a)) { juntos.add(a.id); juntos.add(b.id); }
  }
  const coberto = (id) => { for (let n = nos.get(id); n; n = nos.get(n.parent)) if (juntos.has(n.id)) return true; return false; };
  return (d.julgaveis = d.edges.filter((g) => !coberto(g.source) && !coberto(g.target) && g.points.every((p) => Number.isFinite(p.x))));
}

// As pontas de cada aresta, com o que a descrição e a config pedem delas.
function pontasDe(d) {
  if (d.pontas) return d.pontas;
  const nos = porId(d.ir.nodes), desenho = porId(d.nodes);
  d.pontas = julgaveis(d).flatMap((g) => {
    const e = d.ir.edges.find((x) => x.id === g.id), r = d.rotas.get(g.id), k = g.scale, arrow = arrowOf(e, d.config) * k;
    return ['start', 'end'].map((lado) => {
      const id = lado === 'start' ? e.source : e.target, outro = lado === 'start' ? e.target : e.source, n = nos.get(id), { rect, scale } = desenho.get(id);
      const form = formOf(n, d.config), forma = form.shape, p = endParams(d.config.endpoints, n.endpoints, e.ends[lado], lado), comp = endLengths(p, e, d.config, k);
      const linha = lado === 'start' ? r.points : [...r.points].reverse(), curva = r.curve && (lado === 'start' ? r.curve[0][0] : r.curve.at(-1)[1]);
      const per = perimeter(form, rect, d.config.node.round * scale);
      let dentro = false;
      for (let x = nos.get(outro); x && !dentro; x = nos.get(x.parent)) dentro = x.parent === id;
      const t = dentro && desenho.get(id).title, pousa = linha[0];
      return {
        e, g, r, id, outro, lado, k, arrow, escala: Math.min(1, scale), per, rect, forma, dentro, em: t ? naBorda(t, rect, pousa) : pousa, linha, para: curva || linha.find((q) => dist(q, linha[0]) > 1e-6) || linha[0],
        contatos: snapPoints(per, form, rect, p.snap), angle: p.angle, spacing: comp.spacing, stub: comp.stub, style: p.style, corpo: comp.body,
        nome: `${nome(e)}, ${lado === 'start' ? 'início' : 'fim'} em ${id}`,
      };
    });
  });
  return d.pontas;
}
// Uma ponta por dentro pode parar no título: o ponto da borda que ela alcançaria sem ele.
function naBorda(t, rect, p) {
  const embaixo = Math.abs(p.y - t.y - t.height) < EPS && p.x < t.x + t.width + EPS, aoLado = Math.abs(p.x - t.x - t.width) < EPS && p.y < t.y + t.height + EPS;
  return embaixo || aoLado ? { x: aoLado ? rect.x : p.x, y: embaixo ? rect.y : p.y } : p;
}
// O contorno perto de um ponto: a distância até ele e as normais que valem ali.
function noContorno({ per, em, escala }) {
  const s = per.nearest(em), aqui = per.at(s), quina = per.corners.find((c) => dist(c, em) < EPS * escala);
  return { s, longe: quina ? dist(quina, em) : dist(aqui, em), n: quina || aqui };
}
const angulo = (v, n) => Math.acos(Math.max(-1, Math.min(1, (v.x * n.nx + v.y * n.ny) / (Math.hypot(v.x, v.y) || 1)))) / GRAU;

// O corpo de uma ponta: o canto, as duas direções e os dois tamanhos. E se dois deles se
// encontram, ou se um trecho de linha passa por dentro de um.
function corpoDe(p) {
  const l = dist(p.linha[0], p.para) || 1, u = { x: (p.para.x - p.linha[0].x) / l, y: (p.para.y - p.linha[0].y) / l }, v = { x: -u.y, y: u.x };
  return { o: p.linha[0], u, v, long: p.corpo.long, meia: p.corpo.wide / 2 };
}
const visto = (q, { o, u, v }) => [(q.x - o.x) * u.x + (q.y - o.y) * u.y, (q.x - o.x) * v.x + (q.y - o.y) * v.y];
function passaPor(a, b, c, sobra) {
  const [p, q] = [visto(a, c), visto(b, c)];
  let t0 = 0, t1 = 1;
  for (const [i, lo, hi] of [[0, sobra, c.long - sobra], [1, sobra - c.meia, c.meia - sobra]]) {
    const de = p[i], vai = q[i] - p[i];
    if (Math.abs(vai) < 1e-9) { if (de <= lo || de >= hi) return false; continue; }
    t0 = Math.max(t0, Math.min((lo - de) / vai, (hi - de) / vai)); t1 = Math.min(t1, Math.max((lo - de) / vai, (hi - de) / vai));
  }
  return t1 - t0 > 1e-6;
}
const cantos = ({ o, u, v, long, meia }) => [[0, -meia], [long, -meia], [long, meia], [0, meia]].map(([a, b]) => ({ x: o.x + u.x * a + v.x * b, y: o.y + u.y * a + v.y * b }));
const seEncontram = (a, b) => [[a, b], [b, a]].some(([p, q]) => passaPor(p.o, { x: p.o.x + p.u.x * p.long, y: p.o.y + p.u.y * p.long }, q, EPS) || cantos(p).some((c, i, l) => passaPor(c, l[(i + 1) % 4], q, EPS)));

// O que as máquinas da prova barram, com a geometria daqui.
function barrado(d) {
  if (d.barrado) return d.barrado;
  const nos = porId(d.ir.nodes), pts = (ps) => ps.map((p) => [p.x, p.y]);
  const nodes = d.nodes.map((n) => {
    const x = nos.get(n.id), o = n.container ? null : outline(formOf(x, d.config), n.rect.width, n.rect.height);
    const poly = !o || o.kind === 'rect' ? null : (o.points || Array.from({ length: 48 }, (_, i) => [o.cx + o.rx * Math.cos((i * Math.PI) / 24), o.cy + o.ry * Math.sin((i * Math.PI) / 24)])).map(([a, b]) => [n.rect.x + a, n.rect.y + b]);
    return { ...n, poly, header: n.title, overlap: [...(x.overlap || [])] };
  });
  const edges = julgaveis(d).map((g) => {
    const e = d.ir.edges.find((x) => x.id === g.id), estilos = d.rotas.get(g.id).styles;
    return { ...g, points: pts(g.points), heads: ['start', 'end'].filter((l) => estilos[l] !== 'none'), thickness: e.thickness ?? d.config.edge.thickness };
  });
  const labels = julgaveis(d).filter((g) => g.text).map((g) => ({ edge: g.id, text: d.ir.edges.find((e) => e.id === g.id).label, rect: g.text }));
  return (d.barrado = analyze({ nodes, edges, labels }).barrado);
}
// Com a separação desligada, ninguém promete lugar a ninguém.
const separa = (d) => d.config.live.collision && d.config.live.collisionK > 0;
const barradoComo = (d, tipo) => barrado(d).filter((m) => m.startsWith(tipo)).map((m) => m.slice(tipo.length + 2));

// O container da região, na vista: de dentro de um container, ele é a raiz.
const casa = (d, r) => (r.parent == null ? (d.vista.entrar ? undefined : null) : r.parent === d.vista.entrar ? null : r.parent);
// Há onde a região se apoiar? Com a âncora escondida, ela não age.
function apoiada(d, r) {
  const a = r.anchor, ha = (ok) => d.ir.nodes.some((n) => (n.parent ?? null) === casa(d, r) && ok(n));
  if (a.region) return apoiada(d, d.ir.regions.get(a.region));
  if (a.node) return a.node === r.parent || ha((n) => n.id === a.node);
  return a.layer ? ha((n) => n.layers.includes(a.layer)) : alvosDe(d, r).length > 0;
}
// Os nós que uma região prende ou empurra: os que a citam e os que `targets` alcança.
function alvosDe(d, r) {
  return d.ir.nodes.filter((n) => (n.parent ?? null) === casa(d, r) && n.id !== r.anchor.node
    && (n.regions.includes(r.name) || r.targets === 'all' || (r.targets?.layers || []).some((l) => n.layers.includes(l))));
}
const regioesDe = (d) => (d.regioes ??= d.sessao.inspect().regions);
const conflitos = (d) => (d.conflitos ??= d.sessao.conflicts());

export const REGRAS = {
  'sem aviso': { spec: 'descricao', confere: (d) => d.avisos.map((w) => w.msg) },
  'o diagrama para sozinho': { spec: 'posicionamento', confere: (d) => (d.assentou ? [] : [`${d.passos} passos sem parar`]) },
  'toda coordenada é um número': {
    spec: 'arestas', rota: true,
    confere: (d) => [...d.nodes.filter((n) => !Object.values(n.rect).every(Number.isFinite)).map((n) => n.id), ...d.edges.filter((g) => !g.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).map((g) => `a rota de ${nome(g)}`)],
  },
  'a cena não foge': {
    spec: 'regioes',
    confere(d) {
      const regioes = [...d.ir.regions.values()].map(({ zone: z }) => Math.max(...[z.x, z.y, z.ax, z.ay, z.bx, z.by, z.r, z.r1, z.w, z.h, ...(z.points || []).flat()].filter(Number.isFinite).map(Math.abs)));
      const cabe = 3 * (d.nodes.reduce((s, n) => s + Math.max(n.rect.width, n.rect.height) + 4 * LINE, 0) + regioes.reduce((a, b) => a + b, 0));
      const xs = d.nodes.flatMap(({ rect: r }) => [r.x, r.x + r.width]), ys = d.nodes.flatMap(({ rect: r }) => [r.y, r.y + r.height]);
      const lado = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      return lado <= cabe ? [] : [`${Math.round(lado / LINE)} linhas de lado`];
    },
  },
  'nós não se sobrepõem': { spec: 'sobreposicao', confere: (d) => (separa(d) ? barradoComo(d, 'nó sobre nó') : []) },
  'membro dentro do container': {
    spec: 'containers',
    confere(d) {
      const caixas = porId(d.nodes.filter((n) => n.container));
      return d.nodes.filter((n) => {
        const c = caixas.get(n.parent), r = n.rect, e = EPS * n.scale;
        return c && (r.x < c.rect.x - e || r.y < c.title.y + c.title.height - e || r.x + r.width > c.rect.x + c.rect.width + e || r.y + r.height > c.rect.y + c.rect.height + e);
      }).map((n) => `${n.id} sai de ${n.parent}`);
    },
  },
  'container automático não reduz o conteúdo': {
    spec: 'containers',
    confere: (d) => d.nodes.filter((n) => {
      for (let p = d.ir.nodes.find((x) => x.id === n.parent); p; p = d.ir.nodes.find((x) => x.id === p.parent)) if (!p.fromContent?.width || !p.fromContent?.height) return false;
      return Math.abs(n.scale - 1) > 1e-6;
    }).map((n) => `${n.id} na escala ${n.scale.toFixed(2)}`),
  },
  'o tamanho declarado vale': {
    spec: 'medidas',
    confere: (d) => d.ir.nodes.flatMap((n) => {
      const g = d.nodes.find((x) => x.id === n.id), livre = { ...(!n.collapsed && n.fromContent) }, cresceu = (k) => !!n.auto?.[k] && g.rect[k] > n[k] * g.scale;
      return [['width', 'largura'], ['height', 'altura']].filter(([k]) => !livre[k] && !cresceu(k) && Math.abs(g.rect[k] - n[k] * g.scale) > EPS).map(([k, x]) => `${n.id}: ${x} ${Math.round(g.rect[k])}, e não ${Math.round(n[k] * g.scale)}`);
    }),
  },
  'região rígida cumprida ou avisada': {
    spec: 'regioes',
    confere(d) {
      return regioesDe(d).flatMap((desenhada) => {
        const r = d.ir.regions.get(desenhada.name), k = desenhada.scale;
        if (!r || r.k !== 'rigid') return [];
        return alvosDe(d, r).filter((n) => {
          const c = centro(d.nodes.find((g) => g.id === n.id).rect), q = queryZone(desenhada.zone, c.x, c.y);
          const ok = r.effect === 'repel' ? !q.inside && q.d >= (r.reach - d.config.rules.tolerance) * k - EPS : q.inside || q.d <= d.config.rules.tolerance * k + EPS;
          return !ok && !conflitos(d).some((x) => x.kind === 'rigid' && x.node === n.id && x.broken.includes(r.name));
        }).map((n) => `${n.id} fora de ${r.name}, sem aviso`);
      });
    },
  },
  'a região só age no seu container': {
    spec: 'regioes',
    confere: (d) => regioesDe(d).filter((r) => { const c = casa(d, d.ir.regions.get(r.name)); return c === undefined || (c !== null && !d.ir.nodes.some((n) => n.id === c)); }).map((r) => `${r.name} age fora do container dela`),
  },
  'ordem cumprida ou avisada': {
    spec: 'regioes',
    confere: (d) => [...d.ir.regions.values()].filter((r) => r.order && apoiada(d, r)).flatMap((r) => {
      const [p, s] = r.order === 'x' ? ['x', 'width'] : ['y', 'height'], fila = alvosDe(d, r).filter((n) => n.order !== null).sort((a, b) => a.order - b.order).map((n) => ({ ...n, rect: d.nodes.find((g) => g.id === n.id).rect }));
      return fila.slice(1).filter((n, i) => fila[i].order !== n.order && fila[i].rect[p] + fila[i].rect[s] > n.rect[p] + EPS && !conflitos(d).some((c) => c.kind === 'order' && c.region === r.name)).map((n) => `${n.id} não vem depois do anterior em ${r.order}`);
    }),
  },
  'toda ligação à vista é desenhada': {
    spec: 'visoes',
    confere(d) {
      // Para onde vai cada ponta, pelas specs: um membro recolhido dá no container;
      // um escondido, no ancestral visível, se a aresta for `promote`.
      const nos = porId(d.lida.nodes), fora = new Set(d.vista.esconder), fechados = new Set(d.vista.recolher), entrar = d.vista.entrar;
      const some = (n) => (n.layers.length ? n.layers.every((l) => fora.has(l)) : fora.has('__untagged__'));
      const noFoco = (id) => { if (!entrar) return true; for (let n = nos.get(nos.get(id).parent); n; n = nos.get(n.parent)) if (n.id === entrar) return true; return false; };
      const achar = (id, promote) => {
        let n = nos.get(id);
        while (n && some(n)) { if (!promote) return null; n = nos.get(n.parent); }
        if (!n) return null;
        let alto = n.id;
        for (let p = nos.get(n.parent); p; p = nos.get(p.parent)) if (fechados.has(p.id) && !some(p)) alto = p.id;
        return alto;
      };
      const out = [];
      for (const e of d.lida.edges) {
        if (!noFoco(e.source) || !noFoco(e.target)) continue;
        const a = achar(e.source, e.onHidden === 'promote'), b = achar(e.target, e.onHidden === 'promote'), laco = e.source === e.target;
        const camada = e.layers.length && e.layers.every((l) => fora.has(l)), deve = a && b && (a !== b || (laco && a === e.source)) && !camada, g = d.edges.find((x) => x.id === e.id);
        if (deve && !g) out.push(`${nome(e)} sumiu`);
        else if (!deve && g) out.push(`${nome(e)} devia estar escondida`);
        else if (g && (g.source !== a || g.target !== b)) out.push(`${nome(e)} liga ${nome(g)}, e não ${a}–${b}`);
      }
      return out;
    },
  },
  'a ponta toca o contorno': { spec: 'pontas-de-aresta', rota: true, confere: (d) => pontasDe(d).filter((p) => noContorno(p).longe > EPS * Math.max(p.k, 1e-6)).map((p) => `${p.nome}: a ${noContorno(p).longe.toFixed(1)}`) },
  'a ponta usa um contato da forma': {
    spec: 'pontas-de-aresta', rota: true,
    confere(d) {
      const noNo = new Map();
      for (const p of pontasDe(d)) noNo.set(p.id, (noNo.get(p.id) || 0) + 1);
      return pontasDe(d).filter((p) => {
        if (!p.contatos) return false; // any
        // o que a ponta pode deslizar para poupar uma dobra, mais a fila
        const s = p.per.nearest(p.em), folga = d.config.cost.turn * p.k + noNo.get(p.id) * Math.max(p.spacing, 0) + EPS;
        return !p.contatos.some((c) => (c.vertex ? dist(c, p.em) <= EPS : (p.per.ellipse || p.per.sideAt(s) === c.side || Math.min(...p.per.corners.map((q) => dist(q, p.em))) < EPS) && Math.min(Math.abs(c.s - s), p.per.length - Math.abs(c.s - s)) <= folga));
      }).map((p) => p.nome);
    },
  },
  'a ponta chega no ângulo pedido': {
    spec: 'pontas-de-aresta', rota: true,
    confere: (d) => pontasDe(d).map((p) => {
      const { n } = noContorno(p), v = { x: p.para.x - p.em.x, y: p.para.y - p.em.y }, a = angulo(v, p.dentro ? { nx: -n.nx, ny: -n.ny } : n);
      // o desvio que não chega a uma unidade na outra ponta do trecho não se vê
      return p.angle < 90 && a > p.angle + 1.5 && Math.hypot(v.x, v.y) * Math.sin((a - p.angle) * GRAU) > EPS * p.k ? `${p.nome}: ${Math.round(a)} graus, e não até ${p.angle}` : null;
    }).filter(Boolean),
  },
  'a seta tem linha reta atrás': {
    spec: 'pontas-de-aresta', rota: true,
    // Só onde os dois tocos cabem com sobra entre os nós e o texto.
    confere: (d) => pontasDe(d).filter((p) => {
      const o = d.nodes.find((n) => n.id === p.outro).rect, r = p.rect, vao = Math.max(o.x - r.x - r.width, r.x - o.x - o.width, o.y - r.y - r.height, r.y - o.y - o.height);
      if (p.r.curve || p.r.styles[p.lado] === 'none' || p.dentro || p.stub < p.arrow || vao < 4 * p.stub + (p.g.text ? 2 * p.g.text.width : 0) || p.id === p.outro) return false;
      const raios = p.lado === 'start' ? p.r.radii : [...p.r.radii].reverse(), [a, b, c] = p.linha, giro = c ? Math.PI - Math.abs(Math.atan2((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y))) : 0;
      const arco = c ? (raios[0] || 0) * Math.tan((Math.PI - giro) / 2) : 0;
      // a dobra pode encostar no corpo da ponta, e não entrar nele
      return dist(a, b) - arco < p.corpo.long - EPS;
    }).map((p) => p.nome),
  },
  'cada ponta no seu lugar': {
    spec: 'pontas-de-aresta', rota: true,
    confere: (d) => [...paresDe(pontasDe(d))].filter(([a, b]) => a.id === b.id && a.e.id !== b.e.id && a.dentro === b.dentro && a.spacing > 0 && b.spacing > 0 && dist(a.em, b.em) < EPS * a.k
      // num vértice, dividir é certo quando eles acabam; com «qualquer lugar», não há outro
      && a.contatos && b.contatos && !(a.contatos.some((c) => c.vertex && dist(c, a.em) < EPS * a.k) && pontasDe(d).filter((p) => p.id === a.id).length > a.contatos.length)).map(([a, b]) => `${a.nome} e ${nome(b.e)} no mesmo ponto`),
  },
  'cada modo dobra do seu jeito': {
    spec: 'arestas', rota: true,
    confere: (d) => julgaveis(d).flatMap((g) => {
      const e = d.ir.edges.find((x) => x.id === g.id), r = d.rotas.get(g.id), modo = e.mode ?? d.config.router.mode;
      if ((modo === 'curved') !== !!r.curve) return [`${nome(e)}: ${r.curve ? 'curva' : 'sem curva'} em ${modo}`];
      const meio = r.points.slice(1, -1);
      return modo === 'manhattan' && meio.slice(1).some((q, i) => Math.min(Math.abs(q.x - meio[i].x), Math.abs(q.y - meio[i].y)) > 0.05) ? [`${nome(e)}: trecho inclinado em manhattan`] : [];
    }),
  },
  'a linha não volta sobre si': {
    spec: 'desvio-de-nos', rota: true,
    confere: (d) => julgaveis(d).filter((g) => {
      const p = d.rotas.get(g.id).points.filter((q, i, l) => i === 0 || dist(q, l[i - 1]) > 1e-6);
      return p.slice(2).some((q, i) => { const [a, b] = [p[i], p[i + 1]], u = { x: b.x - a.x, y: b.y - a.y }, v = { x: q.x - b.x, y: q.y - b.y }; return (u.x * v.x + u.y * v.y) / Math.hypot(u.x, u.y) / Math.hypot(v.x, v.y) < -0.999; });
    }).map(nome),
  },
  'a aresta desvia de nó alheio': {
    spec: 'desvio-de-nos', rota: true,
    confere(d) {
      if (!d.config.collision.avoidNodes) return [];
      // com a separação desligada, a linha pode ter de passar por um texto que ficou sob um nó
      const preso = (e) => !separa(d) && d.sessao.labels.has(e.id);
      const livre = new Set(d.ir.edges.flatMap((e) => d.ir.nodes.filter((n) => preso(e) || shareOverlap(e.overlap, n.overlap)).map((n) => `${e.source} – ${e.target} sobre ${n.id}`)));
      return barradoComo(d, 'aresta sobre nó').filter((m) => !livre.has(m));
    },
  },
  'ninguém cruza um título': {
    spec: 'desvio-de-nos', rota: true,
    confere(d) {
      if (!d.config.collision.avoidNodes) return [];
      const nos = porId(d.ir.nodes);
      return julgaveis(d).flatMap((g) => d.nodes.filter((n) => n.title && !shareOverlap(d.ir.edges.find((e) => e.id === g.id).overlap, nos.get(n.id).overlap) && g.points.slice(1).some((q, i) => {
        // no canto arredondado, o contato fica um fio para dentro da caixa
        const p = g.points[i], t = n.title, e = Math.max(EPS, d.config.node.round * 0.42 + 0.1) * n.scale, passos = Math.max(1, Math.ceil(dist(p, q) / (2 * n.scale)));
        for (let j = 0; j <= passos; j++) { const x = p.x + ((q.x - p.x) * j) / passos, y = p.y + ((q.y - p.y) * j) / passos; if (x > t.x + e && x < t.x + t.width - e && y > t.y + e && y < t.y + t.height - e) return true; }
        return false;
      })).map((n) => `${nome(g)} sobre o título de ${n.id}`));
    },
  },
  'a seta fica à vista': {
    spec: 'pontas-de-aresta', rota: true,
    // a mais de 60 graus da perpendicular, a base da seta entra no nó: quem aceita
    // esse ângulo aceita isso
    confere(d) {
      const rente = new Set(pontasDe(d).filter((p) => p.angle > 60).map((p) => `${p.e.source} – ${p.e.target} sob ${p.id}`));
      // quem pode passar sobre o nó, por camada de sobreposição, pode deixar a seta embaixo dele
      const livre = new Set(d.ir.edges.flatMap((e) => d.ir.nodes.filter((n) => shareOverlap(e.overlap, n.overlap)).map((n) => `${e.source} – ${e.target} sob ${n.id}`)));
      return barradoComo(d, 'seta escondida').filter((m) => !rente.has(m) && !livre.has(m));
    },
  },
  'ninguém cobre o corpo da ponta': {
    spec: 'pontas-de-aresta', rota: true,
    // com `angle`, a direção muda com o modo, e o espaço é o da rota de medida
    confere(d) {
      if (!separa(d)) return [];
      const nos = porId(d.ir.nodes), tem = (id, c) => { for (let n = nos.get(nos.get(id).parent); n; n = nos.get(n.parent)) if (n.id === c) return true; return false; };
      const sobre = (r, q) => q.x > r.x && q.x < r.x + r.width && q.y > r.y && q.y < r.y + r.height;
      const linhagem = (id) => { const out = []; for (let n = nos.get(id); n; n = nos.get(n.parent)) out.push(n); return out; };
      const podem = (p, id) => shareOverlap(p.e.overlap, nos.get(id).overlap) || linhagem(p.id).some((a) => linhagem(id).some((b) => a !== b && shareOverlap(a.overlap, b.overlap)));
      // num container reduzido, a aresta que vem de fora é maior que o conteúdo, e não pede espaço nele
      return pontasDe(d).filter((p) => p.angle === 0 && p.corpo.wide > 0 && p.k <= d.nodes.find((n) => n.id === p.id).scale + 1e-6).flatMap((p) => {
        const l = dist(p.linha[0], p.para) || 1, u = { x: (p.para.x - p.linha[0].x) / l, y: (p.para.y - p.linha[0].y) / l }, falta = d.config.rules.tolerance * p.k + EPS, pontos = [];
        for (let i = 0; i <= 8; i++) for (let j = -4; j <= 4; j++) { const t = falta + (i / 8) * (p.corpo.long - 2 * falta), w = (j / 4) * (p.corpo.wide / 2 - falta); if (p.corpo.long > 2 * falta && p.corpo.wide > 2 * falta) pontos.push({ x: p.linha[0].x + u.x * t - u.y * w, y: p.linha[0].y + u.y * t + u.x * w }); }
        const quem = d.nodes.filter((n) => {
          if (n.id === p.id || podem(p, n.id)) return false;
          if (tem(p.id, n.id)) return pontos.some((q) => !sobre(n.rect, q) || (n.title && sobre(n.title, q)));
          return tem(n.id, p.id) === p.dentro && pontos.some((q) => sobre(n.rect, q));
        }).map((n) => n.id);
        const textos = julgaveis(d).filter((g) => g.text && !(g.source === g.target && g.source === p.id) && pontos.some((q) => sobre(g.text, q))).map((g) => `«${d.ir.edges.find((e) => e.id === g.id).label}»`);
        return [...quem, ...textos].map((x) => `${p.nome}: sob ${x}`);
      });
    },
  },
  'a linha não passa sobre a ponta alheia': {
    spec: 'pontas-de-aresta', rota: true,
    // Num lado sem lugar para todas, ou num vértice dividido, os corpos entram um no outro: a
    // linha de uma ponta passa pelo corpo da vizinha. O laço não desvia: para ele
    // abre-se espaço, com a tolerância das regras.
    confere(d) {
      if (!separa(d) || !d.config.collision.avoidNodes) return [];
      const pontas = pontasDe(d).filter((p) => p.corpo.long > 2 * EPS && p.corpo.wide > 2 * EPS).map((p) => ({ ...p, caixa: corpoDe(p) }));
      return julgaveis(d).flatMap((g) => {
        const e = d.ir.edges.find((x) => x.id === g.id), minhas = pontas.filter((p) => p.g === g), sobra = EPS + d.config.view.seen + (e.source === e.target ? d.config.rules.tolerance : 0);
        return pontas.filter((p) => p.g !== g && !shareOverlap(e.overlap, p.e.overlap) && !minhas.some((m) => m.id === p.id && seEncontram(m.caixa, p.caixa)) && g.points.slice(1).some((q, i) => passaPor(g.points[i], q, p.caixa, sobra * p.k)))
          .map((p) => `${nome(e)} sobre a ponta de ${p.nome}`);
      });
    },
  },
  'um trecho não corre em cima de outro': {
    spec: 'arestas', rota: true,
    // Só em `manhattan`. Duas pontas do mesmo nó que dividem um contato seguem juntas.
    confere(d) {
      if (!separa(d)) return [];
      const minimo = d.config.lanes.together, trechos = julgaveis(d).filter((g) => (d.ir.edges.find((e) => e.id === g.id).mode ?? d.config.router.mode) === 'manhattan' && pontasDe(d).some((p) => p.g === g && p.spacing > 0)).flatMap((g) => g.points.slice(1).flatMap((q, i) => {
        const p = g.points[i], c = Math.abs(p.y - q.y) < EPS ? 'y' : Math.abs(p.x - q.x) < EPS ? 'x' : null, t = c === 'y' ? 'x' : 'y', e = d.ir.edges.find((x) => x.id === g.id);
        return c ? [{ g, e, c, at: (p[c] + q[c]) / 2, de: Math.min(p[t], q[t]), ate: Math.max(p[t], q[t]), tinta: (e.thickness ?? d.config.edge.thickness) * g.scale, no: i === 0 ? g.source : i === g.points.length - 2 ? g.target : null }] : [];
      }));
      return [...paresDe(trechos)].filter(([a, b]) => a.g !== b.g && a.c === b.c && !(a.no && a.no === b.no) && Math.min(a.ate, b.ate) - Math.max(a.de, b.de) > (minimo + EPS) * Math.min(a.g.scale, b.g.scale) && Math.abs(a.at - b.at) < (a.tinta + b.tinta) / 2)
        .map(([a, b]) => `${nome(a.e)} em cima de ${nome(b.e)}`);
    },
  },
  'a dobra é arredondada': {
    spec: 'arestas', rota: true,
    // Um degrau menor que a espessura não se vê; e um toco que não passa do corpo da ponta foi pedido assim.
    confere: (d) => (!separa(d) ? [] : julgaveis(d).flatMap((g) => {
      const e = d.ir.edges.find((x) => x.id === g.id), ro = d.rotas.get(g.id), k = g.scale, pede = (e.radius ?? d.config.router.radius) * k, tinta = (e.thickness ?? d.config.edge.thickness) * k, P = ro.points;
      const curto = pontasDe(d).filter((p) => p.g === g).some((p) => p.stub < p.corpo.long + Math.min(pede, k));
      return pede < k || curto ? [] : (ro.radii || []).flatMap((x, i) => (x < EPS && Math.min(dist(P[i], P[i + 1]), dist(P[i + 1], P[i + 2])) > tinta ? [`${nome(e)}: dobra ${i + 1} em bico`] : []));
    })),
  },
  'o texto fica à vista': { spec: 'sobreposicao', rota: true, confere: (d) => (separa(d) ? barradoComo(d, 'texto encoberto') : []) },
  'o texto não cobre a própria seta': {
    spec: 'arestas', rota: true,
    confere: (d) => pontasDe(d).filter((p) => p.g.text && p.style !== 'none').filter((p) => {
      const l = dist(p.em, p.para) || 1, r = p.g.text, meio = { x: p.em.x + ((p.para.x - p.em.x) * p.arrow) / 2 / l, y: p.em.y + ((p.para.y - p.em.y) * p.arrow) / 2 / l };
      return meio.x > r.x && meio.x < r.x + r.width && meio.y > r.y && meio.y < r.y + r.height;
    }).map((p) => p.nome),
  },
  'o texto não cobre a seta de outra aresta': {
    spec: 'arestas', rota: true,
    // uma beirada não conta: mais de um décimo da seta, medido em pontos dela
    confere: (d) => pontasDe(d).filter((p) => p.style !== 'none').flatMap((p) => {
      const l = dist(p.em, p.para) || 1, u = { x: (p.para.x - p.em.x) / l, y: (p.para.y - p.em.y) / l }, pontos = [];
      for (let i = 1; i <= 9; i++) for (let j = -i; j <= i; j++) { const t = i * 0.1 * p.arrow, w = (j / 18) * p.arrow; pontos.push({ x: p.em.x + u.x * t - u.y * w, y: p.em.y + u.y * t + u.x * w }); }
      return julgaveis(d).filter((g) => g.text && g.id !== p.e.id && pontos.filter((q) => q.x > g.text.x && q.x < g.text.x + g.text.width && q.y > g.text.y && q.y < g.text.y + g.text.height).length > pontos.length / 10)
        .map((g) => `«${d.ir.edges.find((e) => e.id === g.id).label}» (${nome(g)}) sobre a seta de ${nome(p.e)} em ${p.id}`);
    }),
  },
  'o texto fica na sua linha': {
    spec: 'arestas', rota: true,
    confere: (d) => julgaveis(d).filter((g) => g.text && !g.points.slice(1).some((q, i) => segmentHits(g.points[i], q, { x: g.text.x - EPS, y: g.text.y - EPS, width: g.text.width + 2 * EPS, height: g.text.height + 2 * EPS }))).map(nome),
  },
  'o texto tem um lugar só': {
    spec: 'arestas', rota: true,
    confere: (d) => (!separa(d) ? [] : julgaveis(d).filter((g) => g.text).flatMap((g) => {
      const corpo = d.sessao.labels.get(g.id);
      if (d.rotas.get(g.id).homeless !== undefined) return [`${nome(g)}: sem lugar`];
      return corpo && dist(centro(corpo), centro(g.text)) > EPS ? [`${nome(g)}: a ${dist(centro(corpo), centro(g.text)).toFixed(1)} do colisor`] : [];
    })),
  },
  'o texto respeita os containers': {
    spec: 'sobreposicao', rota: true,
    confere(d) {
      const nos = porId(d.ir.nodes), tem = (id, c) => { for (let n = nos.get(id); n; n = nos.get(n.parent)) if (n.id === c) return true; return false; };
      const fora = (a, b) => a.x >= b.x + b.width - EPS || b.x >= a.x + a.width - EPS || a.y >= b.y + b.height - EPS || b.y >= a.y + a.height - EPS;
      const dentro = (a, b) => a.x >= b.x - EPS && a.y >= b.y - EPS && a.x + a.width <= b.x + b.width + EPS && a.y + a.height <= b.y + b.height + EPS;
      return !separa(d) ? [] : julgaveis(d).filter((g) => g.text && g.source !== g.target).flatMap((g) => d.nodes.filter((n) => n.container).filter((n) => {
        const pontas = [g.source, g.target].filter((id) => tem(id, n.id)).length;
        if (pontas === 2) return !dentro(g.text, n.rect);
        return !fora(g.text, n.rect) && !(pontas && d.config.text.enter && dentro(g.text, n.rect));
      }).map((n) => `${nome(g)} em ${n.id}`));
    },
  },
  'a linha não corre sobre a parede': {
    spec: 'desvio-de-nos', rota: true,
    // com `spacing: 0`, as linhas podem ficar umas sobre as outras, e sobre a parede
    confere: (d) => julgaveis(d).filter((g) => (d.ir.edges.find((e) => e.id === g.id).mode ?? d.config.router.mode) === 'manhattan' && g.source !== g.target && pontasDe(d).some((p) => p.g === g && p.spacing > 0)).flatMap((g) => d.nodes.filter((n) => n.container).filter(({ rect: r }) => g.points.slice(2, -1).some((q, i) => {
      // junto de um toco inclinado o trecho não anda: a ponta mudaria de ângulo
      const p = g.points[i + 1], reto = (v, w) => Math.min(Math.abs(v.x - w.x), Math.abs(v.y - w.y)) < 0.05;
      if (!reto(g.points[i], p) || !reto(q, g.points[i + 3])) return false;
      const junto = (c, t, at, de, ate) => Math.abs(p[c] - at) < EPS && Math.abs(q[c] - at) < EPS && Math.min(Math.max(p[t], q[t]), ate) - Math.max(Math.min(p[t], q[t]), de) > d.config.lanes.together;
      return [r.x, r.x + r.width].some((x) => junto('x', 'y', x, r.y, r.y + r.height)) || [r.y, r.y + r.height].some((y) => junto('y', 'x', y, r.x, r.x + r.width));
    })).map((n) => `${nome(g)} na parede de ${n.id}`)),
  },
  'o modo não muda a ponta': {
    spec: 'arestas',
    confere(d) {
      const ok = new Set(julgaveis(d).map((g) => g.id)), de = (modo) => comRotas(d, modo).edges.filter((g) => ok.has(g.id)).filter((g) => g.source !== g.target).map((g) => [g, d.ir.edges.find((e) => e.id === g.id)]).filter(([, e]) => !e.mode);
      const [base, ...outros] = MODOS.map(de);
      return outros.flatMap((l, m) => l.filter(([g], i) => { const o = base[i][0].points, p = g.points; return Math.max(dist(p[0], o[0]), dist(p.at(-1), o.at(-1))) > EPS; }).map(([, e]) => `${nome(e)} muda em ${MODOS[m + 1]}`));
    },
  },
};

// → [{ regra, modo, casos }] do que a cena descumpre, em cada modo pedido; com `so`,
// confere uma regra só.
export function conferir(d, modos = [null], so = null) {
  const out = [];
  modos.forEach((modo, i) => {
    const x = modo ? { ...d, ...comRotas(d, modo), pontas: null, barrado: null, julgaveis: null } : d;
    for (const [regra, { confere, rota }] of Object.entries(REGRAS)) {
      if ((i > 0 && !rota) || (so && regra !== so)) continue;
      const casos = confere(x);
      if (casos.length) out.push({ regra, ...(modo ? { modo } : {}), casos });
    }
  });
  return out;
}
