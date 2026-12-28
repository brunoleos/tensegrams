import { DEFAULT_CONFIG } from '../dsl/config.js';

// Temperatura (alpha) do reinício do motor depois de uma edição, de um filtro
// de camadas ou de um colapso (spec posicionamento).
//
// - Sessão ainda em movimento: passa o calor que tem (a edição continua o
//   movimento em vez de recomeçar).
// - Sessão parada e algum nó SAIU (removido, escondido, recolhido): calor fixo
//   de reorganização (`reflowKick`), para os que sobram ocuparem o espaço.
// - Sessão parada e nada saiu (nó novo, atributo, config): reinicia fria; o
//   compilador aplica o mínimo `warmKick`. O calor que sobra quando o motor
//   para por repouso cinético é acidental (0,003 ou 0,2, conforme como
//   parou) e, herdado, fazia uma edição reacender o atrator central e
//   empurrar a cena (o db andava 61 px ao acrescentar um nó isolado).
export function restartAlpha({ atRest, prevAlpha = 0, prevIds, nextIds, reflowKick = DEFAULT_CONFIG.live.reflowKick }) {
  if (!atRest) return prevAlpha;
  for (const id of prevIds) if (!nextIds.has(id)) return reflowKick;
  return 0;
}
