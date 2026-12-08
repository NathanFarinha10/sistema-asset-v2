import { approvalExecutor } from '@shared/domain/approvals';
import { addBusinessDays, dayInSaoPaulo } from '@shared/domain/calendar';
import { hasCapability } from '@shared/domain/capabilities';

import * as repository from '../repositories/alertRepository';
import {
  decidedApprovalAlert,
  occurrenceAlert,
  pendingApprovalAlert,
  sortAlerts,
  taskAlert,
  type Alert,
} from '../utils/alertRules';

/**
 * Os alertas do sino: o que é da pessoa (com ela ou criado por ela à mão) e pede atenção. Tarefas e
 * vencimentos da Agenda com prazo vencido, hoje ou nos próximos dias úteis; pedidos que esperam a
 * decisão dela; pedidos dela que alguém decidiu na última semana.
 */

/** Quantos dias úteis à frente ainda contam como "chegando" (o mesmo de Minhas Tarefas). */
const SOON_BUSINESS_DAYS = 5;
/** Por quanto tempo uma decisão sobre o pedido da pessoa continua como alerta. */
const DECISION_DAYS = 7;

export interface AlertActor {
  userId: string;
  permissions: readonly string[];
}

export const alertService = {
  async list(actor: AlertActor, now = new Date()): Promise<Alert[]> {
    const today = dayInSaoPaulo(now);
    const soonLimit = addBusinessDays(today, SOON_BUSINESS_DAYS);
    const since = new Date(now.getTime() - DECISION_DAYS * 86_400_000);

    const [items, occurrences, pending, decided] = await Promise.all([
      repository.openItemsOf(actor.userId, soonLimit),
      repository.pendingOccurrencesOf(actor.userId, soonLimit),
      repository.pendingApprovals(),
      repository.decidedApprovalsOf(actor.userId, since),
    ]);

    const alerts: Alert[] = [];

    // Tarefas e vencimentos da Agenda que já viraram tarefa na fila.
    const covered = new Set<string>();
    for (const item of items) {
      const alert = taskAlert(
        {
          ...item,
          dueDate: item.dueDate ? item.dueDate.toISOString().slice(0, 10) : null,
        },
        actor.userId,
        today,
        soonLimit,
      );
      if (alert) {
        alerts.push(alert);
        covered.add(item.id);
      }
    }

    // Vencimentos de eventos criados pela pessoa: só os que a tarefa acima ainda não cobre.
    for (const occurrence of occurrences) {
      if (occurrence.queueItemId && covered.has(occurrence.queueItemId)) continue;
      const alert = occurrenceAlert(
        {
          id: occurrence.id,
          seriesTitle: occurrence.series.title,
          status: occurrence.status,
          dueDate: occurrence.dueDate.toISOString().slice(0, 10),
          createdAt: occurrence.createdAt,
        },
        today,
        soonLimit,
      );
      if (alert) alerts.push(alert);
    }

    const people = await repository.userNames([
      ...pending.map((r) => r.requestedBy),
      ...decided.map((r) => r.decidedBy),
    ]);

    // Pedidos que esperam a decisão da pessoa: ela pode decidir o tipo e não foi quem pediu.
    for (const request of pending) {
      if (request.requestedBy === actor.userId) continue;
      const executor = approvalExecutor(request.kind);
      if (!executor || !hasCapability(actor.permissions, executor.capability, actor.userId))
        continue;
      alerts.push(
        pendingApprovalAlert({
          id: request.id,
          kindLabel: executor.label,
          subjectLabel: request.subjectLabel,
          requestedByName: people.get(request.requestedBy) ?? null,
          requestedAt: request.requestedAt,
        }),
      );
    }

    // Pedidos da pessoa que outra decidiu.
    for (const request of decided) {
      if (!request.decidedAt) continue;
      const alert = decidedApprovalAlert({
        id: request.id,
        kindLabel: approvalExecutor(request.kind)?.label ?? request.kind,
        subjectLabel: request.subjectLabel,
        status: request.status,
        decidedByName: request.decidedBy ? (people.get(request.decidedBy) ?? null) : null,
        decidedAt: request.decidedAt,
      });
      if (alert) alerts.push(alert);
    }

    return sortAlerts(alerts);
  },
};
