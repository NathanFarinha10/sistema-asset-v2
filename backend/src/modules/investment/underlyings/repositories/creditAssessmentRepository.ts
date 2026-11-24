import { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import type { CreditAssessment } from '../utils/creditAssessment';
import type { CreditExposure } from '../utils/creditTypes';

/**
 * A metodologia de crédito e as execuções do motor (tabelas `credit_methodology_versions` e
 * `credit_assessment_runs`). Só se acrescenta (ADR 0004 e 0008): uma versão nova fecha a anterior, e
 * cada execução guarda as entradas, a versão e a saída.
 */

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const isoDay = (date: Date) => date.toISOString().slice(0, 10);

const knownWhere = (knownAt: Date) => ({
  knownFrom: { lte: knownAt },
  OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }],
});

export interface MethodologyRow {
  id: string;
  label: string;
  description: string | null;
  payload: unknown;
  source: string;
  validFrom: string;
  knownFrom: string;
}

/** A versão da metodologia que valia e era conhecida em `knownAt`. */
export async function activeMethodology(knownAt: Date): Promise<MethodologyRow | null> {
  const row = await prisma.creditMethodologyVersion.findFirst({
    where: { ...knownWhere(knownAt), validFrom: { lte: knownAt }, validTo: null },
    orderBy: { validFrom: 'desc' },
  });
  return row
    ? {
        id: row.id,
        label: row.label,
        description: row.description,
        payload: row.payload,
        source: row.source,
        validFrom: row.validFrom.toISOString(),
        knownFrom: row.knownFrom.toISOString(),
      }
    : null;
}

/**
 * Grava uma versão nova e fecha a que valia (vigência e conhecimento): nunca se apaga. Quem chama já
 * validou o conteúdo.
 */
export async function createMethodologyVersion(input: {
  label: string;
  description: string | null;
  payload: unknown;
  originId: string | null;
  source: string;
  recordedBy: string | null;
  now: Date;
}): Promise<string> {
  return prisma.$transaction(async (tx) => {
    await tx.creditMethodologyVersion.updateMany({
      where: { knownTo: null, validTo: null },
      data: { validTo: input.now, knownTo: input.now },
    });
    const created = await tx.creditMethodologyVersion.create({
      data: {
        label: input.label,
        description: input.description,
        payload: toJson(input.payload),
        originId: input.originId,
        source: input.source,
        validFrom: input.now,
        knownFrom: input.now,
        recordedBy: input.recordedBy,
      },
      select: { id: true },
    });
    return created.id;
  });
}

/** As versões da metodologia (vigente e encerradas), da mais nova para a mais antiga. */
export async function methodologyHistory() {
  const rows = await prisma.creditMethodologyVersion.findMany({
    orderBy: { validFrom: 'desc' },
    select: {
      id: true,
      label: true,
      description: true,
      source: true,
      originId: true,
      validFrom: true,
      validTo: true,
      recordedBy: true,
    },
  });
  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    description: row.description,
    source: row.source,
    originId: row.originId,
    validFrom: row.validFrom.toISOString(),
    validTo: row.validTo ? row.validTo.toISOString() : null,
    recordedBy: row.recordedBy,
  }));
}

export interface RunRow {
  id: string;
  methodologyVersionId: string;
  methodologyLabel: string;
  referenceDate: string;
  knownAt: string;
  engineVersions: Record<string, string>;
  inputsHash: string;
  results: CreditAssessment['items'];
  summary: CreditAssessment['summary'];
  createdAt: string;
  createdBy: string | null;
}

type RunWithVersion = Prisma.CreditAssessmentRunGetPayload<{
  include: { methodologyVersion: { select: { label: true } } };
}>;

const toRun = (row: RunWithVersion): RunRow => ({
  id: row.id,
  methodologyVersionId: row.methodologyVersionId,
  methodologyLabel: row.methodologyVersion.label,
  referenceDate: isoDay(row.referenceDate),
  knownAt: row.knownAt.toISOString(),
  engineVersions: row.engineVersions as Record<string, string>,
  inputsHash: row.inputsHash,
  results: row.results as unknown as CreditAssessment['items'],
  summary: row.summary as unknown as CreditAssessment['summary'],
  createdAt: row.createdAt.toISOString(),
  createdBy: row.createdBy,
});

const withVersion = { methodologyVersion: { select: { label: true } } } as const;

export async function createRun(input: {
  methodologyVersionId: string;
  referenceDate: string;
  knownAt: Date;
  engineVersions: Record<string, string>;
  inputsHash: string;
  inputs: readonly CreditExposure[];
  assessment: CreditAssessment;
  createdBy: string | null;
  now: Date;
}): Promise<RunRow> {
  const row = await prisma.creditAssessmentRun.create({
    data: {
      methodologyVersionId: input.methodologyVersionId,
      referenceDate: day(input.referenceDate),
      knownAt: input.knownAt,
      engineVersions: toJson(input.engineVersions),
      inputsHash: input.inputsHash,
      inputs: toJson(input.inputs),
      results: toJson(input.assessment.items),
      summary: toJson(input.assessment.summary),
      createdAt: input.now,
      createdBy: input.createdBy,
    },
    include: withVersion,
  });
  return toRun(row);
}

/** A execução mais recente (a que a tela lê). */
export async function latestRun(): Promise<RunRow | null> {
  const row = await prisma.creditAssessmentRun.findFirst({
    orderBy: { createdAt: 'desc' },
    include: withVersion,
  });
  return row ? toRun(row) : null;
}

export async function listRuns(limit: number) {
  const rows = await prisma.creditAssessmentRun.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: {
      id: true,
      referenceDate: true,
      createdAt: true,
      engineVersions: true,
      summary: true,
      methodologyVersion: { select: { label: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    referenceDate: isoDay(row.referenceDate),
    createdAt: row.createdAt.toISOString(),
    methodologyLabel: row.methodologyVersion.label,
    engineVersions: row.engineVersions as Record<string, string>,
    summary: row.summary as unknown as CreditAssessment['summary'],
  }));
}
