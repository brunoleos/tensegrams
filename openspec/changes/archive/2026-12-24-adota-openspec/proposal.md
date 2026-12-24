# Proposal: adota o OpenSpec como governança

## Why

O autor decidiu, em 2026-12-24, que a governança passa a ser baseada no OpenSpec. Hoje a mesma regra aparece em três documentos, com siglas repetidas e trechos que se contradizem, e o que espera decisão do autor só existe na conversa.

## What Changes

- **BREAKING**: `docs/ESPECIFICACAO.md`, `docs/REQUISITOS.md` e `docs/DECISOES.md` são apagados. O autor pediu para converter também o DECISOES, em vez de congelá-lo.
- As regras de ESPECIFICACAO e REQUISITOS viram 19 specs, com cenários ligados aos testes que os cobrem.
- Cada decisão do DECISOES vira um change arquivado, com a data dela e o texto original no `design.md` (20 changes). Mais um guarda decisões que só existiam na conversa.
- Regra ainda não implementada sai das specs. Pergunta, defeito e prioridade vão para uma lista única, `openspec/PENDENCIAS.md`.
- A meta da pesquisa, a regra das regras, P7, P8 e o corte seco entram no `openspec/config.yaml`, que orienta todo change. O README é a referência da sintaxe da DSL.
- O CI passa a validar specs e changes.
- O `AGENTS.md` passa a ter seis regras. O E2E sai de antes do push e roda só no CI, que já barra a publicação; na tela de celular, só os testes de toque.

## O que quebra

- **DSL, configuração, exemplos, bancada e comportamento visível:** nada.
- **Siglas:** S1, R6a, M2, F-0005 e as outras deixam de existir; o nome do requisito passa a ser o identificador. P7 e P8 continuam, só para as duas premissas.
- **Código e testes:** comentários e nomes de teste em 64 arquivos citam os três documentos e passam a citar a spec.
- **Processo:** saem o E2E antes do push, a conferência do deploy à mão (o CI confere), a mutação obrigatória e as lições operacionais, menos três que viraram regra curta.
- **Testes:** `tests/docs/requisitos.test.js` é apagado; no lugar entra um teste que lê as specs. `tests/docs/p8-guard.test.js` passa a varrer `openspec/`.
- **Dependências:** `@fission-ai/openspec` 2.4.2 entra como dependência de desenvolvimento, fora do que é publicado.

## Capabilities

### New Capabilities
- `premissas`: garantir que a descrição de um diagrama só fale de relações entre elementos, nunca de coordenadas nem de pixels.
- `descricao`: transformar uma descrição em YAML num diagrama ao vivo, com erros e avisos visíveis e sem perder a cena.
- `medidas`: escrever tamanhos, folgas e deslocamentos como proporções de outros tamanhos, com contas conferidas por dimensão.
- `nos`: desenhar cada nó com a forma, o texto e o detalhe declarados, ocupando uma caixa previsível.
- `arestas`: ligar nós por arestas sem direção, com estilo de traçado, pontas, texto, paralelas e laços.
- `pontas-de-aresta`: fazer cada ponta de aresta tocar o contorno do nó num ângulo legível e sem cobrir outras pontas.
- `desvio-de-nos`: manter as arestas fora dos nós que não são suas pontas, também com o diagrama em movimento.
- `containers`: tratar cada container como um subdiagrama com escala própria, que não perturba o que está fora dele.
- `posicionamento`: organizar o diagrama sozinho, de forma visível e estável, com um motor físico único.
- `sobreposicao`: separar os nós por padrão e deixar sobrepor só quem o autor do diagrama agrupou para isso.
- `regioes`: descrever lugares relativos que atraem, repelem, alinham, ordenam ou confinam nós.
- `precedencia`: dizer qual regra vence quando duas não podem valer juntas, e avisar quando uma fica de fora.
- `arrasto`: deixar o usuário mover nós à mão sem alterar a descrição, fixando só quando pede.
- `visoes`: mostrar e esconder partes do diagrama por camada, sem quebrar as ligações.
- `navegacao`: navegar por enquadramento, sem porcentagem e sem que o zoom mude o arranjo.
- `interface`: dar ao usuário o editor, a seleção, os temas e um arranjo que funciona no desktop e no celular.
- `configuracao`: ajustar o motor e o desenho por um painel estruturado ou por YAML, com o mesmo estado.
- `persistencia-e-arquivos`: guardar o trabalho no navegador e trocar descrições e configurações por arquivo.
- `depuracao`: mostrar o que o motor vê e empacotar uma cena para investigar um problema.

### Modified Capabilities

## Impact

`openspec/`, `.agents/skills/` e `.claude/skills/` (skills do OpenSpec, no escopo do projeto), `AGENTS.md`, `README.md`, `bench/layout/README.md`, `docs/`, `tests/docs/`, `package.json`, `package-lock.json` e o workflow de deploy. Em `src/`, só comentários.

## Aprovação

2026-12-24, autor: «aprovo sim a migração, e quero simplificar a governança».
