import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

/** Os pedidos de aprovação. Quem abre é o módulo dono do dado (`shared/database/approvalRequests`). */

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;

/**
 * O pedido direcionado só aparece para a pessoa escolhida (e, em "Meus pedidos", para quem pediu):
 * `visibleTo` esconde os que são de outra pessoa.
 */
const visibleTo = (userId: string) => ({ OR: [{ assignedTo: null }, { assignedTo: userId }] });

/**
 * O pedido de um fundo só aparece para quem é da gestora do fundo; o que não é de fundo nenhum
 * aparece para todos. `null` = a pessoa vê todas as gestoras (nada a filtrar).
 */
const inFunds = (fundIds: string[] | null): Prisma.ApprovalRequestWhereInput =>
  fundIds === null ? {} : { OR: [{ fundId: null }, { fundId: { in: fundIds } }] };

export async function list(filter: {
  statuses: string[];
  requestedBy?: string;
  visibleTo?: string;
  fundIds: string[] | null;
}) {
  return prisma.approvalRequest.findMany({
    where: {
      status: { in: filter.statuses },
      ...(filter.requestedBy ? { requestedBy: filter.requestedBy } : {}),
      AND: [filter.visibleTo ? visibleTo(filter.visibleTo) : {}, inFunds(filter.fundIds)],
    },
    orderBy: [{ requestedAt: 'desc' }],
    take: 300,
  });
}

export async function find(id: string) {
  return prisma.approvalRequest.findUnique({ where: { id } });
}

export async function countPending(userId: string, fundIds: string[] | null) {
  return prisma.approvalRequest.count({
    where: { status: 'pendente', AND: [visibleTo(userId), inFunds(fundIds)] },
  });
}

/**
 * Fecha o pedido se ele ainda estiver pendente (a condição vai no `where`, para dois cliques
 * simultâneos não decidirem duas vezes). Devolve `false` quando outro chegou antes.
 */
export async function close(params: {
  id: string;
  status: 'aprovado' | 'devolvido' | 'cancelado';
  by: string;
  note: string | null;
  now: Date;
}) {
  const r = await prisma.approvalRequest.updateMany({
    where: { id: params.id, status: 'pendente' },
    data: {
      status: params.status,
      decidedBy: params.by,
      decidedAt: params.now,
      decisionNote: params.note,
      openKey: null,
    },
  });
  return r.count === 1;
}

export async function saveResult(id: string, result: Record<string, unknown>) {
  await prisma.approvalRequest.update({ where: { id }, data: { result: toJson(result) } });
}

/** A execução falhou depois de aprovado: o pedido volta a pendente, com a chave. */
export async function reopen(id: string, openKey: string | null) {
  await prisma.approvalRequest.update({
    where: { id },
    data: { status: 'pendente', decidedBy: null, decidedAt: null, decisionNote: null, openKey },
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

export async function fundNames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.fundVersion.findMany({
    where: { fundId: { in: wanted }, knownTo: null, validTo: null },
    select: { fundId: true, name: true },
  });
  return new Map(rows.map((r) => [r.fundId, r.name]));
}
