# Placar da prova

As máquinas barram o que é objetivo; só o autor aprova. Um diagrama barrado não chega a ele. A família responde «sim» com três dos quatro aprovados na mesma versão.

| | Diagrama | Linha de base, `a9e95eb` | `cb57055` | `89b92f1` | `0899114` | `bcdfcbe` | `aresta-e-um-cabo` | Textos que somem | Custo: relações e números | Veredito do autor |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| [A1](resultados/aresta-e-um-cabo/A1.png) | Componentes de um cluster Kubernetes | 4 arestas sobre nó | 4 arestas sobre nó | 4 arestas → 15 textos que não aparecem | **passa** | **passa** | **passa** | 15 | 0 e 0 |  |
| [A2](resultados/aresta-e-um-cabo/A2.png) | Componentes da API de um banco (exemplo do modelo C4) | 7 textos encobertos, 7 arestas sobre nó | 6 textos encobertos, 10 arestas sobre nó | 20 textos que não aparecem | **passa** | **passa** | **passa** | 10 | 0 e 0 |  |
| [A3](resultados/aresta-e-um-cabo/A3.png) | Airflow distribuído | 3 textos encobertos, 1 aresta sobre nó | 3 textos encobertos, 1 aresta sobre nó | **vai ao autor** (15 → 8 cruzamentos) | **passa** | **passa** | **passa** | – | 0 e 0 |  |
| [A4](resultados/aresta-e-um-cabo/A4.png) | Loja de demonstração do OpenTelemetry | 38 textos encobertos, 29 arestas sobre nó | 35 textos encobertos, 29 arestas sobre nó | 67 textos que não aparecem (cruzamentos caem, 53 → ~10–54, ver nota) | não assentou em 25 s | **passa** | **passa** | – | 0 e 0 |  |
| [E1](resultados/aresta-e-um-cabo/E1.png) | Conexão TCP | 15 textos encobertos | 16 textos encobertos | **vai ao autor** | **passa** | **passa** | **passa** | – | 0 e 0 |  |
| [E2](resultados/aresta-e-um-cabo/E2.png) | Cliente DHCP | 14 textos encobertos, 2 arestas sobre nó | 16 textos encobertos, 2 arestas sobre nó | nó sobre nó: init e bound (14 → 5 cruzamentos) | nó sobre nó: init e bound; texto encoberto: «DHCPOFFER, DHCPACK, DHCPNAK/Discard» (bound – bound) sob init; aresta sobre nó: bound – bound sobre init | nó sobre nó: init e bound (e o texto e a aresta do laço de bound) | **passa** | – | 0 e 0 |  |
| [E3](resultados/aresta-e-um-cabo/E3.png) | Vida de uma PEP | **passou** | **passou** | **vai ao autor** | **passa** | **passa** | **passa** | – | 0 e 0 | **Reprovado** ¹ |
| [E4](resultados/aresta-e-um-cabo/E4.png) | Vida de um pull request do Python | 8 textos encobertos, 1 aresta sobre nó | 8 textos encobertos, 1 aresta sobre nó | **vai ao autor** | **passa** | **passa** | **passa** | – | 0 e 0 |  |
| [F1](resultados/aresta-e-um-cabo/F1.png) | Que token usar para acessar a API do GitLab | 2 textos encobertos | 1 texto encoberto | **vai ao autor** | **passa** | **passa** | **passa** | – | 41 e 1 |  |
| [F2](resultados/aresta-e-um-cabo/F2.png) | Perguntas sobre tabagismo numa avaliação de risco de pulmão (NHS) | 1 texto encoberto | 1 texto encoberto | **vai ao autor** | **passa** | **passa** | **passa** | – | 27 e 1 |  |
| [F3](resultados/aresta-e-um-cabo/F3.png) | Revisão de uma API nova no .NET | 2 textos encobertos | 1 texto encoberto | **vai ao autor** | **passa** | **passa** | **passa** | – | 25 e 1 |  |
| [F5](resultados/aresta-e-um-cabo/F5.png) | Execução semanal que atualiza princípios (GitLab) | 2 textos encobertos | **passou** | 11 textos que não aparecem | **passa** | **passa** | **passa** | 11 | 40 e 2 | **Reprovado** ² |

Vereditos do autor, sobre `cb57055`:

1. E3, 2026-12-24: «setas e arestas se cruzando, pouco espaço para arestas, aresta não conecta à base das setas.»
2. F5, 2026-12-24: «endpoints sem espaço adequado para caber a seta e uma pequena aresta, setas se conectando a pontos estranhos na forma e com inclinação estranha, arestas sem gap com alguns nós parecendo que passa por cima da borda do nó, arestas da decisão deveriam sair uma de cada lado e nao juntas da parte de baixo do losango.» E, sobre os nós sem texto: «realmente fica estranho um nó sem exibir texto.»

- **Entre as duas versões** só mudou a escolha da face de saída da aresta (`cb57055`). Na linha de base, linhas e setas passavam por trás do próprio nó.
- **`89b92f1`** tira a sobreposição depois das regras: entre 18 e 4, em 80 cenas ao acaso, as que fugiam; A3 cai de 15 para 8 cruzamentos. **A prova é sensível à carga da máquina** (o desenho é por quadro, e a máquina compartilhada roda perto de 15 de carga em 2 núcleos): os cruzamentos de A4 variam de 10 a 54 conforme os quadros que cabem nos 25 s, e F1 às vezes estoura o tempo de assentamento. Os números de A4 e F1 nesta coluna são indicativos; a medida firme é a de fuga (sem navegador) e a suíte unit.
- **Textos que somem** são os que o app esconde no primeiro desenho, por ficarem pequenos demais. Contam e não barram: esconder texto pequeno no zoom é feature (autor, 2026-12-26). Em `89b92f1` ainda barravam, por leitura errada do agente. Seta escondida atrás de um nó barra.
- **Medidas completas** (trecho em comum, cruzamentos, menor ângulo) em `resultados/<versão>/resultado.json`.
- **O que faltou à linguagem:** não há forma de cilindro nem de cápsula; bancos de dados e terminais saíram como retângulo.

O veredito se escreve na tabela com a data, a versão e as palavras do autor.
- **Em `0899114`** os containers têm tamanho natural, e nenhuma das doze cenas esconde texto. A4 assentou logo depois do limite de 25 s, com a máquina carregada; sem navegador, assenta em 449 passos. Os vereditos de E3 e F5 valem para `cb57055` e esperam nova leitura.
- **Em `bcdfcbe`** a ponta vem antes da rota: contatos por forma, filas, e o texto junto do destino. A4 assenta em 22 s e passa pela primeira vez. Só E2 continua barrado, por um defeito do motor. A2, A4 e F2 ainda têm arestas que correm juntas, assunto do concurso de roteamento. A cena F5 nos três modos está em [F5-modos.png](resultados/bcdfcbe/F5-modos.png). O autor viu esta versão em 2026-12-29: «Está ficando muito bom, mas ainda temos um caminho a respeito da legibilidade, roteamento de arestas e posicionamento dos nós». Falou do conjunto: nenhuma cena está aprovada.
- **Em `aresta-e-um-cabo`** a aresta puxa os nós, o texto desliza na linha, e as linhas do mesmo corredor se separam. É a primeira versão em que as doze cenas passam pelas máquinas: em E2, `init` e `bound` não se cobrem mais. As imagens foram feitas com espera de 200 s, porque a máquina estava com carga de 15 a 25; com os 25 s de sempre, A1 e A4 não assentavam, nem nesta versão nem na anterior. As medidas de legibilidade, antes e depois, estão na [proposta](../../openspec/changes/archive/2026-12-29-aresta-e-um-cabo/proposal.md). O autor viu esta versão em 2026-12-29 e concordou com o que não ficou bom (cruzamentos em A4, títulos de container riscados, linhas sobrepostas em `straight`): «em geral está melhorando». Falou do conjunto: nenhuma cena está aprovada.
