import type { Prisma } from '@prisma/client';

import {
  asOfWhere,
  type AsOf,
  type BitemporalRow,
  type WritePlan,
} from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';

import type { Holder } from '@shared/domain/ownership';

/**
 * O quadro societário dos instrumentos. Bitemporal (ADR 0004): trocar o quadro fecha o
 * conhecimento da linha antiga e abre a nova; nada se apaga.
 */

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

export interface OwnershipData {
  holders: Holder[];
  source: string;
  note: string | null;
  recordedBy: string | null;
}

const toHolders = (value: unknown): Holder[] =>
  (Array.isArray(value) ? value : []).map((item) => {
    const row = item as Partial<Holder>;
    return {
      instrumentId: row.instrumentId ?? null,
      name: row.name ?? null,
      pct: row.pct ?? null,
    };
  });

/** As linhas do quadro de um instrumento que o sistema conhece hoje (o conhecimento em aberto). */
export async function knownOwnerships(
  instrumentId: string,
): Promise<BitemporalRow<OwnershipData>[]> {
  const rows = await prisma.instrumentOwnership.findMany({
    where: { instrumentId, knownTo: null },
    orderBy: { validFrom: 'asc' },
  });
  return rows.map((row) => ({
    rowId: row.id,
    entityId: row.instrumentId,
    data: {
      holders: toHolders(row.holders),
      source: row.source,
      note: row.note,
      recordedBy: row.recordedBy,
    },
    validFrom: row.validFrom,
    validTo: row.validTo,
    knownFrom: row.knownFrom,
    knownTo: row.knownTo,
  }));
}

/** Aplica o plano bitemporal do quadro numa transação. */
export async function recordOwnership(instrumentId: string, plan: WritePlan<OwnershipData>) {
  await prisma.$transaction(async (tx) => {
    for (const closing of plan.closeKnowledge) {
      await tx.instrumentOwnership.update({
        where: { id: closing.rowId },
        data: { knownTo: closing.knownTo },
      });
    }
    await tx.instrumentOwnership.createMany({
      data: plan.insert.map((row) => ({
        instrumentId,
        holders: toJson(row.data.holders),
        source: row.data.source,
        note: row.data.note,
        recordedBy: row.data.recordedBy,
        validFrom: row.validFrom,
        validTo: row.validTo,
        knownFrom: row.knownFrom,
        knownTo: row.knownTo,
      })),
    });
  });
}

/**
 * O quadro de todos os instrumentos que têm um, como valia numa data e como se sabia. É o grafo
 * inteiro: pouco volume (um quadro por empreendimento, holding ou SPE), lido em memória.
 */
export async function ownershipsAt(asOf: AsOf): Promise<Map<string, Holder[]>> {
  const rows = await prisma.instrumentOwnership.findMany({
    where: asOfWhere(asOf),
    select: { instrumentId: true, holders: true },
  });
  return new Map(rows.map((row) => [row.instrumentId, toHolders(row.holders)]));
}

/** O histórico do quadro de um instrumento, do mais novo ao mais antigo (o que se sabe hoje). */
export async function ownershipHistory(instrumentId: string) {
  return prisma.instrumentOwnership.findMany({
    where: { instrumentId, knownTo: null },
    orderBy: { validFrom: 'desc' },
  });
}

/** O nome e a categoria de cada instrumento numa data. */
export async function instrumentLabels(ids: string[], asOf: AsOf) {
  if (ids.length === 0) return new Map<string, { name: string; category: string }>();
  const rows = await prisma.instrumentVersion.findMany({
    where: { ...asOfWhere(asOf), instrumentId: { in: ids } },
    select: { instrumentId: true, name: true, category: true },
  });
  return new Map(rows.map((row) => [row.instrumentId, { name: row.name, category: row.category }]));
}

/** Os nomes de quem registrou, para o histórico. */
export async function userNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const users = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(users.map((user) => [user.id, user.name]));
}
