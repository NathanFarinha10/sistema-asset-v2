import { prisma } from '@shared/database/prisma';

import type { Correction, LaunchedHoliday } from '../utils/references';

/**
 * Cadastro › Índices, curvas e calendários: o catálogo das séries com a cobertura, os pontos
 * como valem, as correções aprovadas e os feriados lançados. Nada se apaga.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string }): number => Number(value.toString());

export async function allSeries() {
  return prisma.marketSeries.findMany({ orderBy: [{ active: 'desc' }, { code: 'asc' }] });
}

export async function findSeries(id: string) {
  return prisma.marketSeries.findUnique({ where: { id } });
}

/** Por série: quantos pontos a fonte trouxe, o primeiro e o último dia. */
export async function quoteCoverage() {
  const rows = await prisma.marketQuote.groupBy({
    by: ['seriesId'],
    _count: { _all: true },
    _min: { date: true },
    _max: { date: true },
  });
  return new Map(
    rows.map((r) => [
      r.seriesId,
      {
        points: r._count._all,
        first: r._min.date ? iso(r._min.date) : null,
        last: r._max.date ? iso(r._max.date) : null,
      },
    ]),
  );
}

export async function correctionCounts() {
  const rows = await prisma.marketQuoteCorrection.groupBy({
    by: ['seriesId'],
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.seriesId, r._count._all]));
}

export interface PointRow {
  date: string;
  /** O valor que vale. */
  value: number;
  /** O que a fonte publicou; nulo se o ponto só existe pela correção. */
  original: number | null;
  correction: {
    reason: string;
    requestedBy: string;
    approvedBy: string;
    appliedAt: Date;
    previous: number | null;
  } | null;
}

/** Os últimos pontos da série até uma data, do mais novo para o mais velho. */
export async function points(seriesId: string, until: string, limit: number): Promise<PointRow[]> {
  const [quotes, corrections] = await Promise.all([
    prisma.marketQuote.findMany({
      where: { seriesId, date: { lte: day(until) } },
      orderBy: { date: 'desc' },
      take: limit,
      select: { date: true, value: true },
    }),
    prisma.marketQuoteCorrection.findMany({
      where: { seriesId, date: { lte: day(until) } },
      orderBy: { appliedAt: 'asc' },
    }),
  ]);
  const rows = new Map<string, PointRow>(
    quotes.map((q) => [
      iso(q.date),
      { date: iso(q.date), value: num(q.value), original: num(q.value), correction: null },
    ]),
  );
  const oldest = quotes.at(-1) ? iso(quotes.at(-1)!.date) : null;
  for (const c of corrections) {
    const date = iso(c.date);
    // Fora da janela dos pontos lidos: não se sabe o original, então não entra.
    if (oldest && quotes.length === limit && date < oldest) continue;
    const row = rows.get(date) ?? { date, value: 0, original: null, correction: null };
    row.value = num(c.value);
    row.correction = {
      reason: c.reason,
      requestedBy: c.requestedBy,
      approvedBy: c.approvedBy,
      appliedAt: c.appliedAt,
      previous: c.previousValue === null ? null : num(c.previousValue),
    };
    rows.set(date, row);
  }
  return [...rows.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
}

/** O valor que vale na data: a correção mais recente, ou o ponto da fonte. */
export async function effectiveValue(seriesId: string, date: string): Promise<number | null> {
  const correction = await prisma.marketQuoteCorrection.findFirst({
    where: { seriesId, date: day(date) },
    orderBy: { appliedAt: 'desc' },
    select: { value: true },
  });
  if (correction) return num(correction.value);
  const quote = await prisma.marketQuote.findUnique({
    where: { seriesId_date: { seriesId, date: day(date) } },
    select: { value: true },
  });
  return quote ? num(quote.value) : null;
}

export async function insertCorrection(data: {
  seriesId: string;
  date: string;
  previousValue: number | null;
  value: number;
  reason: string;
  requestedBy: string;
  approvedBy: string;
}) {
  const created = await prisma.marketQuoteCorrection.create({
    data: { ...data, date: day(data.date) },
    select: { id: true },
  });
  return created.id;
}

export async function correctionsOf(seriesId: string): Promise<Correction[]> {
  const rows = await prisma.marketQuoteCorrection.findMany({
    where: { seriesId },
    select: { date: true, value: true, appliedAt: true },
  });
  return rows.map((c) => ({
    date: iso(c.date),
    value: num(c.value),
    appliedAt: c.appliedAt.toISOString(),
  }));
}

export async function createSeries(data: {
  code: string;
  name: string;
  kind: string;
  providerCode: string;
  unit: string;
  category: string;
  createdBy: string | null;
}) {
  return prisma.marketSeries.create({ data: { ...data, source: 'bcb' } });
}

export async function endSeries(id: string, by: string | null, now: Date) {
  await prisma.marketSeries.update({
    where: { id },
    data: { active: false, endedAt: now, endedBy: by },
  });
}

export async function reactivateSeries(
  id: string,
  data: { name: string; kind: string; unit: string; category: string },
) {
  await prisma.marketSeries.update({
    where: { id },
    data: { ...data, active: true, endedAt: null, endedBy: null },
  });
}

/** A cobertura das curvas guardadas: dias, primeira, última e os vértices da última. */
export async function curveCoverage(source: string) {
  const [agg, last] = await Promise.all([
    prisma.yieldCurve.aggregate({
      where: { source },
      _count: { _all: true },
      _min: { curveDate: true },
      _max: { curveDate: true },
    }),
    prisma.yieldCurve.findFirst({
      where: { source },
      orderBy: { curveDate: 'desc' },
      select: { collectedAt: true, _count: { select: { points: true } } },
    }),
  ]);
  return {
    days: agg._count._all,
    first: agg._min.curveDate ? iso(agg._min.curveDate) : null,
    last: agg._max.curveDate ? iso(agg._max.curveDate) : null,
    vertices: last?._count.points ?? 0,
    collectedAt: last?.collectedAt ?? null,
  };
}

/** Por indicador do Focus: quantas linhas, a primeira e a última pesquisa. */
export async function focusCoverage() {
  const rows = await prisma.focusExpectation.groupBy({
    by: ['indicator'],
    _count: { _all: true },
    _min: { surveyDate: true },
    _max: { surveyDate: true },
  });
  return rows.map((r) => ({
    indicator: r.indicator,
    rows: r._count._all,
    first: r._min.surveyDate ? iso(r._min.surveyDate) : null,
    last: r._max.surveyDate ? iso(r._max.surveyDate) : null,
  }));
}

export async function lastCollection() {
  return prisma.marketCollection.findFirst({
    orderBy: { startedAt: 'desc' },
    select: { startedAt: true, finishedAt: true, trigger: true },
  });
}

/* ------------------------------------ feriados ------------------------------------ */

export async function launchedHolidays(year?: number) {
  const rows = await prisma.calendarHoliday.findMany({
    where: {
      withdrawnAt: null,
      ...(year ? { date: { gte: day(`${year}-01-01`), lte: day(`${year}-12-31`) } } : {}),
    },
    orderBy: { date: 'asc' },
  });
  return rows.map((r) => ({
    id: r.id,
    calendar: r.calendar,
    date: iso(r.date),
    name: r.name,
    createdBy: r.createdBy,
    createdAt: r.createdAt,
  }));
}

export async function launchedOn(date: string): Promise<LaunchedHoliday[]> {
  const rows = await prisma.calendarHoliday.findMany({
    where: { withdrawnAt: null, date: day(date) },
  });
  return rows.map((r) => ({ id: r.id, calendar: r.calendar, date: iso(r.date), name: r.name }));
}

export async function createHoliday(data: {
  calendar: string;
  date: string;
  name: string;
  createdBy: string | null;
}) {
  const created = await prisma.calendarHoliday.create({
    data: { ...data, date: day(data.date) },
    select: { id: true },
  });
  return created.id;
}

export async function findHoliday(id: string) {
  return prisma.calendarHoliday.findUnique({ where: { id } });
}

export async function withdrawHoliday(id: string, by: string | null, now: Date) {
  await prisma.calendarHoliday.update({
    where: { id },
    data: { withdrawnAt: now, withdrawnBy: by },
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
