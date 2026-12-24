# Design: Consolida os ADRs no fim do feat-memory

> Convertido de `docs/DECISOES.md` e `docs/ESPECIFICACAO.md` (commit `2927cda`), com o texto original. Siglas como P8,
> R6a, M2 ou F-0005 são as dos documentos antigos; a tabela que as liga às specs está no `design.md` do change
> `adota-openspec`. «Eu» e «minha» são do agente; «o autor» é o dono do projeto.

## Decisions

### Decisões que continuam valendo

| Id antigo | Decisão |
|---|---|
| ADR-0002 | Dois conceitos: Node e Edge. Node com filhos renderiza como container (`hasChildren` derivado da topologia). |
| ADR-0003 | Arestas não direcionadas: `[a,b]` = `[b,a]`; a ordem só diz qual ponta é `start:` e qual é `end:`. |
| ADR-0004 | Hierarquia por referência (`parent:`), não por aninhamento. |
| ADR-0006 | Sem bundler: ES modules + importmap; `dist/` é só cópia. |
| ADR-0007 | DSL = o que o diagrama é; Config = ajuste fino do motor. |
| ADR-0008 | DSL e config em YAML; mudanças de formato por hard cut. |
| ADR-0021 | Peso do nó (`weight`, padrão `collision.weight`) = split por par: `fracX = 0,5 − (pesoX − pesoY)/2`; não é massa; fora de [0,1] grampeia com aviso. |
| proposta 0022 | Container com filhos é corpo composto: rect derivado dos descendentes, colide com peers, atrator-região; um par só colide direto se suas unidades sob o ancestral comum não compartilham layer. Aceita (implementada no R10). |
| proposta 0019 (parte) | 'end' por repouso cinético; warm start honra posições anteriores; nó novo no primeiro lugar livre perto dos vizinhos. |

### Decisões revistas pelo MVP

| Id antigo | Antes | Agora |
|---|---|---|
| ADR-0005 | Atrator central, arestas passivas, plugins | Já superseded pelo 0010/0013. |
| ADR-0009 | Routing físico opt-in, algébrico default | O routing físico antigo saiu em 2026-12-13; a referência para a hipótese C é o histórico (commit `933567f`). |
| ADR-0010 | Repulsão só entre corpos; atração só por atratores | Revisto: o v2 tem atrator central, atrator-região, forças por tag e a força das arestas (reação nos nós). |
| ADR-0011 | Zona de força por elemento, perfil linear, sem projeção | Pad global com perfil linear P (Kp 0,9, 2 sub-passos); "não sobrepor" é medido como critério 1. O termo integral (PI) saiu do código em 2026-12-05: o motor já o usava em 0 (mantinha ciclo-limite); `live.collisionKi` deixou de ter efeito. |
| ADR-0012 | Arestas como corpos é a identidade do projeto | Rebaixado a hipótese C do bake-off. |
| ADR-0013 | Plugins layout × router ortogonais | Um motor só; o estilo de aresta continua plugável. |
| ADR-0001 | agent-memory / feat-memory | Removido; este documento o substitui. |

### Propostas da avaliação de 2026-09-30

Fonte: `docs/audits/2026-09-30/`. 0021 virou a decisão acima; 0022 e parte de
0019, idem. **Rejeitadas:** 0014 (carta de pesquisa, H1–H4 e veredito antes de
qualquer default: o objetivo virou MVP), 0016 e 0017 (Fase 4 e contrato de
routing com estado: substituídos pelo bake-off), 0028 (escopo do feat-memory).
**Absorvidas na ordem de trabalho:** 0018 (remover routing físico, no passo 4),
0023 (flip do v2, no passo 1, sem esperar veredito), 0025 (borda robusta, no
passo 2). **Arquivadas para depois do MVP:** 0015, 0020, 0024, 0026, 0027.

### Funcionalidades entregues (antigo Manifest)

Critérios de aceite de cada uma em [REQUISITOS.md](REQUISITOS.md).

F-0001 DSL → diagrama ao vivo · F-0002 adapters de layout (vira motor único) ·
F-0003 estilos de aresta · F-0004 containers, colapso e drill-in · F-0005
collision layers e pesos · F-0006 filtro de camadas · F-0007 seleção e menu ·
F-0008 pan, zoom, culling e LOD · F-0009 arrasto (semântica nova acima) ·
F-0010 abas e destaque · F-0011 config estruturada · F-0012 temas · F-0013
persistência · F-0014 splitter · F-0015 importar/exportar YAML · F-0016 estilos
de ponta · F-0017 routing físico (removido em 2026-12-13) · F-0018 overlay de
debug e pacote · F-0019 layout mobile.
