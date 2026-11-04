# Domínio `registration` — Cadastro

> O que é cada coisa e quem é cada pessoa? O dado mestre (ADR 0005).

A carga inicial dos instrumentos, a partir da exportação do sistema anterior, roda uma vez, com o banco no ar:

```bash
npm run registration:load-legacy -- ../docs/migracao/pacotes/cadastro-mestre/exportacao
```

Módulos previstos (ADR 0006). Cada um nasce pelo protocolo de migração (`docs/migracao/protocolo.md`) quando tiver equivalente no sistema anterior, em `src/modules/registration/<módulo>/`, com `routes.ts` registrado em `src/api/app.ts`.

| Módulo              | O que guarda ou faz                                                                                                                                                                                                        | Tela                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `instruments`       | Instrumentos, com molde econômico, categoria e identificadores. **Em uso, só leitura:** regras, carga inicial, rotas de leitura (`/registration/instruments`) e tela; os fluxos de escrita (novo, unir, separar) ainda não | Cadastro › Instrumentos                  |
| `issuers`           | Emissores e grupos econômicos                                                                                                                                                                                              | Cadastro › Emissores e grupos            |
| `people`            | Pessoas físicas e jurídicas com papéis (cotista, devedor, contraparte, prestador)                                                                                                                                          | Cadastro › Pessoas                       |
| `fund-structures`   | Fundos, classes e subclasses da 175, taxas e prazos                                                                                                                                                                        | Cadastro › Fundos e classes              |
| `market-references` | Índices, curvas, calendários e convenções de contagem                                                                                                                                                                      | Cadastro › Índices, curvas e calendários |
| `sources`           | Contrato de cada fonte e correspondência de códigos                                                                                                                                                                        | Cadastro › Fontes e correspondências     |
