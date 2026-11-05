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

## Permissão por capacidade

Cada rota de escrita pede uma capacidade em `shared/domain/capabilities.ts`, pelo middleware
`requireCapability`. Passa quem tiver qualquer um dos papéis da capacidade; quem não tiver
recebe 403 com `SEM_PERMISSAO`.

| Capacidade               | Papéis                                                |
| ------------------------ | ----------------------------------------------------- |
| `lancar_boleta`          | Administrador, Backoffice                             |
| `estornar_lancamento`    | Administrador, Backoffice                             |
| `calcular_cota`          | Administrador, Backoffice, Gestão, Risco e compliance |
| `enviar_arquivo`         | Administrador, Backoffice                             |
| `sincronizar_pendencias` | Administrador, Backoffice                             |

- A matriz foi decidida pelo usuário em 05/11/2026.
- O frontend tem um espelho dela (`modules/management/auth/capabilities.ts`), só para esconder
  botões; quem decide é a API.
- A tela Gestão › Usuários e acessos mostra a matriz e gerencia pessoas, papéis e áreas. Só o
  Administrador a usa, porque as rotas de usuários pedem esse papel.
- Ainda falta o escopo por fundo e mesa (`user_scopes`), que não tem rota.
