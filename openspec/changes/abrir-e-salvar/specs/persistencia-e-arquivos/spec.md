## RENAMED Requirements

- FROM: `### Requirement: Exportar`
- TO: `### Requirement: Salvar no aparelho`
- FROM: `### Requirement: Importar`
- TO: `### Requirement: Abrir um arquivo`

## MODIFIED Requirements

### Requirement: Salvar no aparelho
O botão ⤓ SHALL baixar como `.yaml` o texto da aba aberta, com o nome do diagrama: o `options.title`, em minúsculas e com hífens, seguido de `-config` na aba Config. Sem título, o nome é `diagrama` ou `config`.

Fonte: autor, 2026-12-31 (o botão e a aba aberta); o nome do diagrama no arquivo, proposta do agente aceita em 2026-12-31; o sufixo e os nomes sem título, proposta do agente, a confirmar.

#### Scenario: Aba DSL
- **WHEN** o diagrama se chama «Loja virtual», a aba DSL está aberta e o usuário salva
- **THEN** baixa a descrição como `loja-virtual.yaml`
- Teste: `e2e/20-open-save.spec.js`, `tests/app/file-info.test.js`

#### Scenario: Aba Config
- **WHEN** a aba Config está aberta e o usuário salva
- **THEN** baixa a configuração
- Teste: `e2e/20-open-save.spec.js`, `tests/app/file-info.test.js`

### Requirement: Abrir um arquivo
O botão ⤒ SHALL mostrar, dentro do app, os exemplos da aba aberta e, no fim, a opção de escolher um arquivo do aparelho. O arquivo escolhido substitui o texto da aba e atualiza o desenho; um arquivo inválido mostra o erro sem quebrar o app.

Fonte: autor, 2026-12-31; a lista dentro do app, proposta do agente aceita em 2026-12-31.

#### Scenario: Exemplo do servidor
- **WHEN** o usuário toca em ⤒ na aba DSL e num item da lista
- **THEN** o editor e o desenho mostram aquele diagrama
- Teste: `e2e/20-open-save.spec.js`

#### Scenario: Aba Config
- **WHEN** o usuário toca em ⤒ na aba Config
- **THEN** a lista mostra as configurações, e o item tocado vira a configuração do desenho
- Teste: `e2e/20-open-save.spec.js`

#### Scenario: Descrição válida
- **WHEN** o usuário escolhe um arquivo do aparelho com uma descrição
- **THEN** o editor e o desenho mostram a nova
- Teste: `e2e/20-open-save.spec.js`

#### Scenario: Arquivo inválido
- **WHEN** o usuário abre um YAML inválido
- **THEN** o erro aparece e o app continua
- Teste: `e2e/20-open-save.spec.js`

#### Scenario: Sem a lista
- **WHEN** o servidor não entrega os exemplos
- **THEN** a lista diz isso, e ainda dá para escolher um arquivo do aparelho
- Teste: `e2e/20-open-save.spec.js`

## ADDED Requirements

### Requirement: A lista sai dos próprios arquivos
Cada arquivo de `exemplos/diagramas/` e `exemplos/configs/` SHALL aparecer na lista depois de publicado, sem lista mantida à mão. O título é o `options.title`; sem ele, a primeira linha do comentário do começo; sem comentário, o nome do arquivo. A descrição é a primeira frase do resto do comentário.

Fonte: proposta do agente, aceita pelo autor em 2026-12-31; de onde sai o título quando não há `options.title`, proposta do agente, a confirmar.

#### Scenario: Arquivo novo na pasta
- **WHEN** entra um arquivo na pasta e o site é montado
- **THEN** ele está na lista, com o título e a descrição que traz escritos
- Teste: `tests/app/file-info.test.js`, `tests/docs/exemplos.test.js`

### Requirement: Abrir arruma do zero
Abrir um arquivo SHALL arrumar a cena como na primeira vez, sem herdar posições nem pinos da anterior, e enquadrá-la inteira. Um diagrama aberto começa fora de qualquer container e com todas as camadas de visão ligadas.

Fonte: proposta do agente, aceita pelo autor em 2026-12-31; o enquadramento, o container e as camadas de visão, proposta do agente, a confirmar.

#### Scenario: Ida e volta entre configurações
- **WHEN** o usuário abre a config `13-arejada` e depois a `01-padrao`
- **THEN** a cena tem o mesmo tamanho que tinha antes das duas
- Teste: `e2e/20-open-save.spec.js`

#### Scenario: Diagrama aberto de dentro de um container
- **WHEN** o usuário está dentro de um container, com uma camada de visão desligada, e abre outro diagrama
- **THEN** vê o diagrama novo inteiro
- Teste: `tests/app/open-file.test.js`

### Requirement: Desfazer a abertura
Depois de abrir um arquivo, o app SHALL oferecer «Desfazer», que devolve o texto, a vista e o arranjo de antes. A oferta acaba quando o texto aberto é editado, ou quando o usuário a fecha.

Fonte: proposta do agente, aceita pelo autor em 2026-12-31; a devolução do arranjo e o fim da oferta, proposta do agente, a confirmar.

#### Scenario: Voltar ao que estava na tela
- **WHEN** o usuário arrasta um nó, abre um exemplo e toca em «Desfazer»
- **THEN** voltam o texto, e cada nó para perto de onde estava
- Teste: `e2e/20-open-save.spec.js`, `tests/app/open-file.test.js`

#### Scenario: Editar o que abriu
- **WHEN** o usuário muda o texto depois de abrir
- **THEN** «Desfazer» some, para não apagar a edição
- Teste: `tests/app/open-file.test.js`, `e2e/20-open-save.spec.js`
