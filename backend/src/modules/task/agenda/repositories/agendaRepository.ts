import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import { closeWorkItems, openWorkItem, type WorkItemDraft } from '@shared/database/workQueue';
import { instrumentDocumentGroup, MANAGER_DOCUMENT_GROUP } from '@shared/domain/subjectDocuments';

import type { Subject } from '../utils/subject';

/**
 * As obrigações, as ocorrências e os documentos do fundo, da gestora e do ativo. Lê o cadastro e
 * as boletas sem importar esses módulos. A ocorrência e o item de fila mudam juntos, na mesma
 * transação.
 */

export const QUEUE_ORIGIN = 'agenda';

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

const seriesSelect = {
  id: true,
  fundId: true,
  managerUnitId: true,
  instrumentId: true,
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

/** O filtro de série do sujeito: o fundo, a gestora ou o ativo (sem sujeito, todas). */
export function seriesWhere(subject?: Subject | null): Prisma.ObligationSeriesWhereInput {
  if (!subject) return {};
  if (subject.kind === 'fundo') return { fundId: subject.id };
  if (subject.kind === 'gestora') return { managerUnitId: subject.id };
  return { instrumentId: subject.id };
}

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

export async function listSeries(subject?: Subject | null) {
  return prisma.obligationSeries.findMany({
    where: seriesWhere(subject),
    select: {
      ...seriesSelect,
      _count: { select: { occurrences: { where: { status: 'pendente' } } } },
    },
    orderBy: [{ stoppedAt: { sort: 'asc', nulls: 'first' } }, { title: 'asc' }],
  });
}

/** A vida de cada evento do sujeito (criado, encerrado e por quem), para o histórico. */
export async function seriesLifecycleOf(subject: Subject) {
  return prisma.obligationSeries.findMany({
    where: seriesWhere(subject),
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
 * Os vencimentos do sujeito que já têm história: os que já passaram (cumpridos, cancelados ou
 * atrasados) e os cumpridos adiantados. Ficam de fora os cancelados só porque o evento foi
 * encerrado: o encerramento já conta isso.
 */
export async function occurrencesHistoryOf(subject: Subject, today: string) {
  return prisma.obligationOccurrence.findMany({
    where: {
      series: seriesWhere(subject),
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

const evidenceSelect = {
  where: { withdrawnAt: null },
  select: { id: true, title: true, type: true, fileName: true },
} as const;

const occurrenceInclude = {
  series: { select: seriesSelect },
  evidence: evidenceSelect,
  managerEvidence: evidenceSelect,
  instrumentEvidence: evidenceSelect,
} satisfies Prisma.ObligationOccurrenceInclude;

export type OccurrenceRow = Prisma.ObligationOccurrenceGetPayload<{
  include: typeof occurrenceInclude;
}>;

export async function occurrencesBetween(from: string, to: string, subject?: Subject | null) {
  return prisma.obligationOccurrence.findMany({
    where: {
      dueDate: { gte: day(from), lte: day(to) },
      ...(subject ? { series: seriesWhere(subject) } : {}),
    },
    include: occurrenceInclude,
    orderBy: [{ dueDate: 'asc' }],
  });
}

/** As pendentes vencidas antes de `from` (ficam na lista até alguém cumprir ou cancelar). */
export async function overdueBefore(from: string, subject?: Subject | null) {
  return prisma.obligationOccurrence.findMany({
    where: {
      status: 'pendente',
      dueDate: { lt: day(from) },
      ...(subject ? { series: seriesWhere(subject) } : {}),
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

/** O nome e o CNPJ de hoje de cada gestora (unidade do tipo `gestora`), pelo id da unidade. */
export async function managerUnits(ids?: readonly string[]) {
  const units = await prisma.orgUnit.findMany({
    where: { kind: 'gestora', ...(ids ? { id: { in: [...ids] } } : {}) },
    select: {
      id: true,
      versions: {
        where: { knownTo: null, validTo: null },
        orderBy: { validFrom: 'desc' },
        take: 1,
        select: { name: true, cnpj: true },
      },
    },
  });
  return new Map(
    units.map((u) => [
      u.id,
      { name: u.versions[0]?.name ?? u.id, cnpj: u.versions[0]?.cnpj ?? null },
    ]),
  );
}

/** O nome de hoje de cada ativo (instrumento), pelo id. */
export async function instrumentNames(ids: readonly string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const rows = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: [...ids] }, knownTo: null, validTo: null },
    orderBy: { validFrom: 'desc' },
    select: { instrumentId: true, name: true },
  });
  const names = new Map<string, string>();
  for (const row of rows) if (!names.has(row.instrumentId)) names.set(row.instrumentId, row.name);
  return names;
}

export async function managerExists(unitId: string) {
  return (await prisma.orgUnit.count({ where: { id: unitId, kind: 'gestora' } })) > 0;
}

export async function instrumentExists(instrumentId: string) {
  return (await prisma.instrument.count({ where: { id: instrumentId } })) > 0;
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

/* -------------------------- documentos da gestora e do ativo -------------------------- */

/** O documento de qualquer sujeito, no mesmo formato (o que a regra do vigente e o histórico leem). */
export interface SubjectDocumentRow {
  id: string;
  group: string;
  type: string;
  title: string;
  refDate: Date;
  summary: string | null;
  counterparty: string | null;
  validTo: Date | null;
  fileName: string | null;
  fileSha256: string | null;
  createdBy: string | null;
  createdAt: Date;
  withdrawnAt: Date | null;
  withdrawReason: string | null;
}

const slimDocumentSelect = {
  id: true,
  type: true,
  title: true,
  refDate: true,
  validTo: true,
  fileName: true,
  fileSha256: true,
  createdBy: true,
  createdAt: true,
  withdrawnAt: true,
  withdrawReason: true,
} as const;

/** Todos os documentos do sujeito (inclusive os retirados), do mais novo para o mais antigo. */
export async function documentsOfSubject(subject: Subject): Promise<SubjectDocumentRow[]> {
  const order = [{ refDate: 'desc' as const }, { createdAt: 'desc' as const }];
  if (subject.kind === 'fundo') {
    return prisma.fundDocument.findMany({
      where: { fundId: subject.id },
      select: documentSelect,
      orderBy: order,
      take: 500,
    });
  }
  if (subject.kind === 'gestora') {
    const rows = await prisma.managerDocument.findMany({
      where: { unitId: subject.id },
      select: slimDocumentSelect,
      orderBy: order,
      take: 500,
    });
    return rows.map((r) => ({
      ...r,
      group: MANAGER_DOCUMENT_GROUP,
      summary: null,
      counterparty: null,
    }));
  }
  const rows = await prisma.instrumentDocument.findMany({
    where: { instrumentId: subject.id },
    select: slimDocumentSelect,
    orderBy: order,
    take: 500,
  });
  return rows.map((r) => ({
    ...r,
    group: instrumentDocumentGroup(r.type),
    summary: null,
    counterparty: null,
  }));
}

export interface NewSubjectDocument {
  type: string;
  title: string;
  refDate: Date;
  validTo: Date | null;
  occurrenceId: string | null;
  fileName: string;
  fileSha256: string;
  fileSize: number;
  fileType: string;
  createdBy: string | null;
}

export async function createManagerDocument(unitId: string, data: NewSubjectDocument) {
  return prisma.managerDocument.create({ data: { unitId, ...data }, select: { id: true } });
}

export async function createInstrumentDocument(instrumentId: string, data: NewSubjectDocument) {
  return prisma.instrumentDocument.create({
    data: { instrumentId, ...data },
    select: { id: true },
  });
}

export type FoundDocument =
  | {
      kind: 'fundo';
      fundId: string;
      fileSha256: string | null;
      fileName: string | null;
      fileType: string | null;
      withdrawnAt: Date | null;
    }
  | {
      kind: 'gestora';
      unitId: string;
      fileSha256: string | null;
      fileName: string | null;
      fileType: string | null;
      withdrawnAt: Date | null;
    }
  | {
      kind: 'ativo';
      instrumentId: string;
      fileSha256: string | null;
      fileName: string | null;
      fileType: string | null;
      withdrawnAt: Date | null;
    };

/** Acha o documento pelo id, em qualquer das três tabelas (os ids são UUIDs de tabelas distintas). */
export async function findAnyDocument(id: string): Promise<FoundDocument | null> {
  const fund = await prisma.fundDocument.findUnique({ where: { id }, select: documentSelect });
  if (fund) return { kind: 'fundo', ...fund };
  const manager = await prisma.managerDocument.findUnique({
    where: { id },
    select: { unitId: true, fileSha256: true, fileName: true, fileType: true, withdrawnAt: true },
  });
  if (manager) return { kind: 'gestora', ...manager };
  const instrument = await prisma.instrumentDocument.findUnique({
    where: { id },
    select: {
      instrumentId: true,
      fileSha256: true,
      fileName: true,
      fileType: true,
      withdrawnAt: true,
    },
  });
  return instrument ? { kind: 'ativo', ...instrument } : null;
}

export async function withdrawSubjectDocument(
  kind: Subject['kind'],
  id: string,
  by: string | null,
  reason: string,
  now: Date,
) {
  const data = { withdrawnAt: now, withdrawnBy: by, withdrawReason: reason };
  if (kind === 'fundo') return prisma.fundDocument.update({ where: { id }, data });
  if (kind === 'gestora') return prisma.managerDocument.update({ where: { id }, data });
  return prisma.instrumentDocument.update({ where: { id }, data });
}

/** O sujeito da ocorrência: confere se a evidência é do mesmo sujeito do evento. */
export async function occurrenceSubject(occurrenceId: string) {
  const row = await prisma.obligationOccurrence.findUnique({
    where: { id: occurrenceId },
    select: { series: { select: { fundId: true, managerUnitId: true, instrumentId: true } } },
  });
  return row?.series ?? null;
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
