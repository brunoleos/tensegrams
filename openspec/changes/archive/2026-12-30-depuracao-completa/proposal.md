# Proposal: a depuração mostra tudo o que a DSL diz

## Why

O autor, em 2026-12-30: «não esqueça de adicionar os debugs visuais. vi que muitas features ainda não possuem». Hoje a depuração desenha só a caixa de colisão das folhas e as camadas de sobreposição. Container, região, âncora, ordem, contato, ângulo, toco, espaço do texto, peso, força e regra que cedeu não aparecem em lugar nenhum. Dentro de um container reduzido, a folga desenhada nem é a verdadeira: ela ignora a escala.

## What Changes

O botão «Debug» passa a abrir uma fila de camadas, cada uma ligada e desligada por si:

| Camada | O que mostra |
| :--- | :--- |
| Caixas | corpo e folga de nós, containers e textos; camadas de sobreposição; peso; nó fixado |
| Containers | cabeçalho, título, folga interna e escala do conteúdo |
| Regiões | toda região, mesmo sem `draw`: núcleo, alcance, âncora, quem ela alcança e se está cumprida; a ordem |
| Pontas | contatos possíveis, o usado, a perpendicular, o ângulo, o toco e o espaço |
| Rotas | a linha antes do arredondamento, os vértices, os controles da curva; o modo e o raio de quem foge da config |
| Textos | o lugar que o motor reservou e o lugar em que o texto ficou |
| Forças | o que cada cabo, região e contato puxa ou empurra; o centro da cena |
| Conflitos | nós e regras que não puderam valer |
| Nomes | id, camadas de visão e `onHidden` |

- Com um nó selecionado, «Pontas», «Rotas» e «Forças» mostram só o que é dele.
- Um teste exige que toda chave da DSL apareça no desenho ou em alguma camada.
- Ligar a depuração deixa de reiniciar o motor: hoje a cena é refeita, e os nós podem andar.

## O que quebra

- **DSL, configuração, exemplos e bancada:** nada.
- **Testes:** os de `e2e/15-debug-overlay.spec.js` continuam valendo; entram `tests/renderer/debug.test.js` e novos casos no E2E.
- **Comportamento visível:** só com «Debug» ligado. A caixa dentro de um container reduzido passa a ter a folga certa, e containers e textos ganham caixa.

## Origem

| Item | Origem |
| :--- | :--- |
| Completar a depuração visual | autor, 2026-12-30 |
| As nove camadas, o que cada uma mostra e o filtro pelo nó selecionado | proposta do agente, a confirmar |
| O teste de que nada ficou de fora | proposta do agente, a confirmar |

## Capabilities

### New Capabilities

### Modified Capabilities
- `depuracao`: a camada de depuração cobre toda a DSL e se divide em partes.

## Impact

`src/renderer/debug.js` no lugar de `collision-debug.js`; `src/layout/{compile-world,nested}.js`, que passam a contar o que sabem; `src/app/`, `src/store.js`, `index.html`, `style.css`; README. A spec `depuracao` está congelada desde 2026-12-24; o pedido do autor a reabre para isto.

## Aprovação

Pedido do autor em 2026-12-30: «não esqueça de adicionar os debugs visuais. vi que muitas features ainda não possuem». Os itens «a confirmar» esperam que ele veja o resultado.

- 2026-12-30, autor, à pergunta «posso fazer commit e push da suíte e dos debugs?»: «sim para tudo».
- 2026-12-30, autor, à pergunta «as nove camadas servem como estão?»: «Aprovo suas recomendações. Continue.» Com isso, os itens «a confirmar» ficam aceitos.
