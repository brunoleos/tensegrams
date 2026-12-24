# Design: P8 de verdade: comprimento cita uma referência

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Regra e medidas

- **P8 de verdade (2026-12-13, decisão do autor; corte seco).** Um número
  solto num comprimento é pixel disfarçado. Todo comprimento cita `line`,
  `id.width`/`id.height` ou uma variável que cite um deles; o número só
  entra como coeficiente. A conta é conferida por dimensão (`2 * line + 4`
  avisa); espessura é número puro, em bordas; `0` vale em qualquer lugar.
  Vale também para a config (`nodePad: 0.75 * line`, `cornerRadius: 0.5 *
  line`, `centerReach: 125 * line`; o painel edita o coeficiente) e para as
  constantes do motor (mínimo do nó 9 × 3 linhas = 144 × 48, era 140 × 48;
  cabeçalho e folga de container 1,5 linha = 24, era 22 e 24). Saíram todos
  os avisos de migração (`nodeLayers`, `pin`, `constraint`, `attractTo`,
  `repelFrom`, `anchor: scene`, `snap`/`snapGroups`, `edgeLayers`, `style`,
  `endpoints`, `options.routing`, `collision.edgePad`): caem no aviso de
  chave desconhecida, ou em nada. O checador `tests/docs/p8-guard.test.js`
  varre toda DSL do repositório. Bancada antes/depois (`fe87bd7` × esta
  mudança, live): 0 sobreposições nos dois; cruzamentos `syn:30` 30 → 31,
  `syn:100` 442 → 427, `syn:300` 5935 → 6127; deslocamento após edição
  igual dentro do ruído (`syn:100` 2,5 → 1,5; `ex:containers` 4,5 → 4,6).
