# Design: adota o OpenSpec como governança

## Context

Motivo e escopo em proposal.md. O código cita as siglas antigas em 64 arquivos, e um teste impede que os documentos citem arquivo inexistente; essa garantia precisa sobreviver à conversão.

## Goals / Non-Goals

**Goals:**
- Uma regra em um lugar só, com fonte e teste.
- Nenhum motivo, medida ou decisão perdido.
- O que espera o autor visível numa lista só, em ordem de prioridade.

**Non-Goals:**
- Mudar o produto ou decidir qualquer pendência.
- Mudar o sentido das regras do autor. O que muda no processo foi pedido por ele.

## Decisions

### Decisão antiga vira change arquivado, com o texto original
O `design.md` de cada um traz o trecho literal do DECISOES ou da parte da ESPECIFICACAO que não é regra. Um script conferiu que toda linha tem destino. Reescrever em prosa nova foi rejeitado, porque perderia medidas e motivos. Eles usam `skip_specs`: são registro, e o que vale está nas specs.

### Teste por cenário, não por funcionalidade
O REQUISITOS listava os testes por funcionalidade, e uma marca ✅ podia esconder um critério sem teste. Ligar cada cenário ao seu arquivo, e conferir se o teste falharia, mostrou 23 cenários sem teste. Catorze ganharam teste nesta migração, quase todos em `tests/layout/spec-rules.test.js`; restam nove. A linha «- Teste:» fica no fim do cenário porque a descrição do requisito tem limite de 500 caracteres.

### O nome do requisito é o identificador
Siglas repetiam: P7 era «sem posição absoluta» e «qualidade medida»; M1 a M4 eram critérios do MVP e regras de medida. Só P7 e P8 continuam, porque o autor as usa para as premissas.

### Spec só tem o que vale hoje
As decisões de 2026-12-24 que mudam o app estão em `colecao-de-prova`, em `legivel-primeiro` e na lista de pendências, não aqui. Onde o app descumpre uma regra que continua valendo, a spec mantém a regra e o defeito vai para `openspec/PENDENCIAS.md`. Exemplo: a aresta que passa sobre nó alheio.

### Contradições entre os documentos, resolvidas pelo código e pelos testes

| Documento | Dizia | Vale |
| :--- | :--- | :--- |
| REQUISITOS F-0008 A1 | o HUD mostra o nível de zoom | mostra o lugar |
| REQUISITOS F-0021 A5 | citar o tamanho de um container com filhos avisa | só avisa citado de dentro; de fora, vale |
| ESPECIFICACAO O3 | a ordem não vale para container com filhos | vale |
| REQUISITOS F-0002 A3 | separa nós que compartilham camada de colisão | separa todos, salvo camada de sobreposição em comum |
| REQUISITOS F-0005 A5, ESPECIFICACAO 11.1 | `nodeLayers` avisa a migração | cai no aviso de chave desconhecida |
| REQUISITOS F-0002 A4 e F-0020 A9 | a coesão de container é uma região interna | saiu com a escala aninhada; só o atrator central é |
| REQUISITOS F-0009 A8 | coberto por teste | nenhum teste cobre; provado à mão no motor |
| `e2e/27-loop.spec.js` | cita F-0003 A6 | o critério era o A5 |
| ESPECIFICACAO A8 | aresta de container recolhido segue a regra dela | ao recolher, sempre termina no container |
| ESPECIFICACAO R3b | âncora de peso 1 não recua | recua um quarto diante de um nó de peso padrão |

### Fontes
Trinta e sete regras vêm de documentos antigos sem decisão do autor uma a uma. Ele as aceitou em bloco em 2026-12-24, e a fonte diz isso: «herdada, aceita em bloco». Duas regras de forma do nó citavam por engano a especificação aprovada, e o critério do autor sobre o que é configuração tinha mudado de sentido; os dois erros foram corrigidos.

### Revisão adversarial
Oito revisores e dois verificadores examinaram o rascunho em 2026-12-24. Corrigido por causa deles: cerca de vinte frases que não batiam com o código ou entre si, a ordem das tarefas (as pendências antes de apagar documentos), os testes citados que não provavam o cenário (os «sem teste» foram de 12 para 23 antes dos testes novos) e as perguntas ao autor, que não cabem no formato de change. Relatório em `docs/audits/2026-12-24/`.

### Governança em seis regras
O autor achou exagero rodar o E2E antes do push, e era mesmo repetido: 10 minutos local e outros 10 no CI, que só publica o site se passar. Nas 30 últimas execuções do CI, as duas falhas foram de infraestrutura. Escolha dele: «Seis regras, E2E só no CI». Alternativas rejeitadas: E2E só quando pedido, que poderia publicar algo quebrado, e manter o gate.

### Entrevista com o autor, 2026-12-24
Escolhas dele. Entre aspas, o que escreveu com as próprias palavras.

| Assunto | Decisão |
| :--- | :--- |
| Meta | É pesquisa, não produto |
| Pergunta | Descrever só com relações, e um motor físico achar um bom arranjo |
| Prova | Coleção real mais o veredito dele; só diagramas públicos; três de quatro por família; até 30 nós |
| Famílias | Fluxograma, arquitetura e máquina de estados; classe UML logo depois |
| Primeira rodada | Reprovou os três desenhos |
| O que a descrição pode conter | Tudo, medindo o custo |
| Ordem do fluxograma | Escreve-se a ordem; a aresta segue sem direção |
| Texto da aresta | «o texto deve se comportar como um nó, e impedir sobreposição por qualquer nó.» Fica entre os dois nós |
| Arestas pela mesma linha | «não sei como resolver isso. Preciso de novas ideias e experimentos.» Vai a concurso, com as quatro ideias |
| Texto contra região rígida | Os nós cedem; e, em geral, ninguém cobre ninguém |
| Dois nós fixados à mão | A mão vence |
| Container | Cresce até o conteúdo caber; recolhido, encolhe para um nó |
| Regra das regras | Mão, legível, fiel, compacto, estável: «quero adotar compacto antes de estavel» |
| Linha passiva ou que empurra | «isso merece pesquisa, entre 1 e 2.» |
| Parte de produto | Congelada |
| Recarregar | O diagrama volta como estava |

Aceitou também, em bloco: a ordem vence a região rígida; no arrasto padrão, o nó preso espera soltar; a âncora de peso 1 segue a fórmula do peso; o filho fixado guarda o lugar entre os irmãos; sai a âncora no próprio container; a configuração passa a avisar; a prova julga o desenho feito do zero; o corte seco vale até a pesquisa responder; change só para mudança de regra, linguagem, configuração ou comportamento visível.

### Decisões que só existiam na conversa
A sessão da nuvem em que o projeto foi feito guardava falas do autor que nenhum documento registrou. Elas estão no change arquivado `2026-12-15-rumo-depois-das-familias`.

## Risks / Trade-offs

- [Uma regra perder nuance ao virar requisito curto] → a ESPECIFICACAO e o REQUISITOS seguem no git, no commit `2927cda`, e o autor revisa as specs antes do corte.
- [Outra sessão editar os documentos antigos durante a conversão] → só uma sessão trabalha no repositório até o corte.
- [O CLI do OpenSpec muda de formato] → versão fixada em 2.4.2.

## Siglas antigas

| Sigla antiga | Spec | Requisito |
| :--- | :--- | :--- |
| P7, E1, F-0020 A13 | `premissas` | Nenhuma posição absoluta (P7) |
| P8 | `premissas` | Nenhuma dimensão em pixels (P8) |
| F-0021 A10 | `premissas` | Toda DSL do projeto respeita as premissas |
| Exceções da seção 1.1 | `premissas` | Posição e pixel só existem fora da descrição |
| F-0001 A1, F-0001 A2 | `descricao` | A descrição vira diagrama |
| F-0001 A3 | `descricao` | Topologia declarada em conexões |
| F-0001 A4, F-0001 A5 | `descricao` | Erro de YAML não apaga a cena |
| F-0001 A6 | `descricao` | Avisos visíveis |
| F-0017 A1, F-0017 A2, F-0020 A10, F-0025 A6, F-0005 A6 | `descricao` | Chave que não existe só avisa como desconhecida |
| E3 | `descricao` | Mesma descrição, mesmo diagrama |
| E4 | `descricao` | Descrição e configuração são separadas |
| M1 (seção 3.4), F-0021 A8 | `medidas` | Comprimento cita uma referência |
| M2 (seção 3.4), F-0021 A7, A4 | `medidas` | Espessura é contada em bordas |
| M3 (seção 3.4), F-0021 A1 | `medidas` | Variáveis |
| M4 (seção 3.4), F-0021 A2 | `medidas` | Expressões |
| M5 (seção 3.4), N3, F-0021 A3 | `medidas` | Tamanho automático pelo texto |
| F-0021 A4 | `medidas` | Tamanho declarado |
| M6 (seção 3.4), F-0021 A5 | `medidas` | Todo tamanho é conhecido antes do posicionamento |
| M7 (seção 3.4), F-0021 A6 | `medidas` | Erro de medida não derruba o diagrama |
| M8 (seção 3.4), F-0021 A9 | `medidas` | Comprimentos da configuração |
| N1, N2, F-0024 A1 | `nos` | A forma desenhada é a declarada |
| F-0024 A2 | `nos` | O texto cabe dentro da forma |
| F-0024 A5 | `nos` | Container é sempre retângulo |
| N4, F-0024 A4 | `nos` | O nó ocupa a caixa mais a folga |
| N6, F-0023 A5 | `nos` | Detalhe que só aparece de perto |
| A1, V1 | `arestas` | Aresta liga dois nós pelo contorno |
| A2, F-0016 A1 | `arestas` | Aresta não tem direção |
| A3, F-0016 A2, F-0016 A3 | `arestas` | Estilos de ponta |
| A6 | `arestas` | Arestas paralelas |
| A5 | `arestas` | Texto na aresta |
| A9, V3, F-0003 A1, F-0003 A2 | `arestas` | Estilo do traçado |
| F-0003 A3 | `arestas` | Curva com tangentes para fora |
| F-0003 A4 | `arestas` | Cantos arredondados |
| A7, F-0003 A5, F-0003 A6 | `arestas` | Laço |
| F-0025 A1, F-0024 A3, V6 | `pontas-de-aresta` | A ponta toca o contorno da forma |
| F-0025 A2 | `pontas-de-aresta` | Ângulo de chegada |
| F-0025 A3 | `pontas-de-aresta` | Chegada em cada estilo |
| F-0025 A4 | `pontas-de-aresta` | Colisor da ponta |
| F-0025 A5 | `pontas-de-aresta` | Configuração da ponta em três níveis |
| V2, F-0005 A3, M4 (critério do MVP) | `desvio-de-nos` | A aresta desvia de nó alheio |
| S4 | `desvio-de-nos` | Camada de sobreposição libera a aresta |
| V4, P2 (seção 4) | `desvio-de-nos` | O desvio acompanha o movimento |
| C1, C6, F-0004 A1 | `containers` | Container nasce da referência dos membros |
| F-0004 A2 | `containers` | Título do container |
| C2, C7, F-0022 A1 | `containers` | Tamanho do container |
| C3, P10, F-0022 A2, F-0022 A3 | `containers` | Conteúdo enquadrado no interior |
| C2a, F-0022 A4 | `containers` | O que acontece dentro não move fora |
| C4, F-0020 A12 | `containers` | O container é um corpo no diagrama de cima |
| C5, F-0004 A3 | `containers` | Recolher e expandir |
| F-0004 A4 | `containers` | Entrar num container |
| C2b, F-0022 A6 | `containers` | Escala da aresta |
| C2c, F-0022 A9 | `containers` | Conteúdo nasce virado para os vizinhos |
| E2, P1 (seção 4), F-0002 A1, F-0002 A4 | `posicionamento` | Um motor único, iterativo e visível |
| P3 (seção 4) | `posicionamento` | O diagrama para sozinho |
| P5 (seção 4), M3 (critério do MVP) | `posicionamento` | Editar mexe pouco no resto |
| M2 (critério do MVP) | `posicionamento` | Poucos cruzamentos |
| P7 (seção 4) | `posicionamento` | Qualidade medida na bancada |
| P4 (seção 4) | `posicionamento` | Estratégia é configuração do motor |
| R6a, F-0020 A9 | `posicionamento` | Atrator central relativo à cena |
| S1, F-0005 A1, F-0002 A3, M1 (critério do MVP) | `sobreposicao` | Ninguém se sobrepõe por padrão |
| S2 | `sobreposicao` | Membro fica sobre o próprio container |
| S3 | `sobreposicao` | Camada de sobreposição |
| S3a, F-0005 A4 | `sobreposicao` | A sobreposição se decide em cada subdiagrama |
| S5, F-0005 A2 | `sobreposicao` | O peso divide a separação |
| F-0005 A5 | `sobreposicao` | Peso fora da faixa |
| R4, F-0020 A1 | `regioes` | Zonas de uma região |
| F-0020 A2 | `regioes` | Entrada do nó na região |
| R6, F-0020 A5 | `regioes` | Toda região tem âncora |
| R1, R2, R3, F-0020 A3 | `regioes` | Força linear e limitada |
| R3a, T1, T2, F-0020 A4 | `regioes` | Região rígida |
| F-0002 A2, F-0020 A14 | `regioes` | Nó fixo em relação a outro |
| R3b, F-0020 A11 | `regioes` | Ação e reação |
| F-0020 A6 | `regioes` | Alvo da região |
| R5 | `regioes` | Regiões não interagem entre si |
| T3 | `regioes` | Alinhar é estar numa reta rígida |
| O1, O2, O3, O4, F-0020 A7 | `regioes` | Ordem dentro de uma região |
| 6.1, Pertinência, F-0020 A16, F-0022 A7 | `regioes` | A região pertence a um container |
| F-0020 A8 | `regioes` | Região desenhada |
| Seção 9 | `precedencia` | Ordem de precedência |
| R7 | `precedencia` | A última região rígida vence |
| T4, F-0020 A15 | `precedencia` | Regra impossível avisa e não trava |
| P6 (seção 4), F-0009 A1 | `arrasto` | Soltar devolve o nó às forças |
| N5, F-0009 A6, F-0009 A7 | `arrasto` | Fixar é um gesto explícito |
| 11.9 | `arrasto` | Fixar não altera a descrição |
| F-0009 A2, F-0009 A5 | `arrasto` | O resto espera ou acompanha |
| F-0009 A3, F-0009 A4 | `arrasto` | Arrastar o container leva o conteúdo |
| F-0009 A8 | `arrasto` | Nó com ponto rígido volta ao ponto |
| F-0022 A5 | `arrasto` | Arrasto dentro de um container |
| F-0006 A1, F-0006 A2 | `visoes` | Filtro por camada |
| F-0006 A3 | `visoes` | Nós sem camada |
| A8, F-0006 A4, F-0006 A5 | `visoes` | Aresta de nó escondido |
| P9 | `navegacao` | O zoom é uma câmera |
| F-0008 A4, F-0022 A8 | `navegacao` | Detalhe conforme o tamanho na tela |
| P11, F-0023 A1 | `navegacao` | A interface diz onde se está |
| F-0008 A3, F-0023 A2, F-0023 A6 | `navegacao` | Ajustar |
| F-0023 A3 | `navegacao` | Tamanho de leitura |
| F-0023 A4 | `navegacao` | Limite de aproximação |
| F-0008 A1, F-0008 A2, F-0019 A3, F-0019 A4 | `navegacao` | Mover e aproximar |
| F-0007 A1, F-0007 A2, F-0004 A5 | `interface` | Seleção |
| F-0007 A3, F-0007 A4, F-0007 A5 | `interface` | Ações do elemento selecionado |
| F-0010 A1, F-0010 A4 | `interface` | Abas do editor |
| F-0010 A2, F-0010 A3 | `interface` | Destaque de sintaxe |
| F-0012 A1, F-0012 A2 | `interface` | Temas |
| F-0014 A1, F-0014 A2, F-0014 A3 | `interface` | Largura do editor |
| F-0019 A1, F-0019 A2 | `interface` | Arranjo no celular |
| F-0011 A1, F-0011 A2 | `configuracao` | Dois modos, um estado |
| F-0011 A3, F-0011 A4 | `configuracao` | Editar chaves pelo painel |
| F-0011 A5 | `configuracao` | Só o que o motor lê |
| F-0013 A1, F-0013 A2 | `persistencia-e-arquivos` | Estado restaurado ao recarregar |
| F-0013 A3, F-0013 A4 | `persistencia-e-arquivos` | Estado antigo ou quebrado não impede abrir |
| F-0015 A1, F-0015 A2 | `persistencia-e-arquivos` | Exportar |
| F-0015 A3, F-0015 A4, F-0015 A5 | `persistencia-e-arquivos` | Importar |
| F-0018 A1, F-0018 A2 | `depuracao` | Camada de depuração |
| F-0018 A3, F-0018 A4 | `depuracao` | Pacote de depuração |
| S6 | `openspec/PENDENCIAS.md`, Adiado | — |
| V5 | substituída por `legivel-primeiro` | — |
