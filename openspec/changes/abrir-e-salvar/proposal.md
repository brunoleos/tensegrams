# Proposal: abrir e salvar

## Why

O autor, em 2026-12-31: «preciso de mudanças sobre abrir modelo e config, e para salvar em disco depois. Para salvar, o botão deve ser o que aponta para baixo (download). Para carregar, o botão deve ser o que aponta para cima (upload). E hoje, quando quero abrir um dos modelos de teste, nao consigo, porque o botão abre o navegador de arquivos padrão do meu celular, e não os arquivos do servidor.»

A pasta `exemplos/` existe para ele testar no app, e não ia junto quando o site era publicado.

## What Changes

- **BREAKING**: os dois botões trocam de sentido. ⤒ abre; ⤓ salva no aparelho. Os dois agem na aba aberta, DSL ou Config.
- **BREAKING**: ⤒ mostra uma lista dentro do app: na aba DSL, os diagramas de `exemplos/diagramas/`; na aba Config, as configs de `exemplos/configs/`. Cada item tem título e uma linha de descrição, e um toque o carrega. No fim, «Escolher um arquivo do aparelho…» chama o seletor do sistema.
- O título e a descrição saem do próprio arquivo. Um arquivo novo na pasta aparece na lista depois de publicado, sem lista mantida à mão.
- Depois de abrir, o app oferece «Desfazer», que devolve o texto, a vista e o arranjo de antes.
- **BREAKING**: abrir um arquivo arruma a cena do zero, como recarregar a página. Editar o texto continua mexendo pouco nos nós.
- **BREAKING**: o arquivo salvo leva o nome do diagrama, como `loja-virtual.yaml`, e não a data e a hora.

Gravar no servidor fica de fora: o site só entrega arquivos.

## O que quebra

- **DSL e configuração:** nada muda na linguagem.
- **Exemplos:** cada config ganha o título na primeira linha do comentário. A pasta passa a ir para o site.
- **Bancada:** nada.
- **Testes:** os de exportar e importar são reescritos; entram os da lista, do «Desfazer» e do arranjo.
- **Comportamento visível:** quem decorou os botões vai errar uma vez. Abrir um diagrama volta para a cena inteira, com as camadas de visão ligadas, e solta os nós fixados; «Desfazer» devolve tudo.
- **Servidor local:** `npm run serve` gera o índice dos exemplos antes de servir.

## Origem

| Item | Origem |
| :--- | :--- |
| O sentido dos botões; abrir os arquivos do servidor | autor, 2026-12-31 |
| A lista com título e descrição, tirados do arquivo; o arquivo do aparelho no fim dela; o nome do diagrama no arquivo salvo; «Desfazer»; arrumar do zero | proposta do agente, aceita pelo autor em 2026-12-31 |
| Título de um diagrama sem `options.title`, e de toda config: a primeira linha do comentário; sem comentário, o nome do arquivo | proposta do agente, a confirmar |
| Config salva como `<diagrama>-config.yaml`; sem título, `diagrama.yaml` e `config.yaml` | proposta do agente, a confirmar |
| Abrir um diagrama também sai do container aberto, religa as camadas de visão e enquadra a cena; «Desfazer» devolve o arranjo e a câmera, e some quando o texto aberto é editado | proposta do agente, a confirmar |
| O índice é gerado no build e ao servir localmente, e não entra no git | proposta do agente, a confirmar |

## Capabilities

### New Capabilities

### Modified Capabilities
- `persistencia-e-arquivos`: abrir, salvar, a lista dos exemplos, desfazer e arrumar do zero.
- `configuracao`: só a palavra, de «importar» para «abrir».

## Impact

`index.html`, `style.css`, `src/app/` (boot, wiring, pipeline, arquivos), `src/ui/`, `src/store.js`, `scripts/`, `exemplos/configs/`, README, guia dos exemplos.

## Aprovação

- 2026-12-31, autor, à proposta com os cinco pontos (botões, lista, título tirado do arquivo, «Desfazer», arrumar do zero) e à pergunta «Posso seguir com isso, incluindo os dois cuidados?»: «Sim, leve isso à conversa principal para ela implementar».
- Os itens «a confirmar» são detalhes do agente e esperam o autor ver a versão implementada.
- 2026-12-31, autor, à pergunta «Posso publicar (commit e push)?», com a tela do celular: «sim».
