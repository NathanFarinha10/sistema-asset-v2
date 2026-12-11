import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import type { LedgerEntry, LedgerKind, LedgerLeg } from '../types/ledger.types';

const day = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;

export interface LegToWrite extends LedgerLeg {
  note?: string | null;
}

export async function findCutoff(classId: string) {
  return prisma.ledgerCutoff.findUnique({ where: { classId } });
}

/**
 * Abre o livro de uma classe numa transação: o lançamento de saldo inicial (com as pernas) e o
 * registro do corte. A classe só tem um corte (`class_id` único): abrir de novo é recusado
 * pelo banco, além de pelo service.
 */
export async function openCutoff(params: {
  fundId: string;
  classId: string;
  cutoffDate: string;
  sourcePositionId: string;
  legs: LegToWrite[];
  description: string;
  sourceRef: Record<string, unknown>;
  reason: string;
  userId: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const entry = await tx.ledgerEntry.create({
      data: {
        fundId: params.fundId,
        classId: params.classId,
        kind: 'saldo_inicial',
        tradeDate: day(params.cutoffDate),
        description: params.description,
        source: 'reconstrucao',
        reconstruction: true,
        sourceRef: toJson(params.sourceRef),
        recordedBy: params.userId,
        legs: {
          create: params.legs.map((leg, i) => ({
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
    const cutoff = await tx.ledgerCutoff.create({
      data: {
        fundId: params.fundId,
        classId: params.classId,
        cutoffDate: day(params.cutoffDate),
        sourcePositionId: params.sourcePositionId,
        openingEntryId: entry.id,
        reason: params.reason,
        decidedBy: params.userId,
      },
    });
    return { entry, cutoff };
  });
}

/** Os lançamentos de uma classe, com as pernas, no formato do motor de posição. */
export async function entriesOf(classId: string): Promise<LedgerEntry[]> {
  const rows = await prisma.ledgerEntry.findMany({
    where: { classId },
    include: { legs: { orderBy: { legOrder: 'asc' } } },
    orderBy: [{ tradeDate: 'asc' }, { recordedAt: 'asc' }],
  });
  return rows.map((row) => ({
    id: row.id,
    fundId: row.fundId,
    classId: row.classId,
    kind: row.kind as LedgerKind,
    tradeDate: row.tradeDate.toISOString().slice(0, 10),
    settlementDate: row.settlementDate ? row.settlementDate.toISOString().slice(0, 10) : null,
    description: row.description,
    legs: row.legs.map((leg) => ({
      account: leg.account as LedgerLeg['account'],
      instrumentId: leg.instrumentId,
      quantity: leg.quantity === null ? null : Number(leg.quantity),
      amount: Number(leg.amount),
    })),
    reversesId: row.reversesId,
    recordedAt: row.recordedAt,
    recordedBy: row.recordedBy,
    source: row.source,
    reconstruction: row.reconstruction,
  }));
}

const currentName = {
  where: { knownTo: null },
  orderBy: { validFrom: 'desc' as const },
  take: 1,
  select: { name: true },
};

/**
 * Os livros: toda classe em vigor, com os nomes do cadastro. A classe com saldo inicial
 * carregado traz o corte dela; a sem corte traz `defaultCutoff`, o dia em que o livro de todas
 * passou a valer. Os livros com corte próprio vêm primeiro.
 */
export async function listBooks(defaultCutoff: string) {
  const [cutoffs, classes] = await Promise.all([
    prisma.ledgerCutoff.findMany({ select: { classId: true, cutoffDate: true } }),
    prisma.fundClass.findMany({
      include: {
        fund: { select: { id: true, cnpj: true, versions: currentName } },
        versions: { where: { knownTo: null }, orderBy: { validFrom: 'desc' }, take: 1 },
      },
    }),
  ]);
  const counts = await prisma.ledgerEntry.groupBy({ by: ['classId'], _count: true });
  const cutoffOf = new Map(
    cutoffs.map((c) => [c.classId, c.cutoffDate.toISOString().slice(0, 10)]),
  );

  return classes
    .filter((fundClass) => !fundClass.versions[0]?.validTo || cutoffOf.has(fundClass.id))
    .map((fundClass) => ({
      classId: fundClass.id,
      fundId: fundClass.fundId,
      fundCnpj: fundClass.fund.cnpj,
      fundName: fundClass.fund.versions[0]?.name ?? fundClass.fund.cnpj,
      className: fundClass.versions[0]?.name ?? null,
      cutoffDate: cutoffOf.get(fundClass.id) ?? defaultCutoff,
      hasOwnCutoff: cutoffOf.has(fundClass.id),
      entries: counts.find((c) => c.classId === fundClass.id)?._count ?? 0,
    }))
    .sort(
      (a, b) =>
        Number(b.hasOwnCutoff) - Number(a.hasOwnCutoff) ||
        a.fundName.localeCompare(b.fundName, 'pt-BR'),
    );
}
/** O extrato da classe: lançamentos com pernas, nome do instrumento e quem anulou. */
export async function statementOf(classId: string) {
  return prisma.ledgerEntry.findMany({
    where: { classId },
    orderBy: [{ tradeDate: 'desc' }, { recordedAt: 'desc' }],
    include: {
      legs: {
        orderBy: { legOrder: 'asc' },
        include: { instrument: { select: { id: true, versions: currentName } } },
      },
      reversedBy: { select: { id: true, recordedAt: true, description: true } },
    },
  });
}
export type StatementRow = Awaited<ReturnType<typeof statementOf>>[number];

/** Nomes dos instrumentos, como o cadastro os conhece hoje. */
export async function instrumentNames(ids: string[]): Promise<Map<string, string>> {
  const rows = await prisma.instrument.findMany({
    where: { id: { in: ids } },
    select: { id: true, versions: currentName },
  });
  return new Map(rows.map((row) => [row.id, row.versions[0]?.name ?? row.id]));
}

export async function instrumentExists(id: string): Promise<boolean> {
  return (await prisma.instrument.count({ where: { id } })) > 0;
}

/**
 * Grava os lançamentos de uma boleta numa transação. Os lançamentos da mesma boleta (a
 * operação e a liquidação) compartilham `source_ref.boleta`, e o estorno anula o grupo.
 */
export async function postEntries(params: {
  fundId: string;
  classId: string;
  groupId: string;
  document: Record<string, unknown>;
  entries: {
    kind: string;
    tradeDate: string;
    settlementDate: string | null;
    description: string;
    legs: LegToWrite[];
  }[];
  userId: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const ids: string[] = [];
    for (const entry of params.entries) {
      const created = await tx.ledgerEntry.create({
        data: {
          fundId: params.fundId,
          classId: params.classId,
          kind: entry.kind,
          tradeDate: day(entry.tradeDate),
          settlementDate: entry.settlementDate ? day(entry.settlementDate) : null,
          description: entry.description,
          source: 'boleta',
          sourceRef: toJson({ boleta: params.groupId, documento: params.document }),
          recordedBy: params.userId,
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
      ids.push(created.id);
    }
    return ids;
  });
}

export async function findEntry(id: string) {
  return prisma.ledgerEntry.findUnique({ where: { id }, include: { reversedBy: true } });
}

/** Os lançamentos do mesmo grupo de boleta (a operação e a liquidação). */
export async function entriesOfGroup(classId: string, groupId: string) {
  return prisma.ledgerEntry.findMany({
    where: { classId, sourceRef: { path: ['boleta'], equals: groupId } },
    include: { reversedBy: true },
  });
}

/**
 * Estorna lançamentos numa transação: um estorno por lançamento, com o motivo. O banco
 * garante que um lançamento só é anulado uma vez (`reverses_id` único).
 */
export async function reverseEntries(params: {
  entries: { id: string; fundId: string; classId: string; tradeDate: Date; description: string }[];
  reason: string;
  userId: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const ids: string[] = [];
    for (const original of params.entries) {
      const created = await tx.ledgerEntry.create({
        data: {
          fundId: original.fundId,
          classId: original.classId,
          kind: 'estorno',
          tradeDate: original.tradeDate,
          description: `Estorno: ${original.description} — ${params.reason}`,
          reversesId: original.id,
          source: 'estorno',
          sourceRef: toJson({ motivo: params.reason }),
          recordedBy: params.userId,
        },
      });
      ids.push(created.id);
    }
    return ids;
  });
}
