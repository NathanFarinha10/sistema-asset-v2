import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import type { PortfolioLine } from '@shared/domain/portfolioPositions';
import type { QuotaEvent, QuotaEventKind } from '@shared/domain/quotaEvents';

export { assetClassInputs } from '@shared/database/assetClassInputs';
export { quotaSeries } from '@shared/database/classQuotaSeries';

/**
 * O Risco lê o cadastro (fundos, subclasses, instrumentos, emissores), a carteira do
 * administrador, os eventos de cota e a última execução da Liquidez pelas tabelas, sem importar
 * os módulos deles. Escreve só as suas: cenários de stress e execuções. Nada se apaga.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());
const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;

/** No mesmo dia, o XML do administrador vence a memória de cálculo. */
const SOURCE_ORDER = ['xml_anbima', 'memoria_de_calculo'];
const sourceRank = (source: string) => {
  const index = SOURCE_ORDER.indexOf(source);
  return index === -1 ? SOURCE_ORDER.length : index;
};

/* ------------------------------------ cadastro ------------------------------------ */

export interface FundRow {
  fundId: string;
  fundName: string;
  classes: { classId: string; className: string }[];
}

/** Os fundos com as subclasses vigentes. */
export async function funds(now: Date): Promise<FundRow[]> {
  const [fundVersions, classVersions] = await Promise.all([
    prisma.fundVersion.findMany({
      where: { knownTo: null, validTo: null },
      select: { fundId: true, name: true },
    }),
    prisma.fundClassVersion.findMany({
      where: { knownTo: null },
      orderBy: { validFrom: 'asc' },
      select: { classId: true, name: true, validTo: true, fundClass: { select: { fundId: true } } },
    }),
  ]);
  const latest = new Map<string, (typeof classVersions)[number]>();
  for (const v of classVersions) latest.set(v.classId, v);
  return fundVersions
    .map((f) => ({
      fundId: f.fundId,
      fundName: f.name,
      classes: [...latest.values()]
        .filter((c) => c.fundClass.fundId === f.fundId && !(c.validTo && c.validTo <= now))
        .map((c) => ({ classId: c.classId, className: c.name }))
        .sort((a, b) => a.className.localeCompare(b.className, 'pt-BR')),
    }))
    .filter((f) => f.classes.length > 0)
    .sort((a, b) => a.fundName.localeCompare(b.fundName, 'pt-BR'));
}

export interface InstrumentRow {
  name: string;
  category: string;
  issuerCnpj: string | null;
}

export async function instrumentInfos(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  const map = new Map<string, InstrumentRow>();
  if (wanted.length === 0) return map;
  const rows = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: wanted }, knownTo: null },
    orderBy: { validFrom: 'asc' },
    select: { instrumentId: true, name: true, category: true, issuerCnpj: true },
  });
  for (const r of rows) {
    map.set(r.instrumentId, { name: r.name, category: r.category, issuerCnpj: r.issuerCnpj });
  }
  return map;
}

export async function issuerNames(cnpjs: (string | null)[]) {
  const wanted = [...new Set(cnpjs.filter((v): v is string => Boolean(v)))];
  const map = new Map<string, string>();
  if (wanted.length === 0) return map;
  const rows = await prisma.issuerVersion.findMany({
    where: { knownTo: null, validTo: null, name: { not: null }, issuer: { cnpj: { in: wanted } } },
    select: { name: true, issuer: { select: { cnpj: true } } },
  });
  for (const r of rows) if (r.name) map.set(r.issuer.cnpj, r.name);
  return map;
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

/* --------------------------- carteira do administrador --------------------------- */

export interface ClassPortfolio {
  classId: string;
  positionId: string;
  date: string;
  source: string;
  netAssets: number;
  lines: PortfolioLine[];
}

/** A carteira vigente mais recente da subclasse até o dia; no mesmo dia, pela precedência de fonte. */
export async function latestPortfolio(
  classId: string,
  upTo: string,
): Promise<ClassPortfolio | null> {
  const latest = await prisma.adminPosition.findFirst({
    where: { classId, knownTo: null, positionDate: { lte: day(upTo) } },
    orderBy: { positionDate: 'desc' },
    select: { positionDate: true },
  });
  if (!latest) return null;
  const rows = await prisma.adminPosition.findMany({
    where: { classId, knownTo: null, positionDate: latest.positionDate },
    select: {
      id: true,
      source: true,
      netAssets: true,
      knownFrom: true,
      lines: {
        orderBy: { lineOrder: 'asc' },
        select: {
          block: true,
          description: true,
          isin: true,
          code: true,
          issuerCnpj: true,
          indexer: true,
          marketValue: true,
          exposure: true,
          instrumentId: true,
        },
      },
    },
  });
  const best = rows.sort(
    (a, b) =>
      sourceRank(a.source) - sourceRank(b.source) || b.knownFrom.getTime() - a.knownFrom.getTime(),
  )[0];
  return {
    classId,
    positionId: best.id,
    date: iso(latest.positionDate),
    source: best.source,
    netAssets: Number(best.netAssets),
    lines: best.lines.map((l) => ({ ...l, marketValue: Number(l.marketValue) })),
  };
}

/** Os eventos de cota vigentes da subclasse (para a cota ajustada). */
export async function quotaEvents(classId: string): Promise<QuotaEvent[]> {
  const rows = await prisma.fundQuotaEvent.findMany({
    where: { classId, annulledAt: null },
    orderBy: { date: 'asc' },
    select: { date: true, kind: true, amount: true, perQuota: true, factor: true },
  });
  return rows.map((r) => ({
    date: iso(r.date),
    kind: r.kind as QuotaEventKind,
    amount: num(r.amount),
    perQuota: num(r.perQuota),
    factor: num(r.factor),
  }));
}

/** A última execução da Liquidez de cada fundo (o Risco mostra o resumo dela, não recalcula). */
export async function lastLiquidityRuns() {
  const rows = await prisma.liquidityRun.findMany({
    orderBy: { runAt: 'desc' },
    distinct: ['fundId'],
    select: { fundId: true, baseDate: true, runAt: true, underPressure: true, result: true },
  });
  return new Map(rows.map((r) => [r.fundId, r]));
}

/* ------------------------------------ cenários ------------------------------------ */

/** Os cenários que valem no dia. */
export async function scenariosAt(date: string) {
  return prisma.stressScenario.findMany({
    where: {
      validFrom: { lte: day(date) },
      OR: [{ validTo: null }, { validTo: { gte: day(date) } }],
    },
    orderBy: { createdAt: 'asc' },
  });
}

export async function listScenarios() {
  return prisma.stressScenario.findMany({
    orderBy: [{ validTo: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
  });
}

export async function findScenario(id: string) {
  return prisma.stressScenario.findUnique({ where: { id } });
}

export async function createScenario(data: {
  name: string;
  description: string;
  shocks: Record<string, number>;
  owner: string;
  validFrom: string;
  by: string | null;
}) {
  const created = await prisma.stressScenario.create({
    data: {
      name: data.name,
      description: data.description,
      shocks: toJson(data.shocks),
      owner: data.owner,
      validFrom: day(data.validFrom),
      createdBy: data.by,
    },
    select: { id: true },
  });
  return created.id;
}

export async function endScenario(id: string, until: string, by: string | null, now: Date) {
  await prisma.stressScenario.update({
    where: { id },
    data: { validTo: day(until), endedBy: by, endedAt: now },
  });
}

/* ------------------------------------ execuções ------------------------------------ */

export interface RunToSave {
  fundId: string;
  date: string;
  baseDate: string;
  netAssets: number;
  methodVersion: string;
  inputs: unknown;
  result: unknown;
}

export async function saveRuns(runs: RunToSave[], by: string | null) {
  await prisma.$transaction(
    runs.map((run) =>
      prisma.riskRun.create({
        data: {
          fundId: run.fundId,
          date: day(run.date),
          baseDate: day(run.baseDate),
          netAssets: run.netAssets,
          methodVersion: run.methodVersion,
          inputs: toJson(run.inputs),
          result: toJson(run.result),
          runBy: by,
        },
      }),
    ),
  );
}

export async function lastRuns() {
  const rows = await prisma.riskRun.findMany({ orderBy: { runAt: 'desc' }, distinct: ['fundId'] });
  return new Map(rows.map((r) => [r.fundId, r]));
}

/** A última execução do fundo; com `date`, a mais recente das gravadas para essa data. */
export async function lastRunOf(fundId: string, date: string | null = null) {
  return prisma.riskRun.findFirst({
    where: { fundId, ...(date ? { date: day(date) } : {}) },
    orderBy: { runAt: 'desc' },
  });
}
