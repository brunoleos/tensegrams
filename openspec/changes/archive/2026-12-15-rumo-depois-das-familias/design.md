# Design: Rumo depois do teste de famílias de diagrama

> Convertido da conversa da nuvem, do resumo que ela guardou depois de compactar. As falas do autor estão entre aspas,
> com a grafia original; os títulos são do agente. As datas exatas se perderam: são de 13 a 15 de dezembro de 2026.

## Context

O teste das famílias mostrou: grade e arquitetura funcionam; organograma só com ordem manual; raias quebravam em silêncio (hoje avisam); máquina de estados tinha paralelas e textos sobrepostos; mapa mental se espalhava de forma desigual.

## Decisions

### Resposta às seis propostas
1. Direção de fluxo: «Na POC estamos testando arestas passivas. E também já temos como definir ordem de nós em regiões. Deixe essa ideia para depois.»
2. Aresta com direção: «Descarte. Fere a premissa de arestas sem direção.»
3. Região em mais de um subdiagrama: «Isso deve ser corrigido. Uma região só pertence a um container. Um nó só pertence a uma região. Um nó so pertence a um container.» A segunda frase foi revista em seguida: «Vamos permitir que um nó seja restrito por mais de uma região.»
4. Espalhamento radial: «Não sei o que isso resolve. Parece desnecessário para a POC.»
5. Pontas: «Por padrão, elas devem tocar perpendicularmente o contorno do nó ao qual se ligam. Também proponho que o endpoint tenha um colisor circular, com a ponta do endpoint tocando a parte interna da circunferência do colisor.»
6. Lacunas: «São lacunas sim, e vou propor soluções. Um nó como uma classe UML é um nó composto. Ainda não definimos a implementação de nós compostos. Sobre o texto da aresta, ele não é um obstáculo. Ele deve ser capaz de se posicionar sobre a aresta em um local em que não colida com um nó. Talvez seja interessante colocar o texto num colisor retangular para isso.»

### Escopo
«Vamos focar nesses que estamos discutindo.» Sobre as raias: «Por enquanto nao.»

### Propostas do agente aceitas junto com as pontas
«Aceito as propostas menores. Execute.» Além das que estão em `2026-12-15-endpoints-com-colisor`: ponta com `style: none` continua com colisor; a colisão com o próprio nó não conta; a região escrita no nó pertence ao container do nó.
