import { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import type { CollateralRow } from './creditRepository';
import { toCollateralRow } from './creditRepository';

/**
 * As escritas do analista sobre uma CCI: decisões de análise, parâmetros do colateral e repasses,
 * marcos da execução 9.514 e correções de campos da servicer. Só se acrescenta (ADR 0004): o que
 * muda fecha o conhecimento da linha e abre outra, e o erro se corrige por estorno. Quem chama já
 * validou o conteúdo e a permissão.
 */

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const isoDay = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

export async function instrumentLabel(id: string): Promise<{ id: string; name: string } | null> {
  const instrument = await prisma.instrument.findUnique({
    where: { id },
    select: {
      id: true,
      versions: { where: { knownTo: null, validTo: null }, select: { name: true }, take: 1 },
    },
  });
  if (!instrument) return null;
  return { id: instrument.id, name: instrument.versions[0]?.name ?? instrument.id };
}

/* ------------------------------------------------ análise ------------------------------------------------ */

export interface OpenAnalysis {
  id: string;
  value: unknown;
  cleared: boolean;
  reason: string;
  validFrom: string;
}

/** A decisão aberta de um tipo (e critério) de uma CCI. */
export async function openAnalysis(
  instrumentId: string,
  kind: string,
  key: string,
): Promise<OpenAnalysis | null> {
  const row = await prisma.creditAnalysisEntry.findFirst({
    where: { instrumentId, kind, key, knownTo: null },
  });
  return row
    ? {
        id: row.id,
        value: row.value,
        cleared: row.cleared,
        reason: row.reason,
        validFrom: isoDay(row.validFrom) as string,
      }
    : null;
}

export async function recordAnalysis(input: {
  instrumentId: string;
  kind: string;
  key: string;
  /** Nulo limpa a decisão. */
  value: unknown;
  reason: string;
  validFrom: string;
  recordedBy: string | null;
  approvedBy: string | null;
  approvalRequestId: string | null;
  now: Date;
}): Promise<string> {
  return prisma.$transaction(async (tx) => {
    await tx.creditAnalysisEntry.updateMany({
      where: {
        instrumentId: input.instrumentId,
        kind: input.kind,
        key: input.key,
        knownTo: null,
      },
      data: { knownTo: input.now },
    });
    const created = await tx.creditAnalysisEntry.create({
      data: {
        instrumentId: input.instrumentId,
        kind: input.kind,
        key: input.key,
        value: toJson(input.value === null ? {} : input.value),
        cleared: input.value === null,
        reason: input.reason,
        source: 'manual',
        validFrom: day(input.validFrom),
        knownFrom: input.now,
        recordedBy: input.recordedBy,
        approvedBy: input.approvedBy,
        approvalRequestId: input.approvalRequestId,
      },
      select: { id: true },
    });
    return created.id;
  });
}

/** O histórico de decisões de uma CCI (vigentes e substituídas), da mais nova para a mais antiga. */
export async function analysisHistory(instrumentId: string) {
  const rows = await prisma.creditAnalysisEntry.findMany({
    where: { instrumentId },
    orderBy: { knownFrom: 'desc' },
  });
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    key: row.key,
    value: row.value,
    cleared: row.cleared,
    reason: row.reason,
    source: row.source,
    validFrom: isoDay(row.validFrom) as string,
    knownFrom: row.knownFrom.toISOString(),
    knownTo: row.knownTo ? row.knownTo.toISOString() : null,
    recordedBy: row.recordedBy,
    approvedBy: row.approvedBy,
  }));
}

/* ----------------------------------------------- colateral ----------------------------------------------- */

export interface CollateralPatch {
  hasRetention?: boolean | null;
  initialRetained?: number;
  targetLtv?: number | null;
  reviewMonths?: number | null;
  nextReview?: string | null;
  forcedSaleValue?: number | null;
  appraisalDate?: string | null;
  state?: string | null;
  location?: string | null;
  typology?: string | null;
  areaM2?: number | null;
  folderUrl?: string | null;
}

export async function openCollateral(instrumentId: string): Promise<CollateralRow | null> {
  const row = await prisma.creditCollateral.findFirst({
    where: { instrumentId, knownTo: null },
    orderBy: { knownFrom: 'desc' },
  });
  return row ? toCollateralRow(row) : null;
}

/**
 * Grava os parâmetros do colateral e os dados do imóvel: o que não veio no `patch` fica como estava
 * (merge parcial), `null` limpa. Fecha o conhecimento da linha anterior e abre a nova.
 */
export async function saveCollateral(input: {
  instrumentId: string;
  patch: CollateralPatch;
  reason: string | null;
  source: string;
  validFrom: string;
  recordedBy: string | null;
  now: Date;
}): Promise<{ id: string; changed: boolean }> {
  return prisma.$transaction(async (tx) => {
    const current = await tx.creditCollateral.findFirst({
      where: { instrumentId: input.instrumentId, knownTo: null },
      orderBy: { knownFrom: 'desc' },
    });
    const pick = <T>(key: keyof CollateralPatch, old: T): T =>
      key in input.patch ? ((input.patch[key] ?? null) as T) : old;
    const next = {
      hasRetention: pick('hasRetention', current?.hasRetention ?? null),
      initialRetained: input.patch.initialRetained ?? current?.initialRetained.toNumber() ?? 0,
      targetLtv: pick('targetLtv', current?.targetLtv?.toNumber() ?? null),
      reviewMonths: pick('reviewMonths', current?.reviewMonths ?? null),
      nextReview: pick('nextReview', isoDay(current?.nextReview ?? null)),
      forcedSaleValue: pick('forcedSaleValue', current?.forcedSaleValue?.toNumber() ?? null),
      appraisalDate: pick('appraisalDate', isoDay(current?.appraisalDate ?? null)),
      state: pick('state', current?.state ?? null),
      location: pick('location', current?.location ?? null),
      typology: pick('typology', current?.typology ?? null),
      areaM2: pick('areaM2', current?.areaM2?.toNumber() ?? null),
      folderUrl: pick('folderUrl', current?.folderUrl ?? null),
    };
    const before = current ? toCollateralRow(current) : null;
    const unchanged =
      before !== null &&
      before.hasRetention === next.hasRetention &&
      before.initialRetained === next.initialRetained &&
      before.targetLtv === next.targetLtv &&
      before.reviewMonths === next.reviewMonths &&
      before.nextReview === next.nextReview &&
      before.forcedSaleValue === next.forcedSaleValue &&
      before.appraisalDate === next.appraisalDate &&
      before.state === next.state &&
      before.location === next.location &&
      before.typology === next.typology &&
      before.areaM2 === next.areaM2 &&
      before.folderUrl === next.folderUrl;
    if (unchanged && before) return { id: before.id, changed: false };
    if (current) {
      await tx.creditCollateral.update({ where: { id: current.id }, data: { knownTo: input.now } });
    }
    const created = await tx.creditCollateral.create({
      data: {
        instrumentId: input.instrumentId,
        hasRetention: next.hasRetention,
        initialRetained: next.initialRetained,
        targetLtv: next.targetLtv,
        reviewMonths: next.reviewMonths,
        nextReview: next.nextReview ? day(next.nextReview) : null,
        forcedSaleValue: next.forcedSaleValue,
        appraisalDate: next.appraisalDate ? day(next.appraisalDate) : null,
        state: next.state,
        location: next.location,
        typology: next.typology,
        areaM2: next.areaM2,
        folderUrl: next.folderUrl,
        reason: input.reason,
        source: input.source,
        validFrom: day(input.validFrom),
        knownFrom: input.now,
        recordedBy: input.recordedBy,
      },
      select: { id: true },
    });
    return { id: created.id, changed: true };
  });
}

export async function findTransfer(id: string) {
  const row = await prisma.creditCollateralTransfer.findUnique({
    where: { id },
    include: { reversedBy: { select: { id: true } } },
  });
  return row
    ? {
        id: row.id,
        instrumentId: row.instrumentId,
        date: isoDay(row.occurredOn) as string,
        amount: row.amount.toNumber(),
        note: row.note,
        reversesId: row.reversesId,
        reversed: row.reversedBy !== null,
      }
    : null;
}

export async function addTransfer(input: {
  instrumentId: string;
  date: string;
  amount: number;
  note: string | null;
  reversesId: string | null;
  recordedBy: string | null;
  now: Date;
}): Promise<string> {
  const created = await prisma.creditCollateralTransfer.create({
    data: {
      instrumentId: input.instrumentId,
      occurredOn: day(input.date),
      amount: input.amount,
      note: input.note,
      reversesId: input.reversesId,
      recordedAt: input.now,
      recordedBy: input.recordedBy,
    },
    select: { id: true },
  });
  return created.id;
}

/* ------------------------------------------------ execução ------------------------------------------------ */

export async function findExecutionEvent(id: string) {
  const row = await prisma.creditExecutionEvent.findUnique({
    where: { id },
    include: { reversedBy: { select: { id: true } } },
  });
  return row
    ? {
        id: row.id,
        instrumentId: row.instrumentId,
        stage: row.stage,
        date: isoDay(row.occurredOn),
        reversesId: row.reversesId,
        reversed: row.reversedBy !== null,
      }
    : null;
}

export async function addExecutionEvent(input: {
  instrumentId: string;
  stage: string;
  date: string | null;
  note: string | null;
  reversesId: string | null;
  recordedBy: string | null;
  now: Date;
}): Promise<string> {
  const created = await prisma.creditExecutionEvent.create({
    data: {
      instrumentId: input.instrumentId,
      stage: input.stage,
      occurredOn: input.date ? day(input.date) : null,
      note: input.note,
      source: 'manual',
      reversesId: input.reversesId,
      recordedAt: input.now,
      recordedBy: input.recordedBy,
    },
    select: { id: true },
  });
  return created.id;
}

/* ------------------------------------------------ correções ------------------------------------------------ */

export async function openCorrection(instrumentId: string, field: string) {
  const row = await prisma.creditFieldCorrection.findFirst({
    where: { instrumentId, field, knownTo: null },
  });
  return row
    ? { id: row.id, value: row.value as string | number, source: row.source, reason: row.reason }
    : null;
}

/** Fixa o valor de um campo: a correção anterior do campo é fechada e a nova abre. */
export async function setCorrection(input: {
  instrumentId: string;
  field: string;
  value: string | number;
  reason: string;
  validFrom: string;
  recordedBy: string | null;
  now: Date;
}): Promise<string> {
  return prisma.$transaction(async (tx) => {
    await tx.creditFieldCorrection.updateMany({
      where: { instrumentId: input.instrumentId, field: input.field, knownTo: null },
      data: { knownTo: input.now },
    });
    const created = await tx.creditFieldCorrection.create({
      data: {
        instrumentId: input.instrumentId,
        field: input.field,
        value: toJson(input.value),
        reason: input.reason,
        source: 'manual',
        validFrom: day(input.validFrom),
        knownFrom: input.now,
        recordedBy: input.recordedBy,
      },
      select: { id: true },
    });
    return created.id;
  });
}

/** Solta a correção: fecha o conhecimento da linha, e o valor da servicer volta a valer. */
export async function releaseCorrection(
  instrumentId: string,
  field: string,
  now: Date,
): Promise<number> {
  const result = await prisma.creditFieldCorrection.updateMany({
    where: { instrumentId, field, knownTo: null },
    data: { knownTo: now },
  });
  return result.count;
}
