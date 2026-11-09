# Domínio `registration` — Cadastro

> O que é cada coisa e quem é cada pessoa? O dado mestre (ADR 0005).

A carga inicial dos instrumentos, a partir da exportação do sistema anterior, roda uma vez, com o banco no ar:

```bash
npm run registration:load-legacy -- ../docs/migracao/pacotes/cadastro-mestre/exportacao
```

A de fundos, classes e emissores segue o mesmo caminho (fundos primeiro, depois emissores, cada parte numa transação e uma vez só):

```bash
npm run registration:load-legacy-funds -- ../docs/migracao/pacotes/cadastro-mestre/exportacao
```

Módulos previstos (ADR 0006). Cada um nasce pelo protocolo de migração (`docs/migracao/protocolo.md`) quando tiver equivalente no sistema anterior, em `src/modules/registration/<módulo>/`, com `routes.ts` registrado em `src/api/app.ts`.

| Módulo              | O que guarda ou faz                                                                                                                                                                                                                                                                                                                                                 | Tela                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `instruments`       | Instrumentos, com molde econômico, categoria e identificadores. **Em uso, só leitura:** regras, carga inicial, rotas de leitura (`/registration/instruments`) e tela; os fluxos de escrita (novo, unir, separar) ainda não                                                                                                                                          | Cadastro › Instrumentos                  |
| `issuers`           | Emissores e grupos econômicos. **Em uso, só leitura:** carga inicial (15 CNPJs), rotas (`/registration/issuers`) e tela; grupo econômico e escrita ainda não                                                                                                                                                                                                        | Cadastro › Emissores e grupos            |
| `people`            | Pessoas físicas e jurídicas com papéis (cotista, devedor, contraparte, prestador)                                                                                                                                                                                                                                                                                   | Cadastro › Pessoas                       |
| `fund-structures`   | Fundos, classes e subclasses da 175, taxas e prazos. **Em uso, só leitura:** carga inicial (10 fundos, 16 classes), rotas (`/registration/funds`) e tela; escrita ainda não                                                                                                                                                                                         | Cadastro › Fundos e classes              |
| `classifications`   | Classificação de investimento (ADR 0012, fase 2): classes de ativo e subclasses, estratégia, listagem, indexador, setor e região; padrão por categoria, exceção por ativo, mandato do fundo, mesa padrão de cada classe de ativo e exceção de mesa por posição. **Em uso:** rotas (`/registration/classifications`), carga inicial (`npm run taxonomy:seed`) e tela | Cadastro › Classificações                |
| `market-references` | Índices, curvas, calendários e convenções de contagem. **Em uso (fase B do Dashboard):** séries do BCB, Focus e ETTJ da ANBIMA, coleta por `npm run market:collect` ou pelo botão, rotas `/registration/market` e a tela Dashboard Geral › Mercado; a tela de Cadastro e os calendários ainda não                                                                   | Cadastro › Índices, curvas e calendários |
| `sources`           | Contrato de cada fonte e correspondência de códigos                                                                                                                                                                                                                                                                                                                 | Cadastro › Fontes e correspondências     |
