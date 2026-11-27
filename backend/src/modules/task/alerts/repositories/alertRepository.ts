import { prisma } from '@shared/database/prisma';

/**
 * As leituras dos alertas do sino. Só leem: o alerta não é gravado. Cada consulta traz só o que
 * é da pessoa (com ela ou criado por ela) e o que está aberto, com limite, para o sino não pesar.
 */

const LIMIT = 200;

/**
 * Itens da fila abertos, com prazo até `until`, que estão com a pessoa ou que ela criou à mão
 * (origem `pessoa`; a pendência automática leva o nome de quem carregou o arquivo e não conta).
 */
export async function openItemsOf(userId: string, until: string) {
  return prisma.queueItem.findMany({
    where: {
      status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING'] },
      dueDate: { not: null, lte: new Date(`${until}T00:00:00Z`) },
      OR: [{ assigneeId: userId }, { createdBy: userId, origin: 'pessoa' }],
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

/** Vencimentos pendentes, até `until`, de eventos da Agenda criados pela pessoa (série ativa). */
export async function pendingOccurrencesOf(userId: string, until: string) {
  return prisma.obligationOccurrence.findMany({
    where: {
      status: 'pendente',
      dueDate: { lte: new Date(`${until}T00:00:00Z`) },
      series: { createdBy: userId, stoppedAt: null },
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

/** Os pedidos de aprovação que esperam decisão (de quem pediu e de quem pode decidir). */
export async function pendingApprovals() {
  return prisma.approvalRequest.findMany({
    where: { status: 'pendente' },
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
