import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

/**
 * Os eventos de cota e a série de cota de cada subclasse. A série vem da carteira do administrador
 * (ingestão), lida pelas tabelas, sem importar o módulo dela. O evento não se apaga: anula-se.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

export { classes, portfolioCounts, quotaSeries } from '@shared/database/classQuotaSeries';

type EventRow = Prisma.FundQuotaEventGetPayload<object>;

export const toEvent = (row: EventRow) => ({
  id: row.id,
  fundId: row.fundId,
  classId: row.classId,
  date: iso(row.date),
  kind: row.kind,
  amount: num(row.amount),
  perQuota: num(row.perQuota),
  factor: num(row.factor),
  note: row.note,
  source: row.source,
  secondEye: row.secondEye,
  requestedBy: row.requestedBy,
  approvedBy: row.approvedBy,
  legacyOrigin: row.legacyOrigin,
  legacyAuthor: row.legacyAuthor,
  legacyCreatedAt: row.legacyCreatedAt,
  createdAt: row.createdAt,
  annulledAt: row.annulledAt,
  annulledBy: row.annulledBy,
  annulReason: row.annulReason,
});
export type StoredEvent = ReturnType<typeof toEvent>;

export async function events(filter: { classId?: string; activeOnly?: boolean }) {
  const rows = await prisma.fundQuotaEvent.findMany({
    where: {
      ...(filter.classId ? { classId: filter.classId } : {}),
      ...(filter.activeOnly ? { annulledAt: null } : {}),
    },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
  });
  return rows.map(toEvent);
}

export async function findEvent(id: string) {
  const row = await prisma.fundQuotaEvent.findUnique({ where: { id } });
  return row ? toEvent(row) : null;
}

export interface EventToCreate {
  fundId: string;
  classId: string;
  date: string;
  kind: string;
  amount: number | null;
  perQuota: number | null;
  factor: number | null;
  note: string | null;
  source: string;
  secondEye: boolean;
  requestedBy: string | null;
  approvedBy: string | null;
  approvalId: string | null;
  legacyOrigin?: string | null;
  legacyAuthor?: string | null;
  legacyCreatedAt?: Date | null;
}

/** Grava os eventos de um pedido aprovado, numa transação: ou entra tudo, ou nada. */
export async function createEvents(list: EventToCreate[]) {
  return prisma.$transaction(async (tx) => {
    const created: { id: string }[] = [];
    for (const event of list) {
      const row = await tx.fundQuotaEvent.create({
        data: { ...event, date: day(event.date) },
        select: { id: true },
      });
      created.push(row);
    }
    return created;
  });
}

/** Anula o evento: marca-o como anulado, com o autor e o motivo. Nada se apaga. */
export async function annulEvent(params: {
  id: string;
  by: string | null;
  reason: string;
  now: Date;
}) {
  await prisma.fundQuotaEvent.update({
    where: { id: params.id },
    data: { annulledAt: params.now, annulledBy: params.by, annulReason: params.reason },
  });
}
/**
 * Troca um evento por outro, numa transação: o antigo é anulado, com o motivo, e o novo entra no
 * lugar. Nada se apaga; o histórico guarda os dois.
 */
export async function replaceEvent(params: {
  oldId: string;
  by: string | null;
  reason: string;
  now: Date;
  next: EventToCreate;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.fundQuotaEvent.update({
      where: { id: params.oldId },
      data: { annulledAt: params.now, annulledBy: params.by, annulReason: params.reason },
    });
    return tx.fundQuotaEvent.create({
      data: { ...params.next, date: day(params.next.date) },
      select: { id: true },
    });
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

/** A subclasse de um fundo pelo código que o sistema anterior usava (ISIN ou chave provisória). */
export async function classByLegacyKey(fundCnpj: string, key: string) {
  const row = await prisma.fundClassIdentifier.findFirst({
    where: { value: key, knownTo: null, fundClass: { fund: { cnpj: fundCnpj } } },
    select: { classId: true, fundClass: { select: { fundId: true } } },
  });
  return row ? { classId: row.classId, fundId: row.fundClass.fundId } : null;
}
