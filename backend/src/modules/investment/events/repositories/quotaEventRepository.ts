import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import { QUOTA_EVENT_LEDGER_SOURCE, type QuotaLedgerEntry } from '../utils/quotaLedger';

/**
 * Os eventos de cota e a série de cota de cada classe. A série vem da carteira do administrador
 * (ingestão), lida pelas tabelas, sem importar o módulo dela. O evento não se apaga: anula-se.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;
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

/**
 * Grava os eventos de um pedido aprovado e, na mesma transação, o lançamento de cada um no livro
 * da classe (quando a classe tem livro aberto): ou entra tudo, ou nada. `entries[i]` é o
 * lançamento do evento `list[i]`, ou nulo quando o evento só vale na cota ajustada.
 */
export async function createEventsWithEntries(
  list: EventToCreate[],
  entries: (QuotaLedgerEntry | null)[],
  by: string | null,
) {
  return prisma.$transaction(async (tx) => {
    const created: { id: string; entry: boolean }[] = [];
    for (const [index, event] of list.entries()) {
      const row = await tx.fundQuotaEvent.create({
        data: { ...event, date: day(event.date) },
        select: { id: true },
      });
      const entry = entries[index] ?? null;
      if (entry) {
        await tx.ledgerEntry.create({
          data: {
            fundId: event.fundId,
            classId: event.classId,
            kind: entry.kind,
            tradeDate: day(entry.tradeDate),
            settlementDate: entry.settlementDate ? day(entry.settlementDate) : null,
            description: entry.description,
            source: QUOTA_EVENT_LEDGER_SOURCE,
            sourceRef: toJson({ evento_de_cota: row.id }),
            recordedBy: by,
            legs: {
              create: entry.legs.map((leg, i) => ({
                legOrder: i + 1,
                account: leg.account,
                quantity: leg.quantity ?? null,
                amount: leg.amount,
                note: leg.note,
              })),
            },
          },
        });
      }
      created.push({ id: row.id, entry: entry !== null });
    }
    return created;
  });
}

/**
 * Anula o evento numa transação: estorna o lançamento dele no livro, se houver e ainda não estiver
 * estornado, e marca o evento como anulado, com o motivo. Nada se apaga.
 */
export async function annulEventWithReversals(params: {
  id: string;
  by: string | null;
  reason: string;
  now: Date;
}) {
  return prisma.$transaction(async (tx) => {
    const originals = await tx.ledgerEntry.findMany({
      where: {
        source: QUOTA_EVENT_LEDGER_SOURCE,
        sourceRef: { path: ['evento_de_cota'], equals: params.id },
        reversedBy: { is: null },
      },
    });
    for (const original of originals) {
      await tx.ledgerEntry.create({
        data: {
          fundId: original.fundId,
          classId: original.classId,
          kind: 'estorno',
          tradeDate: original.tradeDate,
          description: `Estorno: ${original.description} — ${params.reason}`,
          reversesId: original.id,
          source: 'estorno',
          sourceRef: toJson({ motivo: params.reason, evento_de_cota: params.id }),
          recordedBy: params.by,
        },
      });
    }
    await tx.fundQuotaEvent.update({
      where: { id: params.id },
      data: { annulledAt: params.now, annulledBy: params.by, annulReason: params.reason },
    });
    return { reversed: originals.length };
  });
}

/**
 * O número de cotas do livro da classe no fim do dia, como se sabe hoje: só o que o livro lançou
 * (a abertura e o que veio depois), sem o lançamento estornado. Nulo quando o livro não tem cotas.
 */
export async function bookQuotasAt(classId: string, date: string): Promise<number | null> {
  const legs = await prisma.ledgerLeg.findMany({
    where: {
      account: 'cotas',
      entry: {
        classId,
        tradeDate: { lte: day(date) },
        kind: { not: 'estorno' },
        reversedBy: { is: null },
      },
    },
    select: { quantity: true },
  });
  if (legs.length === 0) return null;
  return legs.reduce((total, leg) => total + Number(leg.quantity?.toString() ?? 0), 0);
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

/** A classe de um fundo pelo código que o sistema anterior usava (ISIN ou chave provisória). */
export async function classByLegacyKey(fundCnpj: string, key: string) {
  const row = await prisma.fundClassIdentifier.findFirst({
    where: { value: key, knownTo: null, fundClass: { fund: { cnpj: fundCnpj } } },
    select: { classId: true, fundClass: { select: { fundId: true } } },
  });
  return row ? { classId: row.classId, fundId: row.fundClass.fundId } : null;
}
