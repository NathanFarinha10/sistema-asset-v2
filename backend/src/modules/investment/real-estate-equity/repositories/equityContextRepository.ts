import { asOfWhere, type AsOf } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';
import type { Holder } from '@shared/domain/ownership';

/**
 * O que o Real Estate Equity lê do resto do sistema, só leitura: o quadro societário dos
 * instrumentos (Cadastro), o nome de cada instrumento e quanto a carteira do administrador conta
 * da participação. O módulo não importa arquivo interno dos outros módulos: lê as tabelas.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

const toHolders = (value: unknown): Holder[] =>
  (Array.isArray(value) ? value : []).map((item) => {
    const row = item as Partial<Holder>;
    return {
      instrumentId: row.instrumentId ?? null,
      name: row.name ?? null,
      pct: row.pct ?? null,
    };
  });

/** O quadro societário de todos os instrumentos que têm um, como valia e como se sabia. */
export async function ownershipsAt(asOf: AsOf): Promise<Map<string, Holder[]>> {
  const rows = await prisma.instrumentOwnership.findMany({
    where: asOfWhere(asOf),
    select: { instrumentId: true, holders: true },
  });
  return new Map(rows.map((row) => [row.instrumentId, toHolders(row.holders)]));
}

/** O nome vigente de cada instrumento. */
export async function instrumentNames(ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: [...ids] }, knownTo: null, validTo: null },
    select: { instrumentId: true, name: true },
  });
  return new Map(rows.map((row) => [row.instrumentId, row.name]));
}

export interface ParticipationLine {
  instrumentId: string;
  fundId: string;
  classId: string;
  /** A data da carteira, e se é a última da subclasse. */
  date: string;
  latest: boolean;
  value: number;
}

/**
 * Quanto a carteira do administrador conta de cada instrumento: as linhas de exposição PRÓPRIA da
 * última carteira de cada subclasse até o dia (a participação intra-fundo fica de fora). É o número
 * que entra no PL e na cota, ao lado do NAV do Equity, que é outro número (a 100% do projeto).
 */
export async function participationLines(
  instrumentIds: readonly string[],
  upTo: string,
  knownAt: Date,
): Promise<ParticipationLine[]> {
  if (instrumentIds.length === 0) return [];
  const known = {
    knownFrom: { lte: knownAt },
    OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }],
  };
  const [lines, latest] = await Promise.all([
    prisma.adminPositionLine.findMany({
      where: {
        instrumentId: { in: [...instrumentIds] },
        exposure: 'propria',
        position: { classId: { not: null }, positionDate: { lte: day(upTo) }, ...known },
      },
      select: {
        instrumentId: true,
        marketValue: true,
        position: { select: { fundId: true, classId: true, positionDate: true } },
      },
    }),
    prisma.adminPosition.findMany({
      where: { classId: { not: null }, positionDate: { lte: day(upTo) }, ...known },
      orderBy: [{ classId: 'asc' }, { positionDate: 'desc' }],
      distinct: ['classId'],
      select: { classId: true, positionDate: true },
    }),
  ]);
  const classLatest = new Map(
    latest.flatMap((p) => (p.classId ? [[p.classId, iso(p.positionDate)] as const] : [])),
  );
  return lines.flatMap((line) => {
    const { fundId, classId, positionDate } = line.position;
    if (!line.instrumentId || !fundId || !classId) return [];
    const date = iso(positionDate);
    return [
      {
        instrumentId: line.instrumentId,
        fundId,
        classId,
        date,
        latest: classLatest.get(classId) === date,
        value: Number(line.marketValue.toString()),
      },
    ];
  });
}

export async function fundNames(ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await prisma.fundVersion.findMany({
    where: { fundId: { in: [...ids] }, knownTo: null, validTo: null },
    select: { fundId: true, name: true },
  });
  return new Map(rows.map((row) => [row.fundId, row.name]));
}
