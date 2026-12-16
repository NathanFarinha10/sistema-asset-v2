# Domínio `task` — Atividades

> O que precisa acontecer, por quem e até quando?

Módulos previstos (ADR 0006). Cada um nasce pelo protocolo de migração (`docs/migracao/protocolo.md`) quando tiver equivalente no sistema anterior, em `src/modules/task/<módulo>/`, com `routes.ts` registrado em `src/api/app.ts`.

| Módulo      | O que guarda ou faz                               | Tela                      |
| ----------- | ------------------------------------------------- | ------------------------- |
| `queues`    | Filas por área, com SLA, e as tarefas da pessoa   | Minhas tarefas e Filas    |
| `approvals` | Segundo olho: evento, preço, estorno, metodologia | Atividades › Aprovações   |
| `agenda`    | Obrigações, assembleias, vencimentos              | Atividades › Agenda       |
| `requests`  | Solicitações internas e externas                  | Atividades › Solicitações |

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

- `queues` também é **Minhas tarefas** (pacote `docs/migracao/pacotes/atividades.md`): a visão
  "comigo" junta tudo que está com a pessoa, de qualquer origem; a tarefa pode ser recorrente
  (`task_recurrences`: resolver abre a próxima pela regra, na mesma transação; a de uma área
  volta para a fila) e pode ser delegada a uma pessoa (ação `delegar`, evento `atribuido`). Não
  há módulo `tasks` separado: tarefa é item de fila de origem `pessoa`.
- `agenda`: as obrigações do fundo (`/task/agenda`). A regra de repetição
  (`shared/domain/recurrence.ts`) cria os vencimentos até 400 dias à frente; na janela de
  antecedência (10 dias úteis por padrão), o vencimento abre a atividade na fila da área dona,
  e essa atividade só anda pela obrigação (`ITEM_DA_AGENDA`). A evidência é um documento do
  fundo ligado ao vencimento; cumprir não exige evidência. Os 12 modelos do sistema anterior
  são sugestão, a confirmar pelo compliance.

  ```bash
  npm run agenda:sync          # cria vencimentos e abre atividades; o servidor já faz isso sozinho (ao subir e de hora em hora)
  npm run agenda:load-legacy -- ../docs/migracao/pacotes/atividades/exportacao/atividades.json
  ```

- `approvals`: o segundo olho (`/task/approvals`). O módulo dono do dado abre o pedido
  (`shared/database/approvalRequests.ts`) e registra quem o executa
  (`shared/domain/approvals.ts`, no `app.ts`); Aprovações decide sem importar o dono. Quem pede
  nunca aprova o próprio pedido. Primeiro corte: o estorno do livro (retirado em 14/12/2026 com o livro; hoje o pedido típico é a anulação da carteira publicada).
- `alerts`: o sino do cabeçalho (`/task/alerts`). Não grava nada: lê o que está em aberto e é da
  pessoa (com ela ou criado por ela): tarefas e vencimentos da Agenda com prazo vencido, hoje ou
  chegando, pedidos que esperam a decisão dela e pedidos dela já decididos. O alerta some quando a
  pendência se resolve; o "lido" das tarefas é do navegador. **Lembretes (16/12/2026):** a tarefa
  tem regras de lembrete (`queue_item_reminders`, criadas em `/task/queues/items/:id/reminders`):
  N dias úteis antes do prazo (calendário ANBIMA) ou um dia fixo. Sem agendador: o sino avalia as
  regras na leitura (`shared/domain/reminders.ts`) e avisa quem está com a tarefa. Ler, adiar e
  dispensar ficam guardados por pessoa (`queue_item_reminder_states`). O sino também respeita o
  escopo por gestora.
- `requests`: as solicitações (`/task/requests`): registro, triagem, a tarefa gerada (item de
  fila de origem `solicitacao`) e a resposta.
