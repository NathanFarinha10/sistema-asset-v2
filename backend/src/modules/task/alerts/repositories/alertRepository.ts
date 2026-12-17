import type { QueueItemStatus } from '@prisma/client';

import { itemScopeWhere } from '@shared/database/managerScope';
import { prisma } from '@shared/database/prisma';
import type { ManagerScope } from '@shared/domain/managerScope';

/**
 * As leituras dos alertas do sino. O alerta em si não é gravado: cada consulta traz só o que é da
 * pessoa (com ela ou criado por ela) e o que está aberto, com limite, para o sino não pesar. Só o
 * que a pessoa fez com um lembrete (ler, adiar, dispensar) é gravado, por pessoa.
 */

const LIMIT = 200;
const OPEN: QueueItemStatus[] = ['OPEN', 'IN_PROGRESS', 'WAITING'];

/**
 * As regras de lembrete vigentes das tarefas abertas que estão com a pessoa (o responsável atual
 * é quem recebe), dentro do escopo de gestoras, com o que ela já fez com cada uma.
 */
export async function remindersOf(userId: string, scope: ManagerScope) {
  return prisma.queueItemReminder.findMany({
    where: {
      canceledAt: null,
      item: { AND: [itemScopeWhere(scope), { status: { in: OPEN }, assigneeId: userId }] },
    },
    select: {
      id: true,
      kind: true,
      businessDaysBefore: true,
      fixedOn: true,
      note: true,
      item: { select: { id: true, title: true, dueDate: true } },
      states: {
        where: { userId },
        select: { readAt: true, dismissedAt: true, snoozedUntil: true },
      },
    },
    orderBy: [{ createdAt: 'asc' }],
    take: LIMIT,
  });
}

/** A regra de lembrete com o que decide quem pode agir sobre ela (responsável e escopo). */
export async function findReminderForUser(reminderId: string, scope: ManagerScope) {
  return prisma.queueItemReminder.findFirst({
    where: {
      id: reminderId,
      canceledAt: null,
      item: { AND: [itemScopeWhere(scope), { status: { in: OPEN } }] },
    },
    select: { id: true, item: { select: { assigneeId: true } } },
  });
}

/** Grava o que a pessoa fez com o lembrete: uma linha por regra e por pessoa. */
export async function saveReminderState(params: {
  reminderId: string;
  userId: string;
  readAt?: Date;
  dismissedAt?: Date;
  snoozedUntil?: string | null;
}) {
  const data = {
    ...(params.readAt ? { readAt: params.readAt } : {}),
    ...(params.dismissedAt ? { dismissedAt: params.dismissedAt } : {}),
    ...(params.snoozedUntil !== undefined
      ? {
          snoozedUntil: params.snoozedUntil ? new Date(`${params.snoozedUntil}T00:00:00Z`) : null,
        }
      : {}),
  };
  await prisma.queueItemReminderState.upsert({
    where: { reminderId_userId: { reminderId: params.reminderId, userId: params.userId } },
    create: { reminderId: params.reminderId, userId: params.userId, ...data },
    update: data,
  });
}

/**
 * Itens da fila abertos, com prazo até `until`, que estão com a pessoa ou que ela criou à mão
 * (origem `pessoa`; a pendência automática leva o nome de quem carregou o arquivo e não conta).
 */
export async function openItemsOf(userId: string, until: string, scope: ManagerScope) {
  return prisma.queueItem.findMany({
    where: {
      AND: [
        itemScopeWhere(scope),
        {
          status: { in: OPEN },
          dueDate: { not: null, lte: new Date(`${until}T00:00:00Z`) },
          OR: [{ assigneeId: userId }, { createdBy: userId, origin: 'pessoa' }],
        },
      ],
    },
    select: {
      id: true,
      origin: true,
      title: true,
      status: true,
      assigneeId: true,
      createdBy: true,
      dueDate: true,
      createdAt: true,
    },
    orderBy: [{ dueDate: 'asc' }],
    take: LIMIT,
  });
}

/**
 * Vencimentos pendentes, até `until`, de eventos da Agenda criados pela pessoa (série ativa). A série
 * é de um fundo, de uma gestora ou de um ativo: dos fundos entram só os que o escopo alcança
 * (`fundIds` nulo = todos); o evento da gestora e do ativo (sem fundo) é sempre de quem o criou.
 */
export async function pendingOccurrencesOf(
  userId: string,
  until: string,
  fundIds: readonly string[] | null,
) {
  return prisma.obligationOccurrence.findMany({
    where: {
      status: 'pendente',
      dueDate: { lte: new Date(`${until}T00:00:00Z`) },
      series: {
        createdBy: userId,
        stoppedAt: null,
        ...(fundIds === null ? {} : { OR: [{ fundId: { in: [...fundIds] } }, { fundId: null }] }),
      },
    },
    select: {
      id: true,
      status: true,
      dueDate: true,
      createdAt: true,
      queueItemId: true,
      series: { select: { title: true } },
    },
    orderBy: [{ dueDate: 'asc' }],
    take: LIMIT,
  });
}

/**
 * Os pedidos de aprovação que esperam decisão (de quem pediu e de quem pode decidir). O pedido que
 * cita um fundo só vira alerta se o fundo estiver no escopo da pessoa; o que não é de fundo nenhum
 * vale para todos. `fundIds` nulo = a pessoa vê todas as gestoras (nada a filtrar).
 */
export async function pendingApprovals(fundIds: readonly string[] | null) {
  return prisma.approvalRequest.findMany({
    where: {
      status: 'pendente',
      ...(fundIds === null ? {} : { OR: [{ fundId: null }, { fundId: { in: [...fundIds] } }] }),
    },
    orderBy: [{ requestedAt: 'desc' }],
    take: LIMIT,
  });
}

/** Os pedidos da pessoa que outra pessoa decidiu desde `since`. */
export async function decidedApprovalsOf(userId: string, since: Date) {
  return prisma.approvalRequest.findMany({
    where: {
      requestedBy: userId,
      status: { in: ['aprovado', 'devolvido', 'cancelado'] },
      decidedAt: { gte: since },
      decidedBy: { not: userId },
    },
    orderBy: [{ decidedAt: 'desc' }],
    take: LIMIT,
  });
}

export async function userNames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.user.findMany({
    where: { id: { in: wanted } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((r) => [r.id, r.name]));
}
