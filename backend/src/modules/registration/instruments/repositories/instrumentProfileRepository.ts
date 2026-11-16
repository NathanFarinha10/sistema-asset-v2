import type { Prisma } from '@prisma/client';

import type { BitemporalRow, WritePlan } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';

import type { FieldSource } from '../utils/loadRows';
import type { ProfileValue } from '../utils/profileFields';

/**
 * A ficha por tipo e os documentos do instrumento. A ficha é bitemporal (ADR 0004); o
 * documento não se apaga, se retira (regra de dado 5).
 */

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

export interface ProfileData {
  category: string;
  fields: Record<string, ProfileValue>;
  fieldSources: Record<string, FieldSource>;
  recordedBy: string | null;
}

/** As linhas da ficha que o sistema conhece hoje (o conhecimento em aberto). */
export async function knownProfiles(instrumentId: string): Promise<BitemporalRow<ProfileData>[]> {
  const rows = await prisma.instrumentProfile.findMany({
    where: { instrumentId, knownTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return rows.map((row) => ({
    rowId: row.id,
    entityId: row.instrumentId,
    data: {
      category: row.category,
      fields: (row.fields ?? {}) as Record<string, ProfileValue>,
      fieldSources: (row.fieldSources ?? {}) as Record<string, FieldSource>,
      recordedBy: row.recordedBy,
    },
    validFrom: row.validFrom,
    validTo: row.validTo,
    knownFrom: row.knownFrom,
    knownTo: row.knownTo,
  }));
}

/** Aplica o plano bitemporal da ficha numa transação. */
export async function recordProfile(instrumentId: string, plan: WritePlan<ProfileData>) {
  await prisma.$transaction(async (tx) => {
    for (const closing of plan.closeKnowledge) {
      await tx.instrumentProfile.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    await tx.instrumentProfile.createMany({
      data: plan.insert.map((row) => ({
        instrumentId,
        category: row.data.category,
        fields: toJson(row.data.fields),
        fieldSources: toJson(row.data.fieldSources),
        recordedBy: row.data.recordedBy,
        validFrom: row.validFrom,
        validTo: row.validTo,
        knownFrom: row.knownFrom,
        knownTo: row.knownTo,
      })),
    });
  });
}

/** A categoria vigente do instrumento agora (a ficha segue o catálogo dela). */
export async function currentCategory(instrumentId: string, now: Date) {
  const row = await prisma.instrumentVersion.findFirst({
    where: {
      instrumentId,
      knownTo: null,
      validFrom: { lte: now },
      OR: [{ validTo: null }, { validTo: { gt: now } }],
    },
    select: { category: true },
  });
  return row?.category ?? null;
}

/* --------------------------------------- documentos --------------------------------------- */

export async function listDocuments(instrumentId: string) {
  return prisma.instrumentDocument.findMany({
    where: { instrumentId },
    orderBy: [{ refDate: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function createDocument(data: Prisma.InstrumentDocumentUncheckedCreateInput) {
  const row = await prisma.instrumentDocument.create({ data, select: { id: true } });
  return row.id;
}

export async function findDocument(id: string) {
  return prisma.instrumentDocument.findUnique({ where: { id } });
}

export async function withdrawDocument(id: string, by: string | null, reason: string, now: Date) {
  await prisma.instrumentDocument.update({
    where: { id },
    data: { withdrawnAt: now, withdrawnBy: by, withdrawReason: reason },
  });
}

/** Os nomes de quem enviou e retirou, para a lista. */
export async function userNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(users.map((user) => [user.id, user.name]));
}
