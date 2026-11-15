import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import type { EventEntry, Holding } from '../utils/assetEvents';

/**
 * Os eventos de ativos e o que eles lançaram no livro. A posição de cada livro e os lançamentos
 * são lidos e escritos pelas tabelas do livro (ADR 0003), sem importar o módulo dele: o evento
 * só acrescenta lançamentos (fonte `evento`) e, ao ser anulado, os estorna.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;

export { classes } from '@shared/database/classQuotaSeries';

const currentName = {
  where: { knownTo: null },
  orderBy: { validFrom: 'desc' as const },
  take: 1,
  select: { name: true },
};

type EventRow = Prisma.AssetEventGetPayload<object>;

export const toAssetEvent = (row: EventRow) => ({
  id: row.id,
  instrumentId: row.instrumentId,
  kind: row.kind,
  recordDate: iso(row.recordDate),
  paymentDate: iso(row.paymentDate),
  perUnit: Number(row.perUnit.toString()),
  note: row.note,
  requestedBy: row.requestedBy,
  approvedBy: row.approvedBy,
  createdAt: row.createdAt,
  annulledAt: row.annulledAt,
  annulledBy: row.annulledBy,
  annulReason: row.annulReason,
});
export type StoredAssetEvent = ReturnType<typeof toAssetEvent>;

export async function events(filter: { instrumentId?: string; activeOnly?: boolean } = {}) {
  const rows = await prisma.assetEvent.findMany({
    where: {
      ...(filter.instrumentId ? { instrumentId: filter.instrumentId } : {}),
      ...(filter.activeOnly ? { annulledAt: null } : {}),
    },
    orderBy: [{ recordDate: 'desc' }, { createdAt: 'desc' }],
  });
  return rows.map(toAssetEvent);
}

export async function findEvent(id: string) {
  const row = await prisma.assetEvent.findUnique({ where: { id } });
  return row ? toAssetEvent(row) : null;
}

/** Nomes dos instrumentos, como o cadastro os conhece hoje. */
export async function instrumentNames(ids: string[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) return new Map();
  const rows = await prisma.instrument.findMany({
    where: { id: { in: wanted } },
    select: { id: true, versions: currentName },
  });
  return new Map(rows.map((row) => [row.id, row.versions[0]?.name ?? row.id]));
}

/** Os ativos que algum livro aberto já teve: os que podem ter evento lançado aqui. */
export async function bookInstruments(): Promise<string[]> {
  const rows = await prisma.ledgerLeg.findMany({
    where: { account: 'ativo', instrumentId: { not: null } },
    distinct: ['instrumentId'],
    select: { instrumentId: true },
  });
  return rows.flatMap((row) => (row.instrumentId ? [row.instrumentId] : []));
}

/**
 * O que cada livro aberto tinha do ativo no fim do dia, como se sabe hoje: só livros com corte
 * até o dia (antes do corte, o evento já está no saldo inicial); lançamentos estornados saem.
 */
export async function holdingsAt(instrumentId: string, date: string): Promise<Holding[]> {
  const cutoffs = await prisma.ledgerCutoff.findMany({
    where: { cutoffDate: { lte: day(date) } },
    select: { classId: true, fundId: true },
  });
  if (cutoffs.length === 0) return [];
  const legs = await prisma.ledgerLeg.findMany({
    where: {
      account: 'ativo',
      instrumentId,
      entry: {
        classId: { in: cutoffs.map((c) => c.classId) },
        tradeDate: { lte: day(date) },
        kind: { not: 'estorno' },
        reversedBy: { is: null },
      },
    },
    select: { quantity: true, amount: true, entry: { select: { classId: true } } },
  });
  return cutoffs.map((cutoff) => {
    const own = legs.filter((leg) => leg.entry.classId === cutoff.classId);
    return {
      classId: cutoff.classId,
      fundId: cutoff.fundId,
      quantity: own.reduce((total, leg) => total + Number(leg.quantity?.toString() ?? 0), 0),
      cost: own.reduce((total, leg) => total + Number(leg.amount.toString()), 0),
    };
  });
}

/** Os lançamentos que o evento gerou, com as pernas e o estorno, se houver. */
export async function entriesOfEvent(eventId: string) {
  return prisma.ledgerEntry.findMany({
    where: { source: 'evento', sourceRef: { path: ['evento_ativo'], equals: eventId } },
    orderBy: [{ tradeDate: 'asc' }, { recordedAt: 'asc' }],
    include: {
      legs: { orderBy: { legOrder: 'asc' } },
      reversedBy: { select: { id: true } },
    },
  });
}

/** Os lançamentos de todos os eventos, para o resumo da lista. */
export async function allEventEntries() {
  return prisma.ledgerEntry.findMany({
    where: { source: 'evento', kind: 'evento' },
    select: {
      classId: true,
      sourceRef: true,
      reversedBy: { select: { id: true } },
      legs: { select: { account: true, amount: true } },
    },
  });
}

export interface EventToCreate {
  instrumentId: string;
  kind: string;
  recordDate: string;
  paymentDate: string;
  perUnit: number;
  note: string | null;
  requestedBy: string;
  approvedBy: string;
}

/**
 * Grava o evento aprovado e os lançamentos de cada livro numa transação: ou entra tudo, ou nada.
 */
export async function createWithEntries(params: {
  event: EventToCreate;
  books: { fundId: string; classId: string; entries: EventEntry[] }[];
}) {
  return prisma.$transaction(async (tx) => {
    const { event } = params;
    const created = await tx.assetEvent.create({
      data: {
        instrumentId: event.instrumentId,
        kind: event.kind,
        recordDate: day(event.recordDate),
        paymentDate: day(event.paymentDate),
        perUnit: event.perUnit,
        note: event.note,
        requestedBy: event.requestedBy,
        approvedBy: event.approvedBy,
      },
      select: { id: true },
    });
    let entries = 0;
    for (const book of params.books) {
      for (const entry of book.entries) {
        await tx.ledgerEntry.create({
          data: {
            fundId: book.fundId,
            classId: book.classId,
            kind: entry.kind,
            tradeDate: day(entry.tradeDate),
            settlementDate: entry.settlementDate ? day(entry.settlementDate) : null,
            description: entry.description,
            source: 'evento',
            sourceRef: toJson({ evento_ativo: created.id }),
            recordedBy: event.approvedBy,
            legs: {
              create: entry.legs.map((leg, i) => ({
                legOrder: i + 1,
                account: leg.account,
                instrumentId: leg.instrumentId ?? null,
                quantity: leg.quantity ?? null,
                amount: leg.amount,
                note: leg.note ?? null,
              })),
            },
          },
        });
        entries += 1;
      }
    }
    return { id: created.id, entries };
  });
}

/**
 * Anula o evento numa transação: estorna cada lançamento dele ainda não estornado e marca o
 * evento como anulado, com o motivo. Nada se apaga.
 */
export async function annulWithReversals(params: {
  id: string;
  by: string;
  reason: string;
  now: Date;
}) {
  return prisma.$transaction(async (tx) => {
    const originals = await tx.ledgerEntry.findMany({
      where: {
        source: 'evento',
        sourceRef: { path: ['evento_ativo'], equals: params.id },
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
          sourceRef: toJson({ motivo: params.reason, evento_ativo: params.id }),
          recordedBy: params.by,
        },
      });
    }
    await tx.assetEvent.update({
      where: { id: params.id },
      data: { annulledAt: params.now, annulledBy: params.by, annulReason: params.reason },
    });
    return { reversed: originals.length };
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
