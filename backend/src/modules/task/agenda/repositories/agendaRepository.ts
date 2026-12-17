import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import { closeWorkItems, openWorkItem, type WorkItemDraft } from '@shared/database/workQueue';

/**
 * As obrigações, as ocorrências e os documentos do fundo. Lê o cadastro e as boletas sem importar
 * esses módulos. A ocorrência e o item de fila mudam juntos, na mesma transação.
 */

export const QUEUE_ORIGIN = 'agenda';

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

const seriesSelect = {
  id: true,
  fundId: true,
  classId: true,
  title: true,
  category: true,
  areaSlug: true,
  rule: true,
  startsOn: true,
  endsOn: true,
  leadDays: true,
  notes: true,
  templateKey: true,
  legacyRef: true,
  stoppedAt: true,
} satisfies Prisma.ObligationSeriesSelect;

export type SeriesRow = Prisma.ObligationSeriesGetPayload<{ select: typeof seriesSelect }>;

export async function activeSeries() {
  return prisma.obligationSeries.findMany({ where: { stoppedAt: null }, select: seriesSelect });
}

export async function findSeries(id: string) {
  return prisma.obligationSeries.findUnique({ where: { id }, select: seriesSelect });
}

export async function seriesOfFund(fundId: string) {
  return prisma.obligationSeries.findMany({
    where: { fundId },
    select: seriesSelect,
    orderBy: { title: 'asc' },
  });
}

export async function listSeries(fundId?: string) {
  return prisma.obligationSeries.findMany({
    where: fundId ? { fundId } : {},
    select: {
      ...seriesSelect,
      _count: { select: { occurrences: { where: { status: 'pendente' } } } },
    },
    orderBy: [{ stoppedAt: { sort: 'asc', nulls: 'first' } }, { title: 'asc' }],
  });
}

/** A vida de cada evento do fundo (criado, encerrado e por quem), para o histórico. */
export async function seriesLifecycleOfFund(fundId: string) {
  return prisma.obligationSeries.findMany({
    where: { fundId },
    select: {
      id: true,
      title: true,
      category: true,
      createdAt: true,
      createdBy: true,
      stoppedAt: true,
      stoppedBy: true,
      stopReason: true,
    },
    orderBy: { createdAt: 'desc' },
  });
}

/**
 * Os vencimentos do fundo que já têm história: os que já passaram (cumpridos, cancelados ou
 * atrasados) e os cumpridos adiantados. Ficam de fora os cancelados só porque o evento foi
 * encerrado: o encerramento já conta isso.
 */
export async function occurrencesHistoryOfFund(fundId: string, today: string) {
  return prisma.obligationOccurrence.findMany({
    where: {
      series: { fundId },
      OR: [{ dueDate: { lte: day(today) } }, { status: 'cumprida' }],
      NOT: { status: 'cancelada', closeNote: { startsWith: 'Série encerrada' } },
    },
    select: {
      id: true,
      dueDate: true,
      status: true,
      closedAt: true,
      closedBy: true,
      closeNote: true,
      series: { select: { title: true, category: true } },
    },
    orderBy: [{ dueDate: 'desc' }],
    take: 1000,
  });
}

/** Os nomes de quem fez (cumpriu, cancelou, guardou o documento). */
export async function userNames(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (wanted.length === 0) return new Map<string, string>();
  const rows = await prisma.user.findMany({
    where: { id: { in: wanted } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((r) => [r.id, r.name]));
}

export async function createSeries(data: Prisma.ObligationSeriesUncheckedCreateInput) {
  return prisma.obligationSeries.create({ data });
}

export async function stopSeries(id: string, by: string | null, reason: string, now: Date) {
  return prisma.$transaction(async (tx) => {
    await tx.obligationSeries.update({
      where: { id },
      data: { stoppedAt: now, stoppedBy: by, stopReason: reason },
    });
    // As ocorrências pendentes futuras deixam de valer.
    const future = await tx.obligationOccurrence.findMany({
      where: { seriesId: id, status: 'pendente', dueDate: { gt: now } },
      select: { id: true },
    });
    for (const o of future) {
      await tx.obligationOccurrence.update({
        where: { id: o.id },
        data: {
          status: 'cancelada',
          closedAt: now,
          closedBy: by,
          closeNote: `Série encerrada: ${reason}`,
        },
      });
      await closeWorkItems(tx, {
        origin: QUEUE_ORIGIN,
        subjectId: o.id,
        status: 'CANCELED',
        comment: `Série encerrada: ${reason}`,
        actorId: by,
        now,
      });
    }
    return future.length;
  });
}

/** Cria as ocorrências que faltam (única por série e data: chamar de novo não duplica). */
export async function insertOccurrences(seriesId: string, dates: string[]) {
  if (dates.length === 0) return 0;
  const r = await prisma.obligationOccurrence.createMany({
    data: dates.map((d) => ({ seriesId, dueDate: day(d) })),
    skipDuplicates: true,
  });
  return r.count;
}

const occurrenceInclude = {
  series: { select: seriesSelect },
  evidence: {
    where: { withdrawnAt: null },
    select: { id: true, title: true, type: true, fileName: true },
  },
} satisfies Prisma.ObligationOccurrenceInclude;

export type OccurrenceRow = Prisma.ObligationOccurrenceGetPayload<{
  include: typeof occurrenceInclude;
}>;

export async function occurrencesBetween(from: string, to: string, fundId?: string) {
  return prisma.obligationOccurrence.findMany({
    where: {
      dueDate: { gte: day(from), lte: day(to) },
      ...(fundId ? { series: { fundId } } : {}),
    },
    include: occurrenceInclude,
    orderBy: [{ dueDate: 'asc' }],
  });
}

/** As pendentes vencidas antes de `from` (ficam na lista até alguém cumprir ou cancelar). */
export async function overdueBefore(from: string, fundId?: string) {
  return prisma.obligationOccurrence.findMany({
    where: {
      status: 'pendente',
      dueDate: { lt: day(from) },
      ...(fundId ? { series: { fundId } } : {}),
    },
    include: occurrenceInclude,
    orderBy: [{ dueDate: 'asc' }],
  });
}

export async function pendingWithoutItem() {
  return prisma.obligationOccurrence.findMany({
    where: { status: 'pendente', queueItemId: null, series: { stoppedAt: null } },
    include: occurrenceInclude,
  });
}

export async function findOccurrence(id: string) {
  return prisma.obligationOccurrence.findUnique({ where: { id }, include: occurrenceInclude });
}

export async function openItemFor(occurrenceId: string, draft: WorkItemDraft, now: Date) {
  return prisma.$transaction(async (tx) => {
    const itemId = await openWorkItem(tx, draft, null, now);
    await tx.obligationOccurrence.update({
      where: { id: occurrenceId },
      data: { queueItemId: itemId },
    });
    return itemId;
  });
}

/** Cumpre ou cancela a ocorrência e fecha o item da fila junto. */
export async function closeOccurrence(params: {
  id: string;
  status: 'cumprida' | 'cancelada';
  by: string | null;
  note: string | null;
  now: Date;
}) {
  return prisma.$transaction(async (tx) => {
    const fresh = await tx.obligationOccurrence.findUnique({
      where: { id: params.id },
      select: { status: true },
    });
    if (fresh?.status !== 'pendente') return { conflict: true as const };
    await tx.obligationOccurrence.update({
      where: { id: params.id },
      data: {
        status: params.status,
        closedAt: params.now,
        closedBy: params.by,
        closeNote: params.note,
      },
    });
    await closeWorkItems(tx, {
      origin: QUEUE_ORIGIN,
      subjectId: params.id,
      status: params.status === 'cumprida' ? 'RESOLVED' : 'CANCELED',
      comment:
        params.status === 'cumprida'
          ? 'Evento finalizado na Agenda.'
          : `Ocorrência cancelada: ${params.note ?? ''}`,
      actorId: params.by,
      now: params.now,
    });
    return { conflict: false as const };
  });
}

/* ------------------------------------ cadastro ------------------------------------ */

export async function funds() {
  const rows = await prisma.fundVersion.findMany({
    where: { knownTo: null, validTo: null },
    select: { fundId: true, name: true, anbimaTypeCode: true },
    orderBy: { name: 'asc' },
  });
  return rows;
}

export async function fundExists(fundId: string) {
  return (await prisma.fund.count({ where: { id: fundId } })) > 0;
}

export async function classBelongsTo(classId: string, fundId: string) {
  return (await prisma.fundClass.count({ where: { id: classId, fundId } })) > 0;
}

export async function fundIdByCnpj(cnpj: string) {
  return (await prisma.fund.findUnique({ where: { cnpj }, select: { id: true } }))?.id ?? null;
}

export async function legacySeriesExists(legacyId: string) {
  const row = await prisma.obligationSeries.findFirst({
    where: { legacyRef: { path: ['id'], equals: legacyId } },
    select: { id: true },
  });
  return row !== null;
}

/* ------------------------------------ documentos ------------------------------------ */

const documentSelect = {
  id: true,
  fundId: true,
  classId: true,
  group: true,
  type: true,
  title: true,
  refDate: true,
  summary: true,
  counterparty: true,
  validFrom: true,
  validTo: true,
  protocol: true,
  occurrenceId: true,
  fileName: true,
  fileSha256: true,
  fileSize: true,
  fileType: true,
  createdBy: true,
  createdAt: true,
  withdrawnAt: true,
  withdrawReason: true,
} satisfies Prisma.FundDocumentSelect;

export type DocumentRow = Prisma.FundDocumentGetPayload<{ select: typeof documentSelect }>;

export async function documents(filter: { fundId?: string; includeWithdrawn?: boolean }) {
  return prisma.fundDocument.findMany({
    where: {
      ...(filter.fundId ? { fundId: filter.fundId } : {}),
      ...(filter.includeWithdrawn ? {} : { withdrawnAt: null }),
    },
    select: documentSelect,
    orderBy: [{ refDate: 'desc' }, { createdAt: 'desc' }],
    take: 500,
  });
}

export async function findDocument(id: string) {
  return prisma.fundDocument.findUnique({ where: { id }, select: documentSelect });
}

export async function createDocument(data: Prisma.FundDocumentUncheckedCreateInput) {
  return prisma.fundDocument.create({ data, select: documentSelect });
}

export async function withdrawDocument(id: string, by: string | null, reason: string, now: Date) {
  return prisma.fundDocument.update({
    where: { id },
    data: { withdrawnAt: now, withdrawnBy: by, withdrawReason: reason },
  });
}

/** Os contratos vigentes que vencem até `until` ou já venceram (regras 8 e 9). */
export async function contractsUntil(until: string) {
  return prisma.fundDocument.findMany({
    where: {
      withdrawnAt: null,
      type: { startsWith: 'contrato_' },
      validTo: { lte: day(until) },
    },
    select: documentSelect,
    orderBy: { validTo: 'asc' },
  });
}

/** As liquidações na janela (boletas não canceladas com liquidação), para a Agenda. */
export async function settlementsBetween(from: string, to: string) {
  const rows = await prisma.boleta.findMany({
    where: {
      settlementDate: { gte: day(from), lte: day(to) },
      status: { not: 'cancelada' },
    },
    select: { id: true, fundId: true, kind: true, settlementDate: true, description: true },
    orderBy: { settlementDate: 'asc' },
  });
  return rows.map((r) => ({
    id: r.id,
    fundId: r.fundId,
    kind: r.kind,
    date: r.settlementDate ? iso(r.settlementDate) : null,
    description: r.description,
  }));
}
