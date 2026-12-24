// Notação de teste para "nó fixado na sessão": um comentário `# @x,y` na
// linha do nó (ou numa linha do seu bloco) dá o CENTRO onde ele fica fixo.
// A descrição não tem posição absoluta (P7, spec premissas); fixar é estado de
// sessão (o mesmo `userPins` do Shift + arrasto), e é assim que os testes
// montam uma geometria exata.
//
//   a: { label: A }   # @70,24
import { parse } from '../../src/dsl/parser.js';
import { buildIR } from '../../src/dsl/ir.js';

const MARK = /#\s*@(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*$/;
const HEAD = /^([A-Za-z0-9_.-]+):/;

// Map id → [cx, cy] das linhas marcadas.
export function pinMarks(src) {
  const out = new Map();
  let cur = null;
  for (const line of String(src).split('\n')) {
    const h = HEAD.exec(line);
    if (h) cur = h[1];
    const m = MARK.exec(line);
    if (m && cur) out.set(cur, [Number(m[1]), Number(m[2])]);
  }
  return out;
}

const marksOf = new WeakMap();

// buildIR(parse(src)) que lembra as marcas da fonte.
export function pinnedIR(src) {
  const ir = buildIR(parse(src));
  marksOf.set(ir, pinMarks(src));
  return ir;
}

// start(ir, opts) com as marcas viradas em opts.live.userPins (canto de cima
// à esquerda). `start` é adapter.start ou startLayoutV2.
export function startPinned(start, ir, opts = {}) {
  const marks = marksOf.get(ir);
  if (!marks || !marks.size) return start(ir, opts);
  const userPins = new Map(opts.live?.userPins || []);
  for (const n of ir.nodes) {
    const c = marks.get(n.id);
    if (c) userPins.set(n.id, { x: c[0] - n.width / 2, y: c[1] - n.height / 2 });
  }
  return start(ir, { ...opts, live: { ...(opts.live || {}), userPins } });
}
