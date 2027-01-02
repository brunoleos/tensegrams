// As possibilidades da DSL como eixos: cada valor de cada eixo é uma possibilidade, e
// uma cena é a escolha de um valor por eixo. `cena(escolha)` escreve a descrição, a
// configuração e a vista. Quem confere que nada ficou de fora é cobertura.mjs.
//
// Os elementos são sempre a, b, c, d, e, f. Com container, c, d (e, quase
// sempre, e) moram na `caixa`, e a, b ficam fora: há aresta que atravessa a borda.

const TOPOLOGIAS = {
  soltos: ['a, b'],
  cadeia: ['a, b', 'b, c', 'c, d', 'd, e', 'e, f'],
  estrela: ['a, b', 'a, c', 'a, d', 'a, e', 'a, f'],
  ciclo: ['a, b', 'b, c', 'c, d', 'd, e', 'e, f', 'f, a'],
  decisao: ['a, b', 'b, c', 'b, d', 'b, e', 'c, f', 'd, f', 'e, a'],
  malha: ['a, d', 'a, e', 'a, f', 'b, d', 'b, e', 'b, f', 'c, d', 'c, e', 'c, f'],
  paralelas: ['a, b, 1', 'a, b, 2', 'b, a, 3', 'b, c, ida', 'c, b, volta', 'c, d', 'e, f'],
  lacos: ['a, a', 'b, b, 1', 'b, b, 2', 'b, b, 3', 'b, b, 4', 'b, b, 5', 'd, d', 'a, b', 'b, c', 'd, e', 'e, f'],
};

// pais: de quem cada nó é filho; caixas: atributos de cada container
const CONTAINERS = {
  nenhum: {},
  aberto: { pais: { c: 'caixa', d: 'caixa', e: 'caixa' }, caixas: { caixa: '' }, mais: ['a, caixa'] },
  'com size': { pais: { c: 'caixa', d: 'caixa', e: 'caixa' }, caixas: { caixa: 'size: [16 * line, 12 * line]' }, mais: ['a, caixa'] },
  'com uma dimensão': { pais: { c: 'caixa', d: 'caixa', e: 'caixa' }, caixas: { caixa: 'size: [auto, 10 * line]' } },
  dois: { pais: { c: 'caixa', d: 'caixa', e: 'outra', f: 'outra' }, caixas: { caixa: '', outra: '' }, mais: ['caixa, outra'] },
  aninhado: { pais: { c: 'caixa', interna: 'caixa', d: 'interna', e: 'interna' }, caixas: { caixa: '', interna: '' }, mais: ['c, interna'] },
  'ligado ao filho': { pais: { c: 'caixa', d: 'caixa', e: 'caixa' }, caixas: { caixa: '' }, mais: ['c, caixa', 'caixa, caixa'] },
  fechado: { pais: { c: 'caixa', d: 'caixa', e: 'caixa' }, caixas: { caixa: '' }, mais: ['a, caixa'], vista: { recolher: ['caixa'] } },
  'fechado dentro': { pais: { c: 'caixa', interna: 'caixa', d: 'interna', e: 'interna' }, caixas: { caixa: '', interna: '' }, vista: { recolher: ['interna'] } },
  'visto de dentro': { pais: { c: 'caixa', interna: 'caixa', d: 'interna', e: 'interna' }, caixas: { caixa: '', interna: '' }, vista: { entrar: 'caixa' } },
  escondido: { pais: { c: 'caixa', d: 'caixa', e: 'caixa' }, caixas: { caixa: 'viewLayers: [moldura]' }, vista: { esconder: ['moldura'] } },
};

// Com `centro`, a zona se apoia nos próprios membros, e não se afasta deles.
const ZONAS = {
  nenhuma: null,
  point: (c) => (c ? 'shape: point' : 'shape: point, x: 15 * line'),
  'line y': (c) => (c ? 'shape: line, y: 0' : 'shape: line, y: 10 * line'),
  'line x': (c) => (c ? 'shape: line, x: 0' : 'shape: line, x: 15 * line'),
  'line inclinada': (c) => `shape: line, ${c ? 'from: [0, 0]' : 'from: [0, 10 * line]'}, to: [20 * line, 20 * line]`,
  segment: (c) => `shape: segment, ${c ? 'from: [0, 0]' : 'from: [-10 * line, 10 * line]'}, to: [20 * line, 10 * line]`,
  circle: (c) => `shape: circle, r: 14 * line${c ? '' : ', y: 4 * line'}`,
  ring: () => 'shape: ring, r: [12 * line, 16 * line]',
  rect: (c) => `shape: rect, w: 40 * line, h: 12 * line${c ? '' : ', x: 4 * line, y: 12 * line'}`,
  frame: () => 'shape: frame, w: 44 * line, h: 26 * line, band: 5 * line',
  polygon: () => 'shape: polygon, points: [[-20 * line, -14 * line], [20 * line, -14 * line], [20 * line, 14 * line], [0, 0], [-20 * line, 14 * line]]',
};

const SNAPS = {
  shape: 'shape', any: 'any', midpoint: 'midpoint', outerVertex: 'outerVertex', innerVertex: 'innerVertex',
  lista: '[midpoint, outerVertex]', count: '{ count: 3 }', 'count e from': '{ count: 4, from: 45 }', angles: '{ angles: [0, 120, 200] }',
};
const FORMAS = {
  rect: 'shape: rect', circle: 'shape: circle', diamond: 'shape: diamond', polygon: 'shape: polygon', star: 'shape: star',
  'polygon 3': 'shape: polygon, sides: 3', 'polygon 9': 'shape: polygon, sides: 9', 'star 4': 'shape: star, sides: 4',
};
const ROTULOS = { curto: (n) => `Nó ${n}`, longo: (n) => `Serviço de conciliação de pagamentos ${n}`, 'várias linhas': (n) => `Conferir\\ne registrar\\n${n}`, ausente: null };
const TEXTOS = { nenhum: null, curto: () => 'sim', longo: (i) => `enviar a confirmação ${i}`, 'várias linhas': () => 'primeira\\nsegunda' };

// Eixo → valores. O primeiro de cada um é o comum: é o que vale quando a suíte varia
// um eixo por vez.
export const EIXOS = {
  topologia: ['decisao', 'soltos', 'cadeia', 'estrela', 'ciclo', 'malha', 'paralelas', 'lacos'],
  modo: ['manhattan', 'straight', 'curved', 'misto'],
  container: Object.keys(CONTAINERS),
  regiao: Object.keys(ZONAS),
  efeito: ['atrai', 'atrai e prende', 'atrai de degrau', 'repele', 'repele e prende'],
  ancora: ['nó', 'membros', 'camada', 'outra região', 'mapa', 'próprio container'],
  alvo: ['membros', 'order x', 'order y', 'todos', 'camada'],
  lugar: ['raiz', 'container', 'no nó', 'lista'],
  forma: [...Object.keys(FORMAS), 'mistas'],
  tamanho: ['auto', 'largura', 'altura', 'os dois', 'menor que o texto', 'de outro nó', 'com contas'],
  rotulo: Object.keys(ROTULOS),
  acabamento: ['nenhum', 'borda grossa', 'sem borda', 'detalhe', 'folga interna 0', 'folga interna larga'],
  snap: Object.keys(SNAPS),
  angulo: ['0', '30', '90'],
  toco: ['padrão', '0', 'longo'],
  corpo: ['padrão', '0', 'longo'],
  espaco: ['padrão', '0', 'largo'],
  estilo: ['padrão', 'none', 'filledArrow', 'outlineArrow', 'crowfoot', 'diamond', 'circle'],
  ponta: ['na aresta', 'só start', 'só end', 'no nó', 'no nó, start ou end', 'na config', 'na config, start e end'],
  texto: Object.keys(TEXTOS),
  traco: ['padrão', '1', '4'],
  raio: ['padrão', '0', 'largo', 'na aresta'],
  espacoNos: ['separados', 'nós sobrepõem', 'aresta passa por cima', 'pesos', 'sem desvio', 'sem separação'],
  vista: ['tudo', 'omit', 'promote', 'sem camada', 'nó em duas camadas', 'camada da aresta'],
};
export const COMUM = Object.fromEntries(Object.entries(EIXOS).map(([k, v]) => [k, v[0]]));

// Para um valor aparecer, às vezes outro eixo precisa sair do comum.
const PRECISA = {
  efeito: { regiao: 'circle' }, ancora: { regiao: 'line y' }, alvo: { regiao: 'line y' }, lugar: { regiao: 'line y', container: 'aberto' },
  'ancora=próprio container': { regiao: 'circle', lugar: 'container', container: 'aberto' },
  'snap=innerVertex': { forma: 'star' }, 'acabamento=folga interna 0': { container: 'aberto' }, 'acabamento=folga interna larga': { container: 'aberto' },
  'vista=promote': { container: 'aberto' },
};
export const umPorVez = () => Object.entries(EIXOS).flatMap(([eixo, valores]) => valores.map((v) => [`${eixo}: ${v}`, { ...COMUM, ...PRECISA[eixo], ...PRECISA[`${eixo}=${v}`], [eixo]: v }])).filter(([, c]) => vale(c));

const COM_CAIXA_ABERTA = new Set(['aberto', 'com size', 'com uma dimensão', 'dois', 'aninhado', 'ligado ao filho', 'fechado dentro', 'visto de dentro', 'fechado']);
// As escolhas que não querem dizer nada: um atributo sem quem o use.
const REGRAS = [
  [['regiao', 'efeito'], (c) => c.regiao !== 'nenhuma' || c.efeito === 'atrai'],
  [['regiao', 'ancora'], (c) => c.regiao !== 'nenhuma' || c.ancora === 'nó'],
  [['regiao', 'alvo'], (c) => c.regiao !== 'nenhuma' || c.alvo === 'membros'],
  [['regiao', 'lugar'], (c) => c.regiao !== 'nenhuma' || c.lugar === 'raiz'],
  [['lugar', 'container'], (c) => c.lugar !== 'container' || COM_CAIXA_ABERTA.has(c.container)],
  [['ancora', 'lugar'], (c) => c.ancora !== 'próprio container' || c.lugar === 'container'],
  // a região escrita no nó é só dele: não há o que ordenar
  [['lugar', 'alvo'], (c) => c.lugar !== 'no nó' || !c.alvo.startsWith('order')],
  // tipo de contato que a forma não tem só passa sem aviso na config
  [['snap', 'forma', 'ponta'], (c) => c.ponta.startsWith('na config') || (c.snap !== 'innerVertex' || c.forma.startsWith('star')) && (c.forma !== 'circle' && c.forma !== 'mistas' || !['midpoint', 'outerVertex', 'innerVertex', 'lista'].includes(c.snap))],
  [['snap', 'container', 'ponta'], (c) => c.ponta.startsWith('na config') || c.snap !== 'innerVertex' || c.container === 'nenhum' || c.ponta.startsWith('no nó') || !CONTAINERS[c.container].mais],
  [['acabamento', 'container'], (c) => !c.acabamento.startsWith('folga') || c.container !== 'nenhum'],
];
// A escolha (ou parte dela) faz sentido?
export const vale = (c) => REGRAS.every(([eixos, ok]) => eixos.some((e) => c[e] === undefined) || ok(c));

const IDS = ['a', 'b', 'c', 'd', 'e', 'f'];

// → { dsl, config, vista }
export function cena(escolha) {
  const c = { ...COMUM, ...escolha }, caixa = CONTAINERS[c.container], pais = caixa.pais || {};
  const nos = new Map(IDS.map((id) => [id, []])), config = {}, vista = { ...(caixa.vista || {}), esconder: [...(caixa.vista?.esconder || [])] };
  for (const [id, attrs] of Object.entries(caixa.caixas || {})) nos.set(id, [`label: ${id === 'caixa' ? 'Cobrança' : id === 'outra' ? 'Entrega' : 'Cálculo'}`, ...(attrs ? [attrs] : [])]);
  for (const [id, pai] of Object.entries(pais)) nos.get(id).push(`parent: ${pai}`);
  const vars = [], topo = [];
  const set = (path, v) => { let o = config; path.slice(0, -1).forEach((k) => { o = o[k] ??= {}; }); o[path.at(-1)] = v; };

  // nós
  const formas = Object.values(FORMAS);
  IDS.forEach((id, i) => {
    const attrs = nos.get(id), forma = c.forma === 'mistas' ? formas[i % 5] : FORMAS[c.forma];
    if (ROTULOS[c.rotulo]) attrs.unshift(`label: "${ROTULOS[c.rotulo](id.toUpperCase())}"`);
    if (c.forma !== 'rect') attrs.push(forma);
    const size = { largura: '[14 * line, auto]', altura: '[auto, 6 * line]', 'os dois': '[12 * line, 5 * line]', 'menor que o texto': '[2.5 * line, 1.5 * line]', auto: null }[c.tamanho];
    if (size) attrs.push(`size: ${size}`);
    if (c.tamanho === 'de outro nó') attrs.push(id === 'a' ? 'size: [13 * line, 4 * line]' : `size: [a.width, ${i % 2 ? 'a.height' : 'auto'}]`);
    if (c.tamanho === 'com contas') attrs.push(i % 2 ? 'size: [n * passo - line, "max(passo / 2, 3 * line)"]' : 'size: ["min(passo + (2 + n) * line, 14 * line)", auto]');
    if (c.acabamento === 'borda grossa') attrs.push('border: 4');
    if (c.acabamento === 'sem borda') attrs.push('border: 0');
    if (c.acabamento === 'detalhe') attrs.push('detail: roda de hora em hora');
  });
  if (c.tamanho === 'com contas') vars.push('passo: 8 * line', 'n: 2');
  const folga = { 'folga interna 0': '0', 'folga interna larga': '4 * line' }[c.acabamento];
  if (folga) for (const id of Object.keys(caixa.caixas)) nos.get(id).push(`padding: ${folga}`);

  // conexões; a ponta escrita na aresta, no nó ou na config
  const pares = [...TOPOLOGIAS[c.topologia], ...(caixa.mais || [])];
  const bloco = [];
  if (c.snap !== 'shape' || c.ponta !== 'na aresta') bloco.push(['snap', SNAPS[c.snap]]);
  if (c.angulo !== '0' || c.ponta === 'no nó') bloco.push(['angle', c.angulo]);
  if (c.toco !== 'padrão') bloco.push(['stub', c.toco === '0' ? '0' : '4 * arrow']);
  if (c.corpo !== 'padrão') bloco.push(['neck', c.corpo === '0' ? '0' : '2 * arrow']);
  if (c.espaco !== 'padrão') bloco.push(['spacing', c.espaco === '0' ? '0' : '2 * line']);
  if (c.estilo !== 'padrão') bloco.push(['style', c.estilo]);
  const flow = (b) => `{ ${b.map(([k, v]) => `${k}: ${v}`).join(', ')} }`;
  const naAresta = [];
  if (bloco.length) {
    if (c.ponta === 'na aresta') naAresta.push(`start: ${flow(bloco)}`, `end: ${flow(bloco)}`);
    if (c.ponta === 'só start') naAresta.push(`start: ${flow(bloco)}`);
    if (c.ponta === 'só end') naAresta.push(`end: ${flow(bloco)}`);
    if (c.ponta === 'no nó') for (const id of IDS) nos.get(id).push(`endpoints: ${flow(bloco)}`);
    if (c.ponta === 'no nó, start ou end') IDS.forEach((id, i) => nos.get(id).push(`endpoints: { ${i % 2 ? 'start' : 'end'}: ${flow(bloco)} }`));
    if (c.ponta === 'na config') for (const [k, v] of bloco) set(['endpoints', k === 'style' ? 'start' : k, ...(k === 'style' ? ['style'] : [])], v);
    if (c.ponta === 'na config, start e end') for (const lado of ['start', 'end']) for (const [k, v] of bloco) set(['endpoints', lado, k], v);
  }
  if (c.modo !== 'manhattan' && c.modo !== 'misto') set(['router', 'mode'], c.modo);
  if (c.raio === '0' || c.raio === 'largo') set(['router', 'radius'], c.raio === '0' ? '0' : '3 * line');
  if (c.espacoNos === 'sem desvio') set(['collision', 'avoidNodes'], 'false');
  if (c.espacoNos === 'sem separação') set(['live', 'collision'], 'false');
  const arestas = pares.map((p, i) => {
    const attrs = [];
    if (TEXTOS[c.texto]) attrs.push(`label: "${TEXTOS[c.texto](i + 1)}"`);
    if (c.modo === 'misto') attrs.push(`mode: ${EIXOS.modo[i % 3]}`);
    if (c.raio === 'na aresta') attrs.push(`radius: ${i % 2 ? '0' : '2 * line'}`);
    if (c.traco !== 'padrão') attrs.push(`thickness: ${c.traco}`);
    if (c.espacoNos === 'aresta passa por cima') attrs.push('overlap: [fundo]');
    if (c.vista === 'promote') attrs.push('onHidden: promote');
    if (c.vista === 'omit') attrs.push('onHidden: omit');
    if (c.vista === 'camada da aresta' && i % 2) attrs.push('viewLayers: [extra]');
    attrs.push(...naAresta);
    return [p, attrs];
  });
  if (c.espacoNos === 'nós sobrepõem') for (const id of ['a', 'b', 'd']) nos.get(id).push('overlap: [fundo]');
  if (c.espacoNos === 'aresta passa por cima') for (const id of ['b', 'd']) nos.get(id).push('overlap: "fundo, frente"');
  if (c.espacoNos === 'pesos') { nos.get('a').push('weight: 1'); nos.get('b').push('weight: 0'); }
  if (c.vista === 'omit' || c.vista === 'promote') { for (const id of ['b', 'd']) nos.get(id).push('viewLayers: [extra]'); vista.esconder.push('extra'); }
  if (c.vista === 'sem camada') { for (const id of ['a', 'c', 'd', 'e']) nos.get(id).push('viewLayers: [base]'); vista.esconder.push('__untagged__'); }
  if (c.vista === 'nó em duas camadas') { nos.get('b').push('viewLayers: [base, extra]'); vista.esconder.push('extra'); }
  if (c.vista === 'camada da aresta') vista.esconder.push('extra');

  // região: os membros, a âncora e onde ela é escrita
  if (c.regiao !== 'nenhuma') {
    const dentro = c.lugar === 'container', onde = dentro ? 'caixa' : undefined;
    const irmaos = [...nos.keys()].filter((id) => pais[id] === onde), dono = irmaos.at(-1), membros = irmaos.slice(0, -1);
    const zona = [ZONAS[c.regiao](c.ancora === 'membros' && c.efeito.startsWith('atrai'))];
    zona.push({ atrai: 'k: 6', 'atrai e prende': 'k: rigid', 'atrai de degrau': 'k: 3, reach: 0', repele: 'effect: repel, reach: 5 * line', 'repele e prende': 'effect: repel, k: rigid, reach: 3 * line' }[c.efeito]);
    zona.push(`anchor: ${{ nó: dono, membros: 'members', camada: '{ layer: marco }', 'outra região': '{ region: base }', mapa: `{ node: ${dono} }`, 'próprio container': 'caixa' }[c.ancora]}`);
    if (c.ancora === 'camada') {
      const at = nos.get(dono), i = at.findIndex((x) => x.startsWith('viewLayers: ['));
      if (i < 0) at.push('viewLayers: [marco]'); else at[i] = at[i].replace('[', '[marco, ');
    }
    if (c.alvo.startsWith('order')) zona.push(c.alvo.replace(' ', ': '));
    if (c.alvo === 'todos') zona.push('targets: all');
    if (c.alvo === 'camada') {
      zona.push('targets: [puxados]');
      const at = nos.get(membros[0]), i = at.findIndex((x) => x.startsWith('viewLayers: ['));
      if (i < 0) at.push('viewLayers: [puxados]'); else at[i] = at[i].replace('[', '[puxados, ');
    }
    zona.push('draw: true');
    const blocos = [];
    if (c.ancora === 'outra região') blocos.push(`  base: { shape: point, x: 2 * line, anchor: ${dono}${dentro ? ', parent: caixa' : ''} }`);
    const inline = `{ ${zona.join(', ')} }`;
    if (c.lugar === 'no nó') nos.get(membros[0]).push(`region: ${inline}`);
    else {
      blocos.push(`  zona: { ${[...zona, 'label: Zona', ...(dentro ? ['parent: caixa'] : [])].join(', ')} }`);
      if (c.lugar === 'lista') blocos.push(`  perto: { shape: circle, r: 20 * line, anchor: ${dono}, k: 1 }`);
      const citados = c.alvo === 'todos' || c.alvo === 'camada' ? membros.slice(1, 2) : membros;
      citados.forEach((id, i) => nos.get(id).push(`region: ${c.lugar === 'lista' ? '[zona, perto]' : 'zona'}`, ...(c.alvo.startsWith('order') ? [`order: ${i + 1}`] : [])));
    }
    if (blocos.length) topo.push('regions:', ...blocos);
  }

  const out = ['options: { title: Suíte da DSL }'];
  if (vars.length) out.push('vars:', ...vars.map((v) => `  ${v}`));
  out.push(...topo, 'connections:', ...pares.map((p) => `  - [${p}]`));
  for (const [id, attrs] of nos) if (attrs.length) out.push(`${id}: { ${attrs.join(', ')} }`);
  for (const [p, attrs] of arestas) if (attrs.length) out.push(`? [${p}]`, `: { ${attrs.join(', ')} }`);
  const texto = (o) => `{ ${Object.entries(o).map(([k, v]) => `${k}: ${typeof v === 'object' ? texto(v) : v}`).join(', ')} }`;
  return { dsl: `${out.join('\n')}\n`, config: Object.keys(config).length ? `${Object.entries(config).map(([k, v]) => `${k}: ${texto(v)}`).join('\n')}\n` : '', vista };
}
