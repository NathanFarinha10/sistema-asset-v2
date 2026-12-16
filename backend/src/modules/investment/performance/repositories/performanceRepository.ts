import { prisma } from '@shared/database/prisma';
import { applyCorrections, type Quote, type SeriesKind } from '@shared/domain/marketIndex';
import type { QuotaEvent, QuotaEventKind } from '@shared/domain/quotaEvents';

export { classes, portfolioCounts, quotaSeries } from '@shared/database/classQuotaSeries';

/**
 * O que o motor de performance lê: os eventos de cota vigentes, as séries de mercado como valem
 * (com as correções aprovadas) e o benchmark de cada subclasse. Lê as tabelas dos outros módulos
 * sem importá-los; escreve só o benchmark.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

/** Os eventos de cota vigentes, por subclasse. */
export async function eventsByClass(): Promise<Map<string, QuotaEvent[]>> {
  const rows = await prisma.fundQuotaEvent.findMany({
    where: { annulledAt: null },
    orderBy: { date: 'asc' },
    select: { classId: true, date: true, kind: true, amount: true, perQuota: true, factor: true },
  });
  const map = new Map<string, QuotaEvent[]>();
  for (const row of rows) {
    const list = map.get(row.classId) ?? [];
    list.push({
      date: iso(row.date),
      kind: row.kind as QuotaEventKind,
      amount: num(row.amount),
      perQuota: num(row.perQuota),
      factor: num(row.factor),
    });
    map.set(row.classId, list);
  }
  return map;
}

export interface MarketIndex {
  code: string;
  name: string;
  kind: SeriesKind;
  quotes: Quote[];
}

/** As séries de mercado ativas, com os pontos como valem. */
export async function marketIndexes(): Promise<Map<string, MarketIndex>> {
  const series = await prisma.marketSeries.findMany({ where: { active: true } });
  const [quotes, corrections] = await Promise.all([
    prisma.marketQuote.findMany({
      orderBy: { date: 'asc' },
      select: { seriesId: true, date: true, value: true },
    }),
    prisma.marketQuoteCorrection.findMany({
      select: { seriesId: true, date: true, value: true, appliedAt: true },
    }),
  ]);
  const map = new Map<string, MarketIndex>();
  for (const s of series) {
    const raw = quotes
      .filter((q) => q.seriesId === s.id)
      .map((q) => ({ date: iso(q.date), value: Number(q.value) }));
    const fixes = corrections
      .filter((c) => c.seriesId === s.id)
      .map((c) => ({
        date: iso(c.date),
        value: Number(c.value),
        appliedAt: c.appliedAt.toISOString(),
      }));
    map.set(s.code, {
      code: s.code,
      name: s.name,
      kind: s.kind as SeriesKind,
      quotes: fixes.length > 0 ? applyCorrections(raw, fixes) : raw,
    });
  }
  return map;
}

export interface StoredBenchmark {
  id: string;
  classId: string;
  kind: string;
  indexCode: string;
  percent: number | null;
  spread: number | null;
  validFrom: string;
  validTo: string | null;
  note: string;
  createdBy: string | null;
  createdAt: Date;
}

export async function benchmarks(): Promise<StoredBenchmark[]> {
  const rows = await prisma.classBenchmark.findMany({ orderBy: { validFrom: 'desc' } });
  return rows.map((r) => ({
    id: r.id,
    classId: r.classId,
    kind: r.kind,
    indexCode: r.indexCode,
    percent: num(r.percent),
    spread: num(r.spread),
    validFrom: iso(r.validFrom),
    validTo: r.validTo ? iso(r.validTo) : null,
    note: r.note,
    createdBy: r.createdBy,
    createdAt: r.createdAt,
  }));
}

export async function findBenchmark(id: string) {
  return prisma.classBenchmark.findUnique({ where: { id } });
}

/**
 * Grava o benchmark novo e termina a vigência do que estava aberto na subclasse, na véspera, numa
 * transação: uma subclasse tem um benchmark por vez.
 */
export async function createBenchmark(data: {
  classId: string;
  kind: string;
  indexCode: string;
  percent: number | null;
  spread: number | null;
  validFrom: string;
  note: string;
  by: string | null;
  now: Date;
}) {
  const previousEnd = new Date(day(data.validFrom).getTime() - 86_400_000);
  return prisma.$transaction(async (tx) => {
    await tx.classBenchmark.updateMany({
      where: { classId: data.classId, validTo: null, validFrom: { lt: day(data.validFrom) } },
      data: { validTo: previousEnd, endedBy: data.by, endedAt: data.now },
    });
    const created = await tx.classBenchmark.create({
      data: {
        classId: data.classId,
        kind: data.kind,
        indexCode: data.indexCode,
        percent: data.percent,
        spread: data.spread,
        validFrom: day(data.validFrom),
        note: data.note,
        createdBy: data.by,
      },
      select: { id: true },
    });
    return created.id;
  });
}

export async function endBenchmark(id: string, until: string, by: string | null, now: Date) {
  await prisma.classBenchmark.update({
    where: { id },
    data: { validTo: day(until), endedBy: by, endedAt: now },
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
