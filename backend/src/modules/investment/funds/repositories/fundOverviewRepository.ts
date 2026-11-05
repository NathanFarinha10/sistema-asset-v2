import { asOfWhere, type AsOf } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';

import type { ClassPosition } from '../utils/fundSummary';

/**
 * O que a Operação mostra de cada fundo, lido das tabelas do cadastro, da ingestão (ABOR) e do
 * livro, só leitura e sem importar esses módulos. Tudo "vigente em `validAt`, como sabíamos em
 * `knownAt`" (ADR 0004).
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

const knownAtFilter = (knownAt: Date) => ({
  knownFrom: { lte: knownAt },
  OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }],
});

const positionSelect = {
  id: true,
  classId: true,
  positionDate: true,
  source: true,
  reconstruction: true,
  netAssets: true,
  quotaValue: true,
  quotaCount: true,
  reconciled: true,
} as const;

type PositionRow = {
  id: string;
  classId: string | null;
  positionDate: Date;
  source: string;
  reconstruction: boolean;
  netAssets: { toString(): string };
  quotaValue: { toString(): string };
  quotaCount: { toString(): string };
  reconciled: boolean;
};

const toPosition = (row: PositionRow): ClassPosition => ({
  positionId: row.id,
  date: iso(row.positionDate),
  source: row.source,
  reconstruction: row.reconstruction,
  netAssets: Number(row.netAssets.toString()),
  quotaValue: Number(row.quotaValue.toString()),
  quotaCount: Number(row.quotaCount.toString()),
  reconciled: row.reconciled,
});

export interface FundRow {
  id: string;
  cnpj: string;
  name: string;
  managerName: string | null;
  administratorName: string | null;
  classes: { id: string; name: string; kind: string; closed: boolean }[];
}

/** Os fundos do cadastro na data, com as classes que existiam até ela. */
export async function funds(asOf: AsOf, fundId?: string): Promise<FundRow[]> {
  const byFund = fundId ? { fundId } : {};
  const [versions, classes] = await Promise.all([
    prisma.fundVersion.findMany({
      where: { ...asOfWhere(asOf), ...byFund },
      include: { fund: { select: { cnpj: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.fundClass.findMany({
      where: byFund,
      include: {
        versions: {
          where: { validFrom: { lte: asOf.validAt }, ...knownAtFilter(asOf.knownAt) },
          orderBy: { validFrom: 'desc' },
          take: 1,
        },
      },
    }),
  ]);
  return versions.map((version) => ({
    id: version.fundId,
    cnpj: version.fund.cnpj,
    name: version.name,
    managerName: version.managerName,
    administratorName: version.administratorName,
    classes: classes
      .filter((c) => c.fundId === version.fundId && c.versions[0])
      .map((c) => ({
        id: c.id,
        name: c.versions[0].name,
        kind: c.versions[0].kind,
        closed: c.versions[0].validTo !== null && c.versions[0].validTo <= asOf.validAt,
      })),
  }));
}

/** A carteira mais recente de cada classe até o dia (de qualquer fonte, ou só das listadas). */
export async function latestPositions(
  classIds: string[],
  upTo: string,
  knownAt: Date,
  sources?: string[],
): Promise<Map<string, ClassPosition>> {
  if (classIds.length === 0) return new Map();
  const rows = await prisma.adminPosition.findMany({
    where: {
      classId: { in: classIds },
      positionDate: { lte: day(upTo) },
      ...(sources ? { source: { in: sources } } : {}),
      ...knownAtFilter(knownAt),
    },
    orderBy: [{ classId: 'asc' }, { positionDate: 'desc' }, { knownFrom: 'desc' }],
    distinct: ['classId'],
    select: positionSelect,
  });
  return new Map(rows.flatMap((row) => (row.classId ? [[row.classId, toPosition(row)]] : [])));
}

/** As últimas carteiras de uma classe até o dia, de todas as fontes (o histórico curto). */
export async function recentPositions(
  classId: string,
  upTo: string,
  knownAt: Date,
  limit: number,
): Promise<ClassPosition[]> {
  const rows = await prisma.adminPosition.findMany({
    where: { classId, positionDate: { lte: day(upTo) }, ...knownAtFilter(knownAt) },
    orderBy: [{ positionDate: 'desc' }, { source: 'asc' }],
    take: limit,
    select: positionSelect,
  });
  return rows.map(toPosition);
}

export interface BookInfo {
  cutoffDate: string;
  valuation: { date: string; quotaValue: number | null; netAssets: number; status: string } | null;
}

/** O livro de cada classe (corte) e a cota gerencial mais recente até o dia. */
export async function books(classIds: string[], upTo: string): Promise<Map<string, BookInfo>> {
  if (classIds.length === 0) return new Map();
  const [cutoffs, valuations] = await Promise.all([
    prisma.ledgerCutoff.findMany({ where: { classId: { in: classIds } } }),
    prisma.ledgerValuation.findMany({
      where: { classId: { in: classIds }, valuationDate: { lte: day(upTo) } },
      orderBy: [{ classId: 'asc' }, { valuationDate: 'desc' }, { runAt: 'desc' }],
      distinct: ['classId'],
      select: {
        classId: true,
        valuationDate: true,
        quotaValue: true,
        netAssets: true,
        status: true,
      },
    }),
  ]);
  return new Map(
    cutoffs.map((cutoff) => {
      const v = valuations.find((row) => row.classId === cutoff.classId);
      return [
        cutoff.classId,
        {
          cutoffDate: iso(cutoff.cutoffDate),
          valuation: v
            ? {
                date: iso(v.valuationDate),
                quotaValue: v.quotaValue === null ? null : Number(v.quotaValue.toString()),
                netAssets: Number(v.netAssets.toString()),
                status: v.status,
              }
            : null,
        },
      ];
    }),
  );
}
