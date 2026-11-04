# Domínio `opportunity` — Oportunidades

> O que ainda não é carteira?

Módulos previstos (ADR 0006). Cada um nasce pelo protocolo de migração (`docs/migracao/protocolo.md`) quando tiver equivalente no sistema anterior, em `src/modules/opportunity/<módulo>/`, com `routes.ts` registrado em `src/api/app.ts`.

| Módulo               | O que guarda ou faz                                    | Tela                                                          |
| -------------------- | ------------------------------------------------------ | ------------------------------------------------------------- |
| `pipelines`          | Funis de Investment Solutions e Fundos Discricionários | Oportunidades › Investment Solutions e Fundos Discricionários |
| `products`           | Simulações de viabilidade de novos fundos              | Oportunidades › Novos produtos                                |
| `prospecting`        | Ativos em prospecção, antes da esteira                 | Oportunidades › Prospecção de ativos                          |
| `investor-relations` | Relatórios e comunicações a cotistas                   | Oportunidades › Relações com investidores                     |
