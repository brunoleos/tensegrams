# depuracao Specification

## Purpose

(Apoio, congelado em 2026-12-24.) Mostrar o que o motor vê e empacotar uma cena para investigar um problema.

## Requirements

### Requirement: Camada de depuração
A camada de depuração SHALL acompanhar o zoom e o deslocamento, e marcar cada camada de sobreposição com uma cor própria, nos nós sem filhos e nas arestas de trechos retos.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Zoom com a camada ligada
- **WHEN** o usuário liga a depuração e muda o zoom
- **THEN** as marcas continuam sobre os elementos
- Teste: `e2e/15-debug-overlay.spec.js`

#### Scenario: Duas camadas
- **WHEN** dois nós têm camadas diferentes
- **THEN** as marcas têm cores diferentes
- Teste: `e2e/15-debug-overlay.spec.js`

### Requirement: Pacote de depuração
O usuário SHALL poder exportar um pacote com a descrição, a configuração, os avisos e uma imagem da cena.

Fonte: herdada, aceita em bloco pelo autor em 2026-12-24.

#### Scenario: Exportar o pacote
- **WHEN** o usuário exporta o pacote
- **THEN** baixa um JSON com as entradas, os avisos da descrição e a imagem embutida
- Teste: `e2e/17-debug-export.spec.js`, `tests/app/debug-export.test.js`
