import { fundIdsInScope } from '@shared/database/managerScope';
import { approvalExecutor } from '@shared/domain/approvals';
import { addBusinessDays, dayInSaoPaulo } from '@shared/domain/calendar';
import { hasCapability } from '@shared/domain/capabilities';
import type { ManagerScope } from '@shared/domain/managerScope';
import {
  reminderIsVisible,
  reminderSummary,
  reminderTriggerDay,
  type ReminderKind,
} from '@shared/domain/reminders';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/alertRepository';
import {
  decidedApprovalAlert,
  occurrenceAlert,
  pendingApprovalAlert,
  reminderAlert,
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
  /** As gestoras que a pessoa enxerga (o middleware `attachManagerScope` as resolve). */
  scope: ManagerScope;
}

const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

export const alertService = {
  async list(actor: AlertActor, now = new Date()): Promise<Alert[]> {
    const today = dayInSaoPaulo(now);
    const soonLimit = addBusinessDays(today, SOON_BUSINESS_DAYS);
    const since = new Date(now.getTime() - DECISION_DAYS * 86_400_000);

    // Os fundos que o escopo alcança: o pedido de aprovação de um fundo de fora não vira alerta.
    const allowed = await fundIdsInScope(actor.scope);
    const fundIds = allowed === null ? null : [...allowed];

    const [items, occurrences, pending, decided, reminders] = await Promise.all([
      repository.openItemsOf(actor.userId, soonLimit, actor.scope),
      repository.pendingOccurrencesOf(actor.userId, soonLimit, fundIds),
      repository.pendingApprovals(fundIds),
      repository.decidedApprovalsOf(actor.userId, since),
      repository.remindersOf(actor.userId, actor.scope),
    ]);

    const alerts: Alert[] = [];

    // Lembretes que o responsável pediu para a tarefa: valem a partir do dia de disparo, até a
    // pessoa dispensar ou adiar.
    for (const reminder of reminders) {
      const dueDate = day(reminder.item.dueDate);
      const triggerDay = reminderTriggerDay(
        {
          kind: reminder.kind as ReminderKind,
          businessDaysBefore: reminder.businessDaysBefore,
          fixedOn: day(reminder.fixedOn),
        },
        dueDate,
      );
      const state = reminder.states[0] ?? null;
      const visible = reminderIsVisible(
        triggerDay,
        state && { dismissedAt: state.dismissedAt, snoozedUntil: day(state.snoozedUntil) },
        today,
      );
      if (!visible || !triggerDay) continue;
      alerts.push(
        reminderAlert(
          {
            id: reminder.id,
            itemId: reminder.item.id,
            itemTitle: reminder.item.title,
            dueDate,
            summary: reminderSummary({
              kind: reminder.kind as ReminderKind,
              businessDaysBefore: reminder.businessDaysBefore,
              fixedOn: day(reminder.fixedOn),
            }),
            note: reminder.note,
            triggerDay,
            read: state?.readAt != null,
          },
          today,
        ),
      );
    }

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

  /**
   * O que a pessoa faz com o lembrete que chegou ao sino: ler, dispensar (não volta) ou adiar (volta
   * no dia escolhido; sem dia, no próximo dia útil). Só o responsável atual age, dentro do escopo.
   */
  async actOnReminder(
    reminderId: string,
    action: ReminderAction,
    actor: AlertActor,
    now = new Date(),
  ): Promise<void> {
    const reminder = await repository.findReminderForUser(reminderId, actor.scope);
    if (!reminder || reminder.item.assigneeId !== actor.userId) {
      throw new AppError('Lembrete não encontrado.', 404, { code: 'LEMBRETE_NAO_ENCONTRADO' });
    }
    const today = dayInSaoPaulo(now);
    if (action.acao === 'ler') {
      await repository.saveReminderState({ reminderId, userId: actor.userId, readAt: now });
    } else if (action.acao === 'dispensar') {
      await repository.saveReminderState({
        reminderId,
        userId: actor.userId,
        readAt: now,
        dismissedAt: now,
      });
    } else {
      const until = action.ate ?? addBusinessDays(today, 1);
      if (until <= today) {
        throw new AppError('Escolha um dia depois de hoje para adiar.', 400, {
          code: 'ADIAMENTO_INVALIDO',
        });
      }
      await repository.saveReminderState({
        reminderId,
        userId: actor.userId,
        readAt: now,
        snoozedUntil: until,
      });
    }
  },
};

export type ReminderAction =
  { acao: 'ler' } | { acao: 'dispensar' } | { acao: 'adiar'; ate?: string | null };
