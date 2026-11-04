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

## Estado

- `queues`: a fila por área e as pendências de dado (pacote
  `docs/migracao/pacotes/filas-de-atividades.md`), com API (`/task/queues`) e as telas
  Atividades › Filas por área e Pendências de dados.
  - **Ingestão:** sincroniza sozinha ao fim de cada execução, pelo evento
    `ingestao.execucao_concluida` (`shared/events/domainEvents.ts`), sem importar o módulo.
  - **Cadastro:** sincroniza pelo script, que recomputa os planos das cargas iniciais a
    partir da exportação:

    ```bash
    npm run task:sync-pendencies -- ../docs/migracao/pacotes/cadastro-mestre/exportacao
    ```

  - A sincronização é idempotente: o mesmo problema não abre outro item, e o que sumiu é
    fechado pela regra.
