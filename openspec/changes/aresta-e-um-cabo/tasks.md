# Tasks

## 1. Medidas

- [x] 1.1 Levar as medidas do protótipo para a prova, nos dois grupos, incluindo título de container riscado, com testes de cada uma em cenas de resultado conhecido
- [x] 1.2 Comparar duas versões por medida e por cena; pôr os 24 diagramas gerados na bancada
- [x] 1.3 Medir hoje: prova, 24 gerados, tempo por passo e tempo de rota por quadro em movimento

## 2. O cabo

- [x] 2.1 Fazer a aresta puxar os nós por eixo, em todos os níveis de container; tirar a mola de conectividade e a variante `live+spring`; escrever os testes da spec
- [x] 2.2 Pôr `live.tension` na config e no README, e baixar `live.center`
- [x] 2.3 Trocar «quase alinhado» pelo deslize até o custo de uma dobra, e tirar «de costas»
- [x] 2.4 Proibir a rota que volta sobre si mesma
- [x] 2.5 Medir e comparar com 1.3; a cena continua parando sozinha, e editar continua movendo pouco

## 3. O texto

- [x] 3.1 Fazer o texto deslizar na linha, com volta ao espaço reservado; tirar «pender para o destino»; escrever os testes da spec
- [x] 3.2 Manter o tempo por quadro: com a cena em movimento, no máximo duas voltas, partindo dos textos do quadro anterior (refazer só as rotas que mudaram não foi preciso)
- [x] 3.3 Medir e comparar com 1.3

## 4. As linhas

- [x] 4.1 Separar trechos no mesmo corredor por `endpoints.spacing`; escrever os testes da spec
- [x] 4.2 Em A4, distinguir os cruzamentos que a sobreposição escondia dos que a ordem cria, e corrigir estes
- [x] 4.3 Medir e comparar com 1.3

## 5. Prova e documentos

- [x] 5.1 Conferir as mesmas cenas em `straight` e `curved`
- [x] 5.2 Rodar a prova, atualizar o placar e levar as doze cenas ao autor
- [x] 5.3 Atualizar README e `openspec/PENDENCIAS.md`
- [ ] 5.4 Arquivar `legivel-primeiro` e `pontas-legiveis` antes deste

## 6. Push

- [ ] 6.1 Suíte unit verde e diff revisado; depois do push, o CI publica se o E2E passar
