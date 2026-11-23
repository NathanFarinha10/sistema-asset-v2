import type { QuotaPoint } from '@shared/domain/quotaEvents';

import { prisma } from './prisma';

/**
 * A série de cota de cada classe e a lista de classes, lidas da carteira do administrador e do
 * cadastro. Promovido a `shared/` porque Eventos e Performance leem a mesma série e um módulo
 * não importa o outro.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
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
export interface QuotaSeriesOptions {
  /** Último dia da série (inclusive). */
  upTo?: string;
  /** "Como sabíamos em" (ADR 0004); sem ele, o que se sabe hoje. */
  knownAt?: Date;
}

/** A série de cota da classe: um ponto por dia, pela precedência de fonte. */
export async function quotaSeries(
  classId: string,
  options: QuotaSeriesOptions = {},
): Promise<(QuotaPoint & { source: string })[]> {
  const known = options.knownAt
    ? {
        knownFrom: { lte: options.knownAt },
        OR: [{ knownTo: null }, { knownTo: { gt: options.knownAt } }],
      }
    : { knownTo: null };
  const rows = await prisma.adminPosition.findMany({
    where: {
      classId,
      ...known,
      ...(options.upTo ? { positionDate: { lte: new Date(`${options.upTo}T00:00:00.000Z`) } } : {}),
    },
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
