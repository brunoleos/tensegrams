# Tasks

## 1. Quina

- [x] 1.1 Deixar a ponta pousar em quina, com a seta reta no vértice do losango, e reescrever os testes  <!-- e1b3523 -->

## 2. Config completa

- [x] 2.1 Pôr todos os padrões num texto só, lido pelo motor, pelo painel e pelo app novo, com um teste que falha se algum padrão existir fora dele
- [x] 2.2 Completar a chave que falta ao abrir, importar e sair do editor, com teste de que comentários e ordem ficam
- [x] 2.3 Avisar chave desconhecida e valor inválido, e tirar da config os parâmetros que viram constante; ajustar a bancada
- [x] 2.4 Trocar `+ chave` e × por «voltar ao padrão» no painel e reescrever `e2e/10-structured-config.spec.js`

## 3. Pontos de contato

- [x] 3.1 Declarar os pontos e o padrão de cada forma, com o canto arredondado do retângulo no contorno, e testar cada forma
- [x] 3.2 Ler `snap` (tipo, lista, `count`, `angles`, `any`), com teste dos valores inválidos e do tipo ausente
- [x] 3.3 Ler o bloco `endpoints` na config e no nó, e as chaves novas em `start:` e `end:`, com teste da ordem config, nó, ponta
- [x] 3.4 Aceitar `arrow` nas contas de `stub` e `spacing`, com teste de P8

## 4. Ponta antes da rota

- [x] 4.1 Entregar os pontos à busca como saídas e chegadas, com o toco e o ângulo, e testar uma face inclinada em `manhattan`
- [x] 4.2 Escolher vértices diferentes, com teste para duas, três e cinco ligações num losango
- [x] 4.3 Montar a fila no lado, na ordem dos destinos, com teste de `spacing: 0`, lado lotado e nó vizinho colado
- [x] 4.4 Segurar a escolha com o diagrama em movimento, com teste do nó tremendo no limite entre dois pontos
- [x] 4.5 Apagar o deslize e a correção depois da rota, e reescrever `tests/routing/endpoints.test.js` e `e2e/30-endpoints.spec.js`

## 5. Modos

- [x] 5.1 Renomear `orthogonal` para `manhattan`, passar o modo para `router.mode` e ligar o seletor à config
- [x] 5.2 Rotear `straight` em qualquer direção, também no desvio e pelo texto da aresta, com teste de rota mínima
- [x] 5.3 Traçar `curved` pela guia do reto, sem ondular, com teste contra os nós contornados
- [x] 5.4 Aplicar `radius` nos dois modos com vértice, com teste de que o arco não encosta em nó nem na seta
- [x] 5.5 Ler `mode` e `radius` na aresta, com teste

## 6. Laço

- [x] 6.1 Prender o laço a dois pontos de contato vizinhos, nos três modos, e reescrever `tests/routing/loops.test.js`

## 7. Documentos e prova

- [x] 7.1 Atualizar README e exemplos, com um teste que compara os padrões do README com o texto da config, e a frase do `openspec/config.yaml` que diz onde moram os padrões
- [x] 7.2 Medir a bancada e o tempo de rota antes e depois
- [ ] 7.3 Rodar a coleção de prova em `manhattan`, gerar as mesmas cenas em `straight` e `curved` e levar as imagens ao autor

## 8. Push

- [ ] 8.1 Suíte unit verde e diff revisado; depois do push, o CI publica se o E2E passar
