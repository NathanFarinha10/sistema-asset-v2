# Domínio `management` — Gestão

> Quem usa o sistema e como ele está regulado?

Módulos previstos (ADR 0006). Cada um nasce pelo protocolo de migração (`docs/migracao/protocolo.md`) quando tiver equivalente no sistema anterior, em `src/modules/management/<módulo>/`, com `routes.ts` registrado em `src/api/app.ts`.

| Módulo            | O que guarda ou faz                                      | Tela                                    |
| ----------------- | -------------------------------------------------------- | --------------------------------------- |
| `auth`            | Login, sessão por cookie, recuperação de senha (HighSDK) | — (já existe)                           |
| `users`           | Usuários, áreas e escopo (HighSDK + escopo)              | Gestão › Usuários e acessos (já existe) |
| `permissions`     | Papéis (HighSDK)                                         | Gestão › Usuários e acessos (já existe) |
| `methodologies`   | Versões de metodologia com aprovação                     | Gestão › Metodologias                   |
| `metrics-catalog` | Catálogo de métricas (ADR 0008)                          | Gestão › Catálogo de métricas           |
| `reports`         | Modelos e agendamentos de relatórios                     | Gestão › Relatórios                     |
| `audit`           | Trilha de ações e acessos                                | Gestão › Auditoria                      |
| `settings`        | Calendários, SLAs, notificações, integrações             | Gestão › Configurações                  |
| `people-org`      | Estrutura, áreas e mesas                                 | Gestão › Pessoas                        |
