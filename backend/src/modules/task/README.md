# Domínio `task` — Atividades

> O que precisa acontecer, por quem e até quando?

Módulos previstos (ADR 0006). Cada um nasce pelo protocolo de migração (`docs/migracao/protocolo.md`) quando tiver equivalente no sistema anterior, em `src/modules/task/<módulo>/`, com `routes.ts` registrado em `src/api/app.ts`.

| Módulo      | O que guarda ou faz                               | Tela                        |
| ----------- | ------------------------------------------------- | --------------------------- |
| `tasks`     | Atividades atribuídas a pessoas                   | Atividades › Minhas tarefas |
| `queues`    | Filas por área, com SLA                           | Atividades › Filas por área |
| `approvals` | Segundo olho: evento, preço, estorno, metodologia | Atividades › Aprovações     |
| `agenda`    | Obrigações, assembleias, vencimentos              | Atividades › Agenda         |
| `requests`  | Solicitações internas e externas                  | Atividades › Solicitações   |
