# Tasks

## 1. Base e conversão

- [x] 1.1 Iniciar o OpenSpec no escopo do projeto, em pt-BR, e conferir que nada foi gravado fora do repositório
- [x] 1.2 Escrever `openspec/config.yaml` com a meta, a regra das regras, as premissas e as regras da fase de POC, e conferir com `openspec validate --all --strict`
- [x] 1.3 Converter cada decisão do DECISOES num change arquivado e conferir por script que nenhuma linha ficou sem destino
- [x] 1.4 Escrever as 19 specs, corrigi-las pela revisão adversarial e conferir por script que toda regra antiga tem destino e todo teste citado existe
- [x] 1.5 Escrever `openspec/PENDENCIAS.md`, com o texto das regras S6 e V5, antes de apagar qualquer documento

## 2. Revisão do autor

- [x] 2.1 O autor revisa as specs e aprova «O que quebra»; conferir que «## Aprovação» do proposal traz a data e a fala dele

## 3. Guardas

- [x] 3.1 Trocar `tests/docs/requisitos.test.js` por `tests/docs/specs.test.js`, que lê as specs principais e as dos changes abertos: todo requisito tem fonte num dos formatos aceitos, todo cenário cita um teste que existe ou diz «sem teste», e nenhum nome se repete; conferir que ele falha em cada caso
- [x] 3.2 Fazer `tests/docs/p8-guard.test.js` varrer `openspec/`, trechos entre crases e DSL montada em texto dentro dos testes; corrigir as 11 linhas que hoje escapam e conferir que ele falha com `anchor: scene` e com um número solto
- [x] 3.3 Fixar `@fission-ai/openspec` 2.4.2 como dependência de desenvolvimento e rodar `validate --all --strict` e `validate --archived` no job `test` do CI, com a telemetria desligada; conferir que uma spec sem cenário reprova

## 4. Testes que faltam

- [x] 4.1 Cobrir os comportamentos já provados no motor e ainda «sem teste» (ponto rígido depois de solto, soma de forças, containers na mesma camada de sobreposição, exemplos sem avisos, dois nós fixados, ordem contra região rígida, pesos da âncora, modo `flow`, arestas passivas por padrão, alcance da região da raiz) e trocar o «sem teste» deles nas specs

## 5. Referências e corte

- [x] 5.1 Trocar as citações aos três documentos e às siglas em `src/`, `tests/`, `e2e/` e `bench/` pelo nome da spec, pela tabela do design; conferir com `git grep` que não sobrou nenhuma
- [x] 5.2 Reescrever o `AGENTS.md` em seis regras, com o E2E só no CI, e apagar do cabeçalho as pastas que não existem; conferir que cada regra do autor continua lá ou saiu a pedido dele
- [x] 5.3 No README: declarar que ele é a referência da sintaxe, completar os padrões que faltam, levar para lá a tabela de famílias de diagrama, tirar o motor trocável e os próximos passos antigos, e acertar a contagem de testes
- [x] 5.4 Apagar `docs/ESPECIFICACAO.md`, `docs/REQUISITOS.md` e `docs/DECISOES.md`; conferir que nenhum link fora de `openspec/changes/archive/` aponta para eles

## 6. Push

- [x] 6.1 Suíte unit verde com as specs já no lugar e diff revisado

## Workflow follow-up

- Arquivar com `openspec archive adota-openspec`, conferir o diff de `openspec/specs/` e repetir a suíte unit antes do commit.
- Commit e push só com o pedido do autor; depois, conferir o deploy.
