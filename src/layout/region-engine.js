// Regiões no motor físico (docs/ESPECIFICACAO.md, seção 6): contribuinte de
// força (regiões com `k` numérico), regra rígida por corpo (`k: rigid`) e
// ordem ao longo de um eixo (6.5). A geometria e o perfil moram em
// regions.js; aqui só se aplica ao World.
//
// O atrator central e a coesão de container também são regiões (internas):
// um ponto que atrai, no mesmo perfil linear limitado.

import { STRIDE, X, Y, VX, VY, FX, FY, HALF_W, HALF_H, INV_MASS } from '../physics/world.js';
import { queryZone, regionForce, rigidTarget, shrinkForNode } from './regions.js';

const ZERO = () => [0, 0];

// Âncora como função do World: centro de um corpo, ou centróide de slots.
// `fn.vel(world)` dá a velocidade da âncora (a média dos slots): o nó preso
// por uma regra rígida anda junto com ela.
export function anchorOfSlot(slot) {
  const fn = (world) => { const o = slot * STRIDE; return [world.data[o + X], world.data[o + Y]]; };
  fn.vel = (world) => { const o = slot * STRIDE; return [world.data[o + VX], world.data[o + VY]]; };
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
  return fn;
}
// Âncora deslocada (região apoiada no ponto de referência de outra).
export function anchorOffset(base, dx, dy) {
  const fn = (world) => { const [x, y] = base(world); return [x + dx, y + dy]; };
  fn.vel = base.vel || ZERO;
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
export function createRigidRegion({ slot, zone, effect, reach, anchor = ZERO }) {
  return {
    apply(world) {
      if (!world.alive[slot]) return;
      const o = slot * STRIDE, d = world.data;
      if (d[o + INV_MASS] === 0) return;
      const [ox, oy] = anchor(world);
      const z = effect === 'attract' ? shrinkForNode(zone, d[o + HALF_W], d[o + HALF_H]) : zone;
      const px = d[o + X], py = d[o + Y];
      const t = rigidTarget(effect, reach, queryZone(z, px, py, ox, oy), px, py);
      if (!t) return;
      const cx = t[0] - px, cy = t[1] - py, c = Math.hypot(cx, cy);
      d[o + X] = t[0]; d[o + Y] = t[1];
      if (c > 0) {
        const nx = cx / c, ny = cy / c;
        const [ax, ay] = anchor.vel ? anchor.vel(world) : [0, 0];
        const rel = (d[o + VX] - ax) * nx + (d[o + VY] - ay) * ny;
        d[o + VX] -= rel * nx; d[o + VY] -= rel * ny;
      }
    },
  };
}

// Ordem ao longo de `axis` (6.5): `groups` são os slots por posição na
// ordem, do menor para o maior número. Entre grupos vizinhos, cada par fica
// na ordem e separado pela soma das meias-extensões + 2·pad ao longo do eixo
// (sem sobreposição no eixo: a ordem fica limpa, sem depender da colisão).
// Projeção em passes (Gauss-Seidel); corpo imóvel (pin, arrasto) não cede.
export function createOrderConstraint({ axis, groups, pad = 0, passes = 4 }) {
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
              const need = d[oa + H] + d[ob + H] + 2 * pad;
              const deficit = need - (d[ob + P] - d[oa + P]);
              if (deficit <= 1e-9) continue;
              const ma = d[oa + INV_MASS] !== 0, mb = d[ob + INV_MASS] !== 0;
              if (!ma && !mb) continue;
              const sa = ma && mb ? 0.5 : (ma ? 1 : 0), sb = 1 - sa;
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
  };
}

// Zona no mundo (âncora aplicada) para desenhar.
export function zoneInWorld(zone, ox, oy) {
  switch (zone.type) {
    case 'line': case 'segment':
      return { ...zone, ax: zone.ax + ox, ay: zone.ay + oy, bx: zone.bx + ox, by: zone.by + oy };
    default:
      return { ...zone, x: zone.x + ox, y: zone.y + oy };
  }
}
