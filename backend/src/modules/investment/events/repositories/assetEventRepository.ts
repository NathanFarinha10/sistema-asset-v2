import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

/**
 * Os eventos de ativos: o registro aprovado (rendimento, juros, amortização, vencimento) de um
 * ativo do cadastro. O evento não se apaga: anula-se, com o motivo.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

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

/** Os ativos que alguma carteira vigente já trouxe: os que podem ter evento lançado aqui. */
export async function carriedInstruments(): Promise<string[]> {
  const rows = await prisma.adminPositionLine.findMany({
    where: { instrumentId: { not: null }, position: { knownTo: null } },
    distinct: ['instrumentId'],
    select: { instrumentId: true },
  });
  return rows.flatMap((row) => (row.instrumentId ? [row.instrumentId] : []));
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

/** Grava o evento aprovado. */
export async function create(event: EventToCreate) {
  return prisma.assetEvent.create({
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
}

/** Anula o evento: marca-o como anulado, com o autor e o motivo. Nada se apaga. */
export async function annul(params: { id: string; by: string; reason: string; now: Date }) {
  await prisma.assetEvent.update({
    where: { id: params.id },
    data: { annulledAt: params.now, annulledBy: params.by, annulReason: params.reason },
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
