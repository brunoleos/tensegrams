// Regiões no motor físico (spec regioes): contribuinte de
// força (regiões com `k` numérico), regra rígida por corpo (`k: rigid`) e
// ordem ao longo de um eixo (6.5). A geometria e o perfil moram em
// regions.js; aqui só se aplica ao World.
//
// O atrator central e a coesão de container também são regiões (internas):
// um ponto que atrai, no mesmo perfil linear limitado.

import { STRIDE, X, Y, VX, VY, FX, FY, HALF_W, HALF_H, INV_MASS } from '../physics/world.js';
import { EPS, TIE } from '../rounding.js';
import { queryZone, regionForce, rigidTarget, shrinkForNode } from './regions.js';

const ZERO = () => [0, 0];

// Âncora como função do World: centro de um corpo, ou centróide de slots.
// `fn.vel(world)` dá a velocidade da âncora (a média dos slots): o nó preso
// por uma regra rígida anda junto com ela.
// `fn.slots` são os corpos que formam a âncora: é neles que cai a reação de
// uma regra rígida (createRigidRegion).
export function anchorOfSlot(slot) {
  const fn = (world) => { const o = slot * STRIDE; return [world.data[o + X], world.data[o + Y]]; };
  fn.vel = (world) => { const o = slot * STRIDE; return [world.data[o + VX], world.data[o + VY]]; };
  fn.slots = [slot];
  return fn;
}
export function anchorOfSlots(slots) {
  if (!slots.length) return ZERO;
  const mean = (A, B) => (world) => {
    const d = world.data;
    let x = 0, y = 0;
    for (const s of slots) { x += d[s * STRIDE + A]; y += d[s * STRIDE + B]; }
    return [x / slots.length, y / slots.length];
  };
  const fn = mean(X, Y);
  fn.vel = mean(VX, VY);
  fn.slots = slots;
  return fn;
}
// Âncora deslocada (região apoiada no ponto de referência de outra).
export function anchorOffset(base, dx, dy) {
  const fn = (world) => { const [x, y] = base(world); return [x + dx, y + dy]; };
  fn.vel = base.vel || ZERO;
  fn.slots = base.slots;
  return fn;
}

// entries: [{ zone, effect, k, reach, anchor(world) → [ox, oy],
//             bodies: slot[], groups: slot[][] }]
// Corpo recebe a força pelo seu centro. Grupo (container com filhos): a força
// é calculada no centróide e aplicada inteira a cada descendente (o grupo
// translada como um corpo, como na colisão composta). Escala por alpha.
export function createRegionForces({ entries }) {
  return {
    apply(world, ctx) {
      const alpha = ctx?.alpha ?? 1;
      if (!alpha) return;
      const d = world.data;
      for (const e of entries) {
        const [ox, oy] = e.anchor(world);
        for (const s of e.bodies) {
          if (!world.alive[s]) continue;
          const o = s * STRIDE;
          if (d[o + INV_MASS] === 0) continue;
          const px = d[o + X], py = d[o + Y];
          const [fx, fy] = regionForce(e.effect, e.k, e.reach, queryZone(e.zone, px, py, ox, oy), px, py);
          d[o + FX] += fx * alpha; d[o + FY] += fy * alpha;
        }
        for (const g of e.groups) {
          if (!g.length) continue;
          let cx = 0, cy = 0;
          for (const s of g) { cx += d[s * STRIDE + X]; cy += d[s * STRIDE + Y]; }
          cx /= g.length; cy /= g.length;
          const [fx, fy] = regionForce(e.effect, e.k, e.reach, queryZone(e.zone, cx, cy, ox, oy), cx, cy);
          for (const s of g) { d[s * STRIDE + FX] += fx * alpha; d[s * STRIDE + FY] += fy * alpha; }
        }
      }
    },
  };
}

// Regra rígida de uma região sobre um corpo: leva o centro ao núcleo (atrair;
// círculo e retângulo encolhem para o nó caber inteiro) ou para fora do
// alcance (repelir). Na direção da correção o nó passa a andar com a âncora
// (a velocidade relativa some); ao longo da reta ou da borda ele continua
// deslizando. Corpo imóvel (arrastado ou fixado na sessão) não é movido:
// fixar vence a regra rígida (precedência 1 da seção 9).
//
// AÇÃO E REAÇÃO. A correção `c` que falta ao nó é repartida entre ele e os
// corpos da âncora, como num par rígido: o nó anda uma parte e a âncora anda
// o resto no sentido oposto (o que fecha a mesma distância relativa). Sem
// isso, um nó preso a uma âncora e espremido contra ela por terceiros (a
// âncora de um lado, a reta rígida do outro, um nó grande no meio) empurra a
// âncora pela colisão e é reposto de graça pela regra: o conjunto se
// autopropulsiona e a cena foge (medido: 6800 unidades em 480 passos).
//   - âncora de N corpos que não inclui o nó: o nó anda c·N/(N+1) e o
//     centro da âncora anda −c/(N+1) (massas iguais). Com N = 1, `share` (o
//     peso do nó contra o da âncora, ADR-0021) decide a parte da âncora.
//   - âncora que inclui o nó (`members`): o nó anda c e os outros
//     dividem −c entre si; o centro da âncora não sai do lugar.
// Corpo imóvel da âncora (arrastado, fixado) não recebe reação; se nenhum
// puder andar, o nó faz a correção inteira, como antes.
//
// Com o nó ou alguém da âncora em `wary` (separation.js: uma regra acabou de pô-lo em cima
// de outro), a correção é de no máximo `creep` por repassada: ela move os dois.
// Falta menor que TIE não corrige a velocidade: a direção dela seria a do arredondamento, e
// a mesma cena daria outro desenho num outro lugar do plano (P7).
export function createRigidRegion({ slot, zone, effect, reach, anchor = ZERO, share = 1 / 2, wary = null, creep = Infinity, drift = null }) {
  const all = anchor.slots || [];
  const self = all.includes(slot);
  const others = self ? all.filter((s) => s !== slot) : all;
  const alone = self && !others.length; // só se apoia em si mesmo: andar não muda nada
  return {
    apply(world) {
      if (alone || !world.alive[slot]) return;
      const o = slot * STRIDE, d = world.data;
      if (d[o + INV_MASS] === 0) return;
      const [ox, oy] = anchor(world);
      const z = effect === 'attract' ? shrinkForNode(zone, d[o + HALF_W], d[o + HALF_H]) : zone;
      const px = d[o + X], py = d[o + Y];
      const t = rigidTarget(effect, reach, queryZone(z, px, py, ox, oy), px, py);
      if (!t) return;
      const far = Math.hypot(t[0] - px, t[1] - py);
      if (far < EPS) return;
      const c = wary?.size && (wary.has(slot) || others.some((s) => wary.has(s))) ? Math.min(far, creep) : far;
      const cx = ((t[0] - px) * c) / far, cy = ((t[1] - py) * c) / far;
      // quem da âncora pode andar
      let n = 0;
      for (const s of others) if (world.alive[s] && d[s * STRIDE + INV_MASS] !== 0) n++;
      // parte do nó (mine) e deslocamento de cada corpo móvel da âncora (each)
      let mine = 1, each = 0;
      if (n > 0) {
        if (self) each = -1 / n;
        else {
          const N = others.length;
          const back = N === 1 ? share : 1 / (N + 1); // quanto o centro da âncora recua
          mine = 1 - back;
          each = -back * (N / n);
        }
      }
      d[o + X] = px + cx * mine; d[o + Y] = py + cy * mine;
      // com pesos diferentes, o par nó–âncora sai do lugar (separation.js o repõe)
      if (drift && each) { const net = mine + each * n; drift[0] += cx * net; drift[1] += cy * net; }
      if (each) for (const s of others) {
        const q = s * STRIDE;
        if (!world.alive[s] || d[q + INV_MASS] === 0) continue;
        d[q + X] += cx * each; d[q + Y] += cy * each;
      }
      if (far > TIE) {
        const nx = cx / c, ny = cy / c;
        const [ax, ay] = anchor.vel ? anchor.vel(world) : [0, 0];
        const rel = (d[o + VX] - ax) * nx + (d[o + VY] - ay) * ny;
        d[o + VX] -= rel * mine * nx; d[o + VY] -= rel * mine * ny;
        if (each) for (const s of others) {
          const q = s * STRIDE;
          if (!world.alive[s] || d[q + INV_MASS] === 0) continue;
          d[q + VX] -= rel * each * nx; d[q + VY] -= rel * each * ny;
        }
      }
    },
    // Quanto falta para a regra valer agora (distância do centro do nó ao
    // ponto da zona mais próximo; 0 = cumprida). Para o aviso de conflito
    // (spec precedencia): lido com o motor parado, não mexe em nada.
    residual(world) {
      if (!world.alive[slot]) return 0;
      const o = slot * STRIDE, d = world.data;
      const [ox, oy] = anchor(world);
      const z = effect === 'attract' ? shrinkForNode(zone, d[o + HALF_W], d[o + HALF_H]) : zone;
      const px = d[o + X], py = d[o + Y];
      const t = rigidTarget(effect, reach, queryZone(z, px, py, ox, oy), px, py);
      return t ? Math.hypot(t[0] - px, t[1] - py) : 0;
    },
  };
}

// Ordem ao longo de `axis` (6.5): `groups` são os slots por posição na
// ordem, do menor para o maior número. Entre grupos vizinhos, cada par fica
// na ordem e separado pela soma das meias-extensões + `gapOf(a, b)` ao longo do eixo
// (sem sobreposição no eixo: a ordem fica limpa, sem depender da colisão).
// Projeção em passes (Gauss-Seidel); corpo imóvel (pin, arrasto) não cede.
export function createOrderConstraint({ axis, groups, gapOf = () => 0, passes }) {
  const P = axis === 'x' ? X : Y, V = axis === 'x' ? VX : VY, H = axis === 'x' ? HALF_W : HALF_H;
  return {
    apply(world) {
      const d = world.data;
      for (let it = 0; it < passes; it++) {
        let moved = false;
        for (let g = 0; g + 1 < groups.length; g++) {
          for (const a of groups[g]) {
            if (!world.alive[a]) continue;
            for (const b of groups[g + 1]) {
              if (!world.alive[b]) continue;
              const oa = a * STRIDE, ob = b * STRIDE;
              const need = d[oa + H] + d[ob + H] + gapOf(a, b);
              const deficit = need - (d[ob + P] - d[oa + P]);
              if (deficit <= EPS) continue;
              const ma = d[oa + INV_MASS] !== 0, mb = d[ob + INV_MASS] !== 0;
              if (!ma && !mb) continue;
              const sa = ma && mb ? 1 / 2 : (ma ? 1 : 0), sb = 1 - sa;
              d[oa + P] -= deficit * sa; d[ob + P] += deficit * sb;
              if (ma) d[oa + V] = Math.min(d[oa + V], 0);
              if (mb) d[ob + V] = Math.max(d[ob + V], 0);
              moved = true;
            }
          }
        }
        if (!moved) break;
      }
    },
    // Quanto falta para `slot` estar em ordem com os grupos vizinhos.
    residualOf(slot) {
      const g = groups.findIndex((x) => x.includes(slot));
      return (world) => {
        const d = world.data, o = slot * STRIDE;
        let lack = 0;
        for (const [other, s] of [[groups[g - 1], 1], [groups[g + 1], -1]]) for (const q of other || []) {
          lack = Math.max(lack, d[o + H] + d[q * STRIDE + H] + gapOf(slot, q) - s * (d[o + P] - d[q * STRIDE + P]));
        }
        return lack;
      };
    },
  };
}

// Zona no mundo (âncora aplicada) para desenhar.
export function zoneInWorld(zone, ox, oy) {
  switch (zone.type) {
    case 'line': case 'segment':
      return { ...zone, ax: zone.ax + ox, ay: zone.ay + oy, bx: zone.bx + ox, by: zone.by + oy };
    case 'polygon':
      return { ...zone, points: zone.points.map(([x, y]) => [x + ox, y + oy]) };
    default:
      return { ...zone, x: zone.x + ox, y: zone.y + oy };
  }
}
