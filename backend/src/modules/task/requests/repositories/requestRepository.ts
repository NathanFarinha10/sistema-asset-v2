import type { Prisma } from '@prisma/client';

import { fundScopeWhere } from '@shared/database/managerScope';
import { prisma } from '@shared/database/prisma';
import { closeWorkItems, openWorkItem, type WorkItemDraft } from '@shared/database/workQueue';
import type { ManagerScope } from '@shared/domain/managerScope';

/**
 * As solicitações. A tarefa que a solicitação gera é um item da fila (origem `solicitacao`),
 * aberto e fechado na mesma transação da mudança da solicitação.
 */

export const QUEUE_ORIGIN = 'solicitacao';

const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

/**
 * As solicitações que o escopo alcança: as dos fundos das gestoras da pessoa e as que não citam
 * fundo (a triagem precisa vê-las antes de qualquer tarefa existir; as rotas já exigem a capacidade
 * de gerir solicitações). Vazio quando a pessoa vê todas (nada a filtrar).
 */
function scopeWhere(scope: ManagerScope): Prisma.ServiceRequestWhereInput {
  const fund = fundScopeWhere(scope);
  if (!fund) return {};
  return { OR: [{ fund }, { fundId: null }] };
}

export async function list(statuses: string[], scope: ManagerScope) {
  return prisma.serviceRequest.findMany({
    where: { status: { in: statuses }, ...scopeWhere(scope) },
    orderBy: [{ receivedOn: 'desc' }, { createdAt: 'desc' }],
    take: 500,
  });
}

export async function find(id: string) {
  return prisma.serviceRequest.findUnique({ where: { id } });
}

export async function create(data: Prisma.ServiceRequestUncheckedCreateInput) {
  return prisma.serviceRequest.create({ data, select: { id: true } });
}

export async function triage(id: string, areaSlug: string, dueDate: string | null | undefined) {
  await prisma.serviceRequest.update({
    where: { id },
    data: {
      status: 'triada',
      areaSlug,
      ...(dueDate === undefined ? {} : { dueDate: dueDate ? day(dueDate) : null }),
    },
  });
}

/** Abre a tarefa na fila da área e liga a solicitação a ela. */
export async function convert(
  id: string,
  draft: WorkItemDraft,
  assigneeId: string | null,
  actorId: string | null,
  now: Date,
) {
  return prisma.$transaction(async (tx) => {
    const itemId = await openWorkItem(tx, draft, actorId, now);
    if (assigneeId) {
      await tx.queueItem.update({
        where: { id: itemId },
        data: {
          assigneeId,
          claimedAt: now,
          status: 'IN_PROGRESS',
          events: {
            create: { kind: 'atribuido', toValue: assigneeId, actorId, at: now },
          },
        },
      });
    }
    await tx.serviceRequest.update({
      where: { id },
      data: { status: 'em_atendimento', queueItemId: itemId },
    });
    return itemId;
  });
}

/** Encerra a solicitação e fecha a tarefa aberta dela, se houver. */
export async function close(params: {
  id: string;
  status: 'atendida' | 'recusada';
  note: string;
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.serviceRequest.update({
      where: { id: params.id },
      data: {
        status: params.status,
        closeNote: params.note,
        closedAt: params.now,
        closedBy: params.by,
      },
    });
    await closeWorkItems(tx, {
      origin: QUEUE_ORIGIN,
      subjectId: params.id,
      status: params.status === 'atendida' ? 'RESOLVED' : 'CANCELED',
      comment:
        params.status === 'atendida'
          ? `Solicitação atendida: ${params.note}`
          : `Solicitação recusada: ${params.note}`,
      actorId: params.by,
      now: params.now,
    });
  });
}

/** A tarefa de cada solicitação: a situação e com quem está. */
export async function itemsOf(ids: (string | null)[]) {
  const wanted = ids.filter((v): v is string => Boolean(v));
  if (wanted.length === 0) return new Map<string, { status: string; assignee: string | null }>();
  const rows = await prisma.queueItem.findMany({
    where: { id: { in: wanted } },
    select: { id: true, status: true, assignee: { select: { name: true } } },
  });
  return new Map(rows.map((r) => [r.id, { status: r.status, assignee: r.assignee?.name ?? null }]));
}

export async function fundNames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.fundVersion.findMany({
    where: { fundId: { in: wanted }, knownTo: null, validTo: null },
    select: { fundId: true, name: true },
  });
  return new Map(rows.map((r) => [r.fundId, r.name]));
}

export async function fundExists(fundId: string) {
  return (await prisma.fund.count({ where: { id: fundId } })) > 0;
}

export async function userName(id: string) {
  return (await prisma.user.findUnique({ where: { id }, select: { name: true } }))?.name ?? null;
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

/** Os fundos que se pode citar na solicitação: só os das gestoras da pessoa. */
export async function funds(scope: ManagerScope) {
  const fund = fundScopeWhere(scope);
  return prisma.fundVersion.findMany({
    where: { knownTo: null, validTo: null, ...(fund ? { fund } : {}) },
    select: { fundId: true, name: true },
    orderBy: { name: 'asc' },
  });
}
