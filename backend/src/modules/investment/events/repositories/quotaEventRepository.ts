import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import type { QuotaPoint } from '../utils/quotaEvents';

/**
 * Os eventos de cota e a série de cota de cada classe. A série vem da carteira do administrador
 * (ingestão), lida pelas tabelas, sem importar o módulo dela. O evento não se apaga: anula-se.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

/** No mesmo dia, o XML do administrador vence a memória de cálculo. */
const SOURCE_ORDER = ['xml_anbima', 'memoria_de_calculo'];
const rank = (source: string) => {
  const index = SOURCE_ORDER.indexOf(source);
  return index === -1 ? SOURCE_ORDER.length : index;
};

/**
 * As classes, com o nome do fundo e o corte do livro. A classe encerrada (zerada no resgate
 * total) também entra, com a última versão que teve: ela pode ter evento.
 */
export async function classes() {
  const [versions, funds, cutoffs] = await Promise.all([
    prisma.fundClassVersion.findMany({
      where: { knownTo: null },
      orderBy: { validFrom: 'asc' },
      select: {
        classId: true,
        name: true,
        validTo: true,
        fundClass: { select: { fundId: true } },
      },
    }),
    prisma.fundVersion.findMany({
      where: { knownTo: null },
      orderBy: { validFrom: 'asc' },
      select: { fundId: true, name: true },
    }),
    prisma.ledgerCutoff.findMany({ select: { classId: true, cutoffDate: true } }),
  ]);
  const fundNames = new Map(funds.map((f) => [f.fundId, f.name]));
  const cutoffOf = new Map(cutoffs.map((c) => [c.classId, iso(c.cutoffDate)]));
  // A versão mais recente de cada classe (a lista vem em ordem de vigência).
  const latest = new Map(versions.map((v) => [v.classId, v]));
  return [...latest.values()]
    .map((v) => ({
      classId: v.classId,
      className: v.name,
      fundId: v.fundClass.fundId,
      fundName: fundNames.get(v.fundClass.fundId) ?? '—',
      cutoffDate: cutoffOf.get(v.classId) ?? null,
      ended: v.validTo !== null,
    }))
    .sort((a, b) => a.fundName.localeCompare(b.fundName) || a.className.localeCompare(b.className));
}
/** A série de cota da classe: um ponto por dia, pela precedência de fonte. */
export async function quotaSeries(classId: string): Promise<(QuotaPoint & { source: string })[]> {
  const rows = await prisma.adminPosition.findMany({
    where: { classId, knownTo: null },
    orderBy: { positionDate: 'asc' },
    select: {
      positionDate: true,
      source: true,
      quotaValue: true,
      quotaCount: true,
      netAssets: true,
    },
  });
  const byDay = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    const key = iso(row.positionDate);
    const current = byDay.get(key);
    if (!current || rank(row.source) < rank(current.source)) byDay.set(key, row);
  }
  return [...byDay.entries()].map(([date, row]) => {
    const count = Number(row.quotaCount);
    return {
      date,
      source: row.source,
      quotaValue: Number(row.quotaValue),
      quotaCount: count > 0 ? count : null,
      netAssets: Number(row.netAssets),
    };
  });
}

/** Quantas carteiras cada classe tem (para a lista de classes). */
export async function portfolioCounts() {
  const rows = await prisma.adminPosition.groupBy({
    by: ['classId'],
    where: { knownTo: null, classId: { not: null } },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.classId as string, r._count._all]));
}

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

/** Grava os eventos de um pedido aprovado (ou de uma carga) numa transação. */
export async function createEvents(list: EventToCreate[]) {
  return prisma.$transaction(
    list.map((event) =>
      prisma.fundQuotaEvent.create({
        data: { ...event, date: day(event.date) },
        select: { id: true },
      }),
    ),
  );
}

export async function annulEvent(id: string, by: string | null, reason: string, now: Date) {
  await prisma.fundQuotaEvent.update({
    where: { id },
    data: { annulledAt: now, annulledBy: by, annulReason: reason },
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

/** A classe de um fundo pelo código que o sistema anterior usava (ISIN ou chave provisória). */
export async function classByLegacyKey(fundCnpj: string, key: string) {
  const row = await prisma.fundClassIdentifier.findFirst({
    where: { value: key, knownTo: null, fundClass: { fund: { cnpj: fundCnpj } } },
    select: { classId: true, fundClass: { select: { fundId: true } } },
  });
  return row ? { classId: row.classId, fundId: row.fundClass.fundId } : null;
}
