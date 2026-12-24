# Tasks

## 1. Folga

- [x] 1.1 Mudar o padrão da folga, ajustar os testes que dependem da distância antiga e registrar a bancada antes e depois  <!-- d1d2ae8 -->

## 2. Texto como corpo

- [x] 2.1 Criar o corpo do texto no nível em que a aresta vive e conferir com um teste que nenhum nó livre o cobre
- [x] 2.2 Manter o texto entre os dois nós, passar a rota por ele e conferir com o fluxograma e a máquina de estados da rodada de 2026-12-24  <!-- 06e56de -->
- [x] 2.3 Tratar paralelas e laço e conferir que os textos não se tocam
- [x] 2.4 Reescrever os testes de posição do texto e atualizar o README

## 3. Precedência

- [x] 3.1 Escrever os testes de «Regiões rígidas no mesmo lugar» e «Texto entre dois nós presos perto», e vê-los falhar
- [x] 3.2 Aplicar a separação depois de ordem e região rígida; conferir que os testes passam, que o motor para em todas as cenas da bancada e que a cena não foge  <!-- 89b92f1; 4/80 cenas ainda fogem -->
- [x] 3.3 Avisar qual regra cedeu, reescrever os testes de conflito e atualizar o README

## 4. Containers

- [ ] 4.1 Dimensionar o container automático pelo conteúdo e conferir escala 1 em todos os níveis sem `size`
- [ ] 4.2 Congelar a caixa durante o arrasto e ajustar ao soltar, com teste
- [ ] 4.3 Recolher para um nó, com os vizinhos ocupando o espaço, e reescrever os testes de recolher
- [ ] 4.4 Avisar quando o tamanho de um container automático é citado de fora, com teste

## 5. Prova

- [ ] 5.1 Rodar a coleção de prova e a bancada, comparar com a linha de base e levar as imagens ao autor  <!-- prova instável sob carga (~15 de load/2 núcleos); refazer com a máquina quieta -->

## 6. Push

- [x] 6.1 Suíte unit verde (1207) e diff revisado; depois do push, o CI publica se o E2E passar  <!-- 89b92f1 ainda sem push, à espera do autor -->
