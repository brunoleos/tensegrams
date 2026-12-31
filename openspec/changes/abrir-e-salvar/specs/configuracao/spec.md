## MODIFIED Requirements

### Requirement: Configuração sempre completa
A configuração SHALL nascer com todas as chaves e seus padrões, escritos no mesmo texto que o motor e o painel leem. Uma chave que falta vale o padrão e volta ao texto quando o app inicia, abre um arquivo ou o usuário sai do editor, sem mexer no resto nem nos comentários.

Fonte: autor, 2026-12-27; fonte única e volta da chave, proposta do agente aceita em 2026-12-28.

#### Scenario: Primeira visita
- **WHEN** alguém abre o app pela primeira vez e vai ao YAML da Config
- **THEN** o texto traz todas as chaves com seus valores
- Teste: `e2e/10-structured-config.spec.js`, `tests/store.test.js`

#### Scenario: Configuração parcial importada
- **WHEN** o usuário abre um arquivo só com `router: { mode: curved }`
- **THEN** o modo é o do arquivo, e as outras chaves aparecem com o padrão
- Teste: `tests/app/open-file.test.js`, `e2e/20-open-save.spec.js`

#### Scenario: Enquanto se digita
- **WHEN** o usuário apaga uma chave no YAML e continua digitando
- **THEN** o texto não muda sob o cursor
- Teste: `e2e/10-structured-config.spec.js`

