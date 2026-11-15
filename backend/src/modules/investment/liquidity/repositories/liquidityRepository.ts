import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import { closeWorkItems, openWorkItem, type WorkItemDraft } from '@shared/database/workQueue';

import type { InstrumentInfo, LiquidityLine, LiquidityProfile } from '../utils/liquidity';
import { QUEUE_ORIGIN } from '../utils/policy';

/**
 * A Liquidez lê o cadastro (fundos, classes, instrumentos) e a carteira do administrador pelas
 * tabelas, sem importar os módulos deles. Escreve só as suas: perfis de liquidez, execuções,
 * resgates programados e política de caixa. Nada se apaga.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string } | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value.toString());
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
  condominium: string | null;
  redemptionQuotaDays: number | null;
  redemptionSettlementDays: number | null;
  termsDayCount: string | null;
  classes: { classId: string; className: string }[];
}

/** Os fundos com as classes vigentes e os prazos de resgate do cadastro. */
export async function funds(now: Date): Promise<FundRow[]> {
  const [fundVersions, classVersions] = await Promise.all([
    prisma.fundVersion.findMany({
      where: { knownTo: null, validTo: null },
      select: {
        fundId: true,
        name: true,
        condominium: true,
        redemptionQuotaDays: true,
        redemptionSettlementDays: true,
        termsDayCount: true,
      },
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
      condominium: f.condominium,
      redemptionQuotaDays: f.redemptionQuotaDays,
      redemptionSettlementDays: f.redemptionSettlementDays,
      termsDayCount: f.termsDayCount,
      classes: [...latest.values()]
        .filter((c) => c.fundClass.fundId === f.fundId && !(c.validTo && c.validTo <= now))
        .map((c) => ({ classId: c.classId, className: c.name }))
        .sort((a, b) => a.className.localeCompare(b.className, 'pt-BR')),
    }))
    .filter((f) => f.classes.length > 0)
    .sort((a, b) => a.fundName.localeCompare(b.fundName, 'pt-BR'));
}

export async function instrumentInfos(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  const map = new Map<string, InstrumentInfo>();
  if (wanted.length === 0) return map;
  const rows = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: wanted }, knownTo: null },
    orderBy: { validFrom: 'asc' },
    select: { instrumentId: true, name: true, category: true },
  });
  for (const r of rows) map.set(r.instrumentId, { name: r.name, category: r.category });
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
  quotaValue: number;
  quotaCount: number;
  lines: (LiquidityLine & { exposure: string })[];
}

/** A carteira vigente mais recente da classe até o dia; no mesmo dia, pela precedência de fonte. */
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
      quotaValue: true,
      quotaCount: true,
      knownFrom: true,
      lines: {
        orderBy: { lineOrder: 'asc' },
        select: {
          block: true,
          description: true,
          marketValue: true,
          maturity: true,
          repo: true,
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
    quotaValue: Number(best.quotaValue),
    quotaCount: Number(best.quotaCount),
    lines: best.lines.map((l) => ({
      block: l.block,
      description: l.description,
      marketValue: Number(l.marketValue),
      maturity: l.maturity ? iso(l.maturity) : null,
      hasRepo: l.repo !== null && l.repo !== undefined,
      exposure: l.exposure,
      instrumentId: l.instrumentId,
    })),
  };
}

/* ------------------------------ perfis de liquidez ------------------------------ */

/** Os perfis que valem no dia, por instrumento. */
export async function profilesAt(date: string): Promise<Map<string, LiquidityProfile>> {
  const rows = await prisma.instrumentLiquidityProfile.findMany({
    where: {
      validFrom: { lte: day(date) },
      OR: [{ validTo: null }, { validTo: { gte: day(date) } }],
    },
    orderBy: { validFrom: 'asc' },
  });
  return new Map(
    rows.map((r) => [
      r.instrumentId,
      { dailyVolume: num(r.dailyVolume), redemptionDays: r.redemptionDays },
    ]),
  );
}

export async function listProfiles() {
  return prisma.instrumentLiquidityProfile.findMany({
    orderBy: [{ validTo: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
  });
}

export async function findProfile(id: string) {
  return prisma.instrumentLiquidityProfile.findUnique({ where: { id } });
}

export async function instrumentExists(id: string) {
  return (await prisma.instrument.count({ where: { id } })) > 0;
}

/** Grava o perfil novo e encerra o que estava aberto no instrumento, na véspera. */
export async function createProfile(data: {
  instrumentId: string;
  dailyVolume: number | null;
  redemptionDays: number | null;
  note: string;
  source: string;
  validFrom: string;
  by: string | null;
  now: Date;
}) {
  const previousEnd = new Date(day(data.validFrom).getTime() - 86_400_000);
  return prisma.$transaction(async (tx) => {
    await tx.instrumentLiquidityProfile.updateMany({
      where: { instrumentId: data.instrumentId, validTo: null },
      data: { validTo: previousEnd, endedBy: data.by, endedAt: data.now },
    });
    const created = await tx.instrumentLiquidityProfile.create({
      data: {
        instrumentId: data.instrumentId,
        dailyVolume: data.dailyVolume,
        redemptionDays: data.redemptionDays,
        note: data.note,
        source: data.source,
        validFrom: day(data.validFrom),
        createdBy: data.by,
      },
      select: { id: true },
    });
    return created.id;
  });
}

export async function endProfile(id: string, until: string, by: string | null, now: Date) {
  await prisma.instrumentLiquidityProfile.update({
    where: { id },
    data: { validTo: day(until), endedBy: by, endedAt: now },
  });
}

/* ------------------------------ política de caixa ------------------------------ */

export async function currentPolicies() {
  const rows = await prisma.fundCashPolicy.findMany({ where: { validTo: null } });
  return new Map(rows.map((r) => [r.fundId, r]));
}

export async function listPolicies(fundId?: string) {
  return prisma.fundCashPolicy.findMany({
    where: fundId ? { fundId } : {},
    orderBy: [{ validTo: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
  });
}

export async function fundExists(fundId: string) {
  return (await prisma.fund.count({ where: { id: fundId } })) > 0;
}

/** Grava a política nova e encerra a que valia, na véspera. */
export async function setPolicy(data: {
  fundId: string;
  minCashPct: number;
  cashOverride: number | null;
  considerPlan: boolean;
  note: string;
  source: string;
  validFrom: string;
  createdAt?: Date;
  by: string | null;
  now: Date;
}) {
  const previousEnd = new Date(day(data.validFrom).getTime() - 86_400_000);
  return prisma.$transaction(async (tx) => {
    await tx.fundCashPolicy.updateMany({
      where: { fundId: data.fundId, validTo: null },
      data: { validTo: previousEnd, endedBy: data.by, endedAt: data.now },
    });
    const created = await tx.fundCashPolicy.create({
      data: {
        fundId: data.fundId,
        minCashPct: data.minCashPct,
        cashOverride: data.cashOverride,
        considerPlan: data.considerPlan,
        note: data.note,
        source: data.source,
        validFrom: day(data.validFrom),
        createdBy: data.by,
        ...(data.createdAt ? { createdAt: data.createdAt } : {}),
      },
      select: { id: true },
    });
    return created.id;
  });
}

/* ------------------------------ resgates programados ------------------------------ */

export async function listRedemptions(filter: { fundId?: string; status?: string }) {
  return prisma.fundRedemption.findMany({
    where: {
      ...(filter.fundId ? { fundId: filter.fundId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
    },
    orderBy: [{ settlementDate: 'asc' }, { createdAt: 'asc' }],
    take: 1000,
  });
}

export async function findRedemption(id: string) {
  return prisma.fundRedemption.findUnique({ where: { id } });
}

export async function classOfFund(classId: string, fundId: string) {
  return (await prisma.fundClass.count({ where: { id: classId, fundId } })) > 0;
}

/**
 * As cotas de cada pessoa em cada classe do fundo até a data, das movimentações do Passivo (lidas
 * da tabela, sem importar o módulo): aplicação soma; resgate e come-cotas subtraem; anulada não
 * conta.
 */
export async function shareholderHoldings(fundId: string, upTo: string) {
  const rows = await prisma.shareholderMovement.findMany({
    where: { fundId, annulledAt: null, quotationDate: { lte: day(upTo) } },
    select: { classId: true, kind: true, quotas: true, personRole: { select: { personId: true } } },
  });
  const map = new Map<string, { personId: string; classId: string; quotas: number }>();
  for (const r of rows) {
    const key = `${r.personRole.personId}|${r.classId}`;
    const sign = r.kind === 'aplicacao' ? 1 : -1;
    const current = map.get(key) ?? {
      personId: r.personRole.personId,
      classId: r.classId,
      quotas: 0,
    };
    current.quotas += sign * Number(r.quotas);
    map.set(key, current);
  }
  return [...map.values()];
}

/** O papel de cotista (pessoa × classe), para ligar o resgate a quem resgata. */
export async function shareholderRole(id: string) {
  return prisma.personRole.findUnique({
    where: { id },
    select: { role: true, fundId: true, classId: true, validTo: true },
  });
}

export async function createRedemption(data: {
  fundId: string;
  classId: string | null;
  personRoleId: string | null;
  kind: string;
  clientName: string;
  pcoCode: string | null;
  requestDate: string | null;
  quotationDate: string | null;
  settlementDate: string;
  quotaCount: number | null;
  isTotal: boolean;
  amount: number;
  note: string | null;
  by: string | null;
}) {
  const created = await prisma.fundRedemption.create({
    data: {
      fundId: data.fundId,
      classId: data.classId,
      personRoleId: data.personRoleId,
      kind: data.kind,
      clientName: data.clientName,
      pcoCode: data.pcoCode,
      requestDate: data.requestDate ? day(data.requestDate) : null,
      quotationDate: data.quotationDate ? day(data.quotationDate) : null,
      settlementDate: day(data.settlementDate),
      quotaCount: data.quotaCount,
      isTotal: data.isTotal,
      amount: data.amount,
      note: data.note,
      createdBy: data.by,
    },
    select: { id: true },
  });
  return created.id;
}

/** Liquida ou cancela: a linha não muda de valor, só de situação, com quem e por quê. */
export async function closeRedemption(
  id: string,
  status: 'liquidado' | 'cancelado',
  note: string | null,
  by: string | null,
  now: Date,
) {
  await prisma.fundRedemption.update({
    where: { id },
    data: { status, closedBy: by, closedAt: now, closeNote: note },
  });
}

/* ------------------------------ execuções ------------------------------ */

export interface RunToSave {
  fundId: string;
  date: string;
  baseDate: string;
  netAssets: number;
  methodVersion: string;
  inputs: unknown;
  result: unknown;
  underPressure: boolean;
  /** A pendência de cadastro a abrir (prazos faltando) ou nula para fechar a que houver. */
  pendency: WorkItemDraft | null;
}

/** Grava as execuções e leva as pendências de cadastro ao estado delas, numa transação. */
export async function saveRuns(runs: RunToSave[], by: string | null, now: Date) {
  return prisma.$transaction(async (tx) => {
    for (const run of runs) {
      await tx.liquidityRun.create({
        data: {
          fundId: run.fundId,
          date: day(run.date),
          baseDate: day(run.baseDate),
          netAssets: run.netAssets,
          methodVersion: run.methodVersion,
          inputs: toJson(run.inputs),
          result: toJson(run.result),
          underPressure: run.underPressure,
          runBy: by,
        },
      });
      if (run.pendency) {
        await openWorkItem(tx, run.pendency, by, now);
      } else {
        await closeWorkItems(tx, {
          origin: QUEUE_ORIGIN,
          subjectId: run.fundId,
          status: 'RESOLVED',
          comment: 'O cadastro do fundo passou a ter o condomínio e os prazos de resgate.',
          actorId: by,
          now,
        });
      }
    }
  });
}

/** A última execução de cada fundo. */
export async function lastRuns() {
  const rows = await prisma.liquidityRun.findMany({
    orderBy: { runAt: 'desc' },
    distinct: ['fundId'],
  });
  return new Map(rows.map((r) => [r.fundId, r]));
}

export async function lastRunOf(fundId: string) {
  return prisma.liquidityRun.findFirst({ where: { fundId }, orderBy: { runAt: 'desc' } });
}
