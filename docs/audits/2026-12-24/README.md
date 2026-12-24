# Revisão adversarial das specs do Tensegrams: o que sobreviveu

2026-12-24. Commit `2927cda`, change `adota-openspec` (não aprovado). Oito revisores independentes e dois verificadores, todos Claude Opus 5.6 em esforço extra-alto. Os verificadores receberam 43 afirmações para derrubar: 30 confirmadas, 13 em parte, nenhuma refutada por inteiro. Este é o consolidado; as propostas dele já foram aplicadas na migração, e o que falta está em `openspec/PENDENCIAS.md`. Em `familias/`, os primeiros desenhos das três famílias da prova.

## Veredito

As specs descrevem bem o que existe, mas ainda não podem dirigir o desenvolvimento. Servem de base depois de três correções: dizer a meta, separar o que é decisão do autor e consertar as frases erradas. A revisão também achou defeitos do produto que os documentos davam como resolvidos.

## 1. Meta e direção

| Achado | Correção |
| :--- | :--- |
| Nenhum texto vivo diz se o MVP foi atingido, o que falta nem o que vem depois. A tabela dos quatro critérios, com estado, some na conversão. | Pôr no `config.yaml` os critérios, o estado e o próximo passo |
| O critério 4 (aresta desvia de nó) é dado como cumprido e falha (seção 5). | Requisito fica como meta; o defeito vira o primeiro change |
| As famílias de diagrama que o projeto quer cobrir foram para o arquivo. | Levar a tabela para o README |
| «Se move pouco», «lugar livre», sem limite; nada diz até quantos nós o diagrama deve responder bem. | Limites com o aceite do autor |

## 2. Autoria

| Achado | Correção |
| :--- | :--- |
| `nos` «Container é sempre retângulo» e «O texto cabe dentro da forma», e parte de `containers` «Recolher e expandir», dizem «especificação aprovada», mas não estão na versão aprovada (`0b782f2`). | «Herdada, não confirmada» |
| A decisão do autor «o que muda o significado da descrição é fixo; o que muda só a forma de ver é configuração» virou outra regra em `descricao`. | Devolver o texto do autor |
| 30 dos 121 requisitos têm como única fonte uma sigla que o próprio change extingue. | «Herdada, não confirmada»; aceite em bloco |
| Seis requisitos «registrada em» já estavam declarados como a confirmar. | Aceite um a um |

## 3. Coerência e fidelidade

Cerca de 88% das regras antigas passaram fiéis; o DECISOES, inteiro.

| Frase errada | Correção |
| :--- | :--- |
| `descricao`: «sempre o mesmo diagrama» contradiz a edição que parte das posições atuais. | «Posicionada do zero, …»; a ordem dos blocos de regiões decide qual rígida vence |
| `arestas`: ortogonal desviado «todos os trechos horizontais ou verticais»; curva sempre perpendicular. | Ressalvar o toco e o ângulo da ponta |
| `pontas-de-aresta`: perdeu «(o ângulo não se aplica)» em `mode: rigid`. | Devolver |
| `persistencia-e-arquivos`: «tudo o que foi escolhido volta». | Listar o que volta e o que não volta |
| `posicionamento`: ao recolher, os outros se reorganizam; `containers`: nada fora se move. | Reorganizar só dentro do subdiagrama |
| `posicionamento`: ao reabrir, «os nós não se movem». | «Quase não se movem», com o limite do teste |
| `regioes`: âncora «de peso 1 não recua». Pela fórmula do peso, recua 25% diante de um nó comum. | Seguir a fórmula |
| `precedencia`: «a declarada por último». | «A última do bloco `regions:`» |
| `precedencia`: «cada regra que ficou de fora SHALL virar aviso»; o motor só avisa região rígida, ordem e sobreposição. | Dizer quais |
| `navegacao`: «60% dela». | «60% da largura ou da altura» |
| Precedência «nó > ponta > texto», aceita pelo autor, ficou fora das specs. | Incluir |
| `medidas`: variável cita `id.width`; zero vale sempre; mínimo de 9 × 3 linhas em toda forma. | Ajustar ao código |
| `posicionamento`: a bancada mede os quatro critérios. Não mede o desvio. | Medir, ou dizer três |

Leituras forçadas, descartadas: `visoes` × `containers` sobre aresta de ponta escondida; «número menor fica antes» na ordem.

## 4. Completude, qualidade e concisão

| Achado | Correção |
| :--- | :--- |
| Um desenvolvedor só com o `openspec/` escreveu quatro diagramas: um funcionou. Falta onde escrever atributos de aresta e os nomes dos parâmetros das regiões. | Declarar o README como a referência da sintaxe, no `config.yaml` |
| 18 dos 216 cenários têm contraexemplo no código (contagem dos revisores). | Corrigir a frase, ou abrir change quando o errado é o código |
| Dos 216, 170 têm teste que prova o cenário, 28 em parte e 18 não têm. Em sete, os verificadores confirmaram que a regra pode quebrar com o teste verde. | Trocar por «sem teste» e escrever os testes |
| De 35% a 50% dos requisitos prometem algo que nenhum cenário deles cobre (amostra de 20). | Completar ao mexer em cada regra |
| 10,5 mil palavras, contra 9,8 mil de ESPECIFICACAO e REQUISITOS; 15% a 18% cortável. | Cortar repetições; não é urgente |
| O vocabulário sumiu; «sessão» e «camada» têm mais de um sentido. | «Camada de visão» ou «camada de sobreposição» sempre por extenso |

## 5. Governança

| Achado | Correção |
| :--- | :--- |
| Os documentos seriam apagados antes de S6, V5 e as pendências serem escritas. | Escrever antes |
| Uma pergunta ao autor não cabe num change: reprova a validação, ou declara que nada muda. | `openspec/PENDENCIAS.md`, uma lista em ordem de prioridade |
| O CLI arquiva um change com tarefas abertas e sem aprovação registrada. | Linha «Aprovação» com a fala e a data; CI com `validate --archived` |
| «Direto na main», «mutação ao mexer no motor» e «critério sem teste ganha teste» perdem o lugar. | Três linhas no `AGENTS.md` |
| Ciclo completo para mudança pequena. | Change só quando muda regra, DSL, configuração ou comportamento visível |
| README e cabeçalho do `AGENTS.md` apontam para motor trocável e pastas que não existem. | Corrigir junto |

## 6. Defeitos do produto

| Defeito | Uso | Conferido |
| :--- | :--- | :--- |
| Aresta passa sobre nó alheio, em repouso, sem aviso: 15 de 20 cenas com 20 nós. Os nós assentam a 22–24 unidades um do outro e o desvio exige 24. Com a folga do desvio em 11,5, em vez de 12, os casos caíram de 35 para 1 em 14 cenas. | comum | no app |
| A barra de espaço não funciona no texto da Config, e `f`, `+` e `-` mexem na câmera. | comum | no app |
| Com o YAML da Config quebrado, tocar em `+ chave` no painel apaga a configuração inteira. | possível | no app |
| Recarregar muda o arranjo que o usuário via (219 unidades no exemplo `containers`). | comum | no app |
| Entrar e sair de um container desloca a cena de fora (167 em média). | comum | nos módulos do app |
| Recolher um container, numa cena já editada, desloca o que está fora (116, contra 10 do controle). | comum | nos módulos do app |
| A fixação se perde ao esconder e mostrar a camada, ou ao recolher. | possível | no app (camada) |
| Laços somem ao desligar uma camada ou recolher um container sem relação com eles. | possível | no app (camada) |
| `damping: 0,9`, com vírgula, produz posições inválidas que sobrevivem à correção; só recarregar resolve. | possível | nos módulos do app |
| P8 furada na configuração: `edgeRestLength`, `collisionPadding`, `velocityCap` e `restSpeed` aceitam número solto. | raro | nos módulos do app |
| Chave desconhecida na configuração não avisa. | possível | nos módulos do app |
| Desligar a camada de uma aresta não a esconde. | possível | nos módulos do app |
| A ponta do laço não toca o contorno do losango nem da estrela. | possível | nos módulos do app |
| `size` pequeno num container reduz o conteúdo a quase zero, sem aviso. | possível | nos módulos do app |
| Certas combinações de regras rígidas fazem a cena fugir milhares de unidades. | raro | nos módulos do app |
| A tecla `0` dá erro interno. | possível | no app |
| A guarda de P7/P8 não vê número solto em DSL montada em texto: 11 linhas em 5 arquivos de teste. | — | no teste |

## 7. O que só o autor decide

1. A meta: critérios do MVP com que limites, e o que vem depois.
2. Recarregar preserva o arranjo ou refaz do zero?
3. Entre ordem e região rígida, quem vence? Hoje, a ordem.
4. No arrasto padrão, o nó preso à âncora a acompanha ou espera soltar? Hoje, espera.
5. Âncora no próprio container: o centro do container desenhado, o centro do conteúdo (hoje) ou cortar?
6. Um filho fixado mantém o lugar na tela ou o lugar entre os irmãos? Hoje, entre os irmãos.
7. No estilo reto, a aresta desviada pode virar trechos horizontais e verticais? Hoje, vira.
8. Chave desconhecida na configuração deve avisar, como na descrição?
