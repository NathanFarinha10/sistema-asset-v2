import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import type { SeriesSpec } from '../utils/catalog';
import type { Quote } from '../utils/indices';
import { applyCorrections, type Correction } from '../utils/references';
import type { EttjCurve, FocusRow } from '../utils/sources';

/** Leitura e escrita das séries, do Focus e das curvas. Tudo só recebe acréscimos. */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

/** Garante as séries do catálogo (cria a que falta; não mexe na que existe). */
export async function ensureSeries(specs: SeriesSpec[]) {
  for (const s of specs) {
    await prisma.marketSeries.upsert({ where: { code: s.code }, create: s, update: {} });
  }
  return prisma.marketSeries.findMany({ where: { active: true }, orderBy: { code: 'asc' } });
}

export async function seriesList() {
  return prisma.marketSeries.findMany({ where: { active: true }, orderBy: { code: 'asc' } });
}

export async function lastQuoteDate(seriesId: string): Promise<string | null> {
  const row = await prisma.marketQuote.findFirst({
    where: { seriesId },
    orderBy: { date: 'desc' },
    select: { date: true },
  });
  return row ? iso(row.date) : null;
}

export async function quotesFrom(seriesId: string, from: string): Promise<Map<string, number>> {
  const rows = await prisma.marketQuote.findMany({
    where: { seriesId, date: { gte: day(from) } },
    select: { date: true, value: true },
  });
  return new Map(rows.map((r) => [iso(r.date), Number(r.value.toString())]));
}

export async function insertQuotes(seriesId: string, quotes: Quote[], collectionId: string) {
  if (quotes.length === 0) return 0;
  const r = await prisma.marketQuote.createMany({
    data: quotes.map((q) => ({ seriesId, date: day(q.date), value: q.value, collectionId })),
    skipDuplicates: true,
  });
  return r.count;
}

/** Os pontos de todas as séries entre duas datas, por série. */
export async function quotesBetween(from: string, to: string): Promise<Map<string, Quote[]>> {
  const rows = await prisma.marketQuote.findMany({
    where: { date: { gte: day(from), lte: day(to) } },
    orderBy: { date: 'asc' },
    select: { seriesId: true, date: true, value: true },
  });
  const bySeries = new Map<string, Quote[]>();
  for (const r of rows) {
    const list = bySeries.get(r.seriesId) ?? [];
    list.push({ date: iso(r.date), value: Number(r.value.toString()) });
    bySeries.set(r.seriesId, list);
  }
  // O ponto corrigido (com aprovação) vale no lugar do da fonte.
  const corrections = await prisma.marketQuoteCorrection.findMany({
    where: { date: { gte: day(from), lte: day(to) } },
    select: { seriesId: true, date: true, value: true, appliedAt: true },
  });
  const corrected = new Map<string, Correction[]>();
  for (const c of corrections) {
    const list = corrected.get(c.seriesId) ?? [];
    list.push({
      date: iso(c.date),
      value: Number(c.value.toString()),
      appliedAt: c.appliedAt.toISOString(),
    });
    corrected.set(c.seriesId, list);
  }
  for (const [seriesId, list] of corrected) {
    bySeries.set(seriesId, applyCorrections(bySeries.get(seriesId) ?? [], list));
  }
  return bySeries;
}

export async function lastFocusDate(indicator: string): Promise<string | null> {
  const row = await prisma.focusExpectation.findFirst({
    where: { indicator },
    orderBy: { surveyDate: 'desc' },
    select: { surveyDate: true },
  });
  return row ? iso(row.surveyDate) : null;
}

export async function insertFocus(rows: FocusRow[], collectionId: string) {
  if (rows.length === 0) return 0;
  const r = await prisma.focusExpectation.createMany({
    data: rows.map((f) => ({
      indicator: f.indicator,
      referenceYear: f.referenceYear,
      surveyDate: day(f.surveyDate),
      median: f.median,
      mean: f.mean,
      stdDev: f.stdDev,
      minimum: f.minimum,
      maximum: f.maximum,
      respondents: f.respondents,
      collectionId,
    })),
    skipDuplicates: true,
  });
  return r.count;
}

/** A pesquisa do Focus mais recente até a data, e a de uma semana antes dela, por indicador. */
export async function focusAt(date: string) {
  const rows = await prisma.focusExpectation.findMany({
    where: { surveyDate: { lte: day(date) } },
    orderBy: [{ surveyDate: 'desc' }],
    take: 2000,
  });
  return rows.map((r) => ({
    indicator: r.indicator,
    referenceYear: r.referenceYear,
    surveyDate: iso(r.surveyDate),
    median: Number(r.median.toString()),
  }));
}

/** Todas as pesquisas do Focus de um indicador entre duas datas, para o histórico. */
export async function focusHistory(indicator: string, from: string, to: string) {
  const rows = await prisma.focusExpectation.findMany({
    where: { indicator, surveyDate: { gte: day(from), lte: day(to) } },
    orderBy: [{ surveyDate: 'asc' }, { referenceYear: 'asc' }],
    select: { surveyDate: true, referenceYear: true, median: true },
  });
  return rows.map((r) => ({
    surveyDate: iso(r.surveyDate),
    referenceYear: r.referenceYear,
    median: Number(r.median.toString()),
  }));
}

export async function curveDates(source: string): Promise<string[]> {
  const rows = await prisma.yieldCurve.findMany({
    where: { source },
    select: { curveDate: true },
    orderBy: { curveDate: 'desc' },
  });
  return rows.map((r) => iso(r.curveDate));
}

export async function insertCurve(source: string, curve: EttjCurve, collectionId: string) {
  const exists = await prisma.yieldCurve.findUnique({
    where: { source_curveDate: { source, curveDate: day(curve.date) } },
    select: { id: true },
  });
  if (exists) return false;
  await prisma.yieldCurve.create({
    data: {
      source,
      curveDate: day(curve.date),
      parameters: curve.parameters as unknown as Prisma.InputJsonValue,
      collectionId,
      points: {
        create: curve.points.map((p) => ({
          businessDays: p.businessDays,
          prefixed: p.prefixed,
          real: p.real,
          impliedInflation: p.implied,
        })),
      },
    },
  });
  return true;
}

/** A curva mais recente em ou antes da data. */
export async function curveAt(source: string, date: string) {
  const row = await prisma.yieldCurve.findFirst({
    where: { source, curveDate: { lte: day(date) } },
    orderBy: { curveDate: 'desc' },
    include: { points: { orderBy: { businessDays: 'asc' } } },
  });
  if (!row) return null;
  return {
    date: iso(row.curveDate),
    points: row.points.map((p) => ({
      businessDays: p.businessDays,
      prefixed: num(p.prefixed),
      real: num(p.real),
      implied: num(p.impliedInflation),
    })),
  };
}

export async function startCollection(trigger: string, requestedBy: string | null) {
  return prisma.marketCollection.create({
    data: { trigger, requestedBy, results: [] },
  });
}

export async function finishCollection(id: string, results: unknown) {
  return prisma.marketCollection.update({
    where: { id },
    data: { finishedAt: new Date(), results: results as Prisma.InputJsonValue },
  });
}

export async function recentCollections(limit: number) {
  return prisma.marketCollection.findMany({ orderBy: { startedAt: 'desc' }, take: limit });
}
