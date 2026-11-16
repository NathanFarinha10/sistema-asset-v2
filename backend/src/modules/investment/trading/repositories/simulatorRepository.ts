import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import type { LiquidityProfile } from '@shared/domain/liquidity/liquidity';

import type { SimInstrument } from '../utils/simulator';

/**
 * As entradas do pré-trade 1.1.0 e os cenários do Simulador. As entradas (regras, perfis de
 * liquidez, fila de resgates, cotistas, cenários de stress) são lidas pelas tabelas dos módulos
 * de Controle e do Passivo, sem importar esses módulos. Escreve só os cenários do Simulador.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string } | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value.toString());
const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? [])) as Prisma.InputJsonValue;
const current = { knownTo: null, validTo: null } as const;
const validAt = (date: string) => ({
  validFrom: { lte: day(date) },
  OR: [{ validTo: null }, { validTo: { gte: day(date) } }],
});

/* ------------------------------------ cadastro ------------------------------------ */

export interface SimFund {
  fundId: string;
  fundName: string;
  typeCode: string | null;
  condominium: string | null;
  redemptionQuotaDays: number | null;
  redemptionSettlementDays: number | null;
  termsDayCount: string | null;
  classes: { classId: string; className: string }[];
}

/** O fundo com os prazos de resgate e as classes vigentes. */
export async function fundOf(fundId: string, now: Date): Promise<SimFund | null> {
  const [version, classVersions] = await Promise.all([
    prisma.fundVersion.findFirst({
      where: { fundId, ...current },
      select: {
        name: true,
        anbimaTypeCode: true,
        condominium: true,
        redemptionQuotaDays: true,
        redemptionSettlementDays: true,
        termsDayCount: true,
      },
    }),
    prisma.fundClassVersion.findMany({
      where: { knownTo: null, fundClass: { fundId } },
      orderBy: { validFrom: 'asc' },
      select: { classId: true, name: true, validTo: true },
    }),
  ]);
  if (!version) return null;
  const latest = new Map<string, (typeof classVersions)[number]>();
  for (const v of classVersions) latest.set(v.classId, v);
  return {
    fundId,
    fundName: version.name,
    typeCode: version.anbimaTypeCode,
    condominium: version.condominium,
    redemptionQuotaDays: version.redemptionQuotaDays,
    redemptionSettlementDays: version.redemptionSettlementDays,
    termsDayCount: version.termsDayCount,
    classes: [...latest.values()]
      .filter((c) => !(c.validTo && c.validTo <= now))
      .map((c) => ({ classId: c.classId, className: c.name })),
  };
}

export async function instrumentInfos(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  const map = new Map<string, SimInstrument>();
  if (wanted.length === 0) return map;
  const rows = await prisma.instrumentVersion.findMany({
    where: { instrumentId: { in: wanted }, knownTo: null },
    orderBy: { validFrom: 'asc' },
    select: { instrumentId: true, name: true, category: true, issuerCnpj: true, desk: true },
  });
  for (const r of rows) {
    map.set(r.instrumentId, {
      name: r.name,
      category: r.category,
      issuerCnpj: r.issuerCnpj,
      desk: r.desk,
    });
  }
  return map;
}

/** Os instrumentos vigentes do cadastro, para escolher o que se compra. */
export async function instrumentOptions() {
  const rows = await prisma.instrumentVersion.findMany({
    where: current,
    select: { instrumentId: true, name: true, category: true },
  });
  return rows.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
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

/* ------------------------------ enquadramento ------------------------------ */

/** A configuração do Enquadramento do fundo (base e perfil); nula se ninguém configurou. */
export async function complianceSetting(fundId: string) {
  return prisma.complianceSetting.findFirst({
    where: { fundId, validTo: null },
    select: { basis: true, profile: true },
  });
}

/** As regras cadastradas do fundo que valem no dia. */
export async function rulesOf(fundId: string, date: string) {
  return prisma.complianceRule.findMany({
    where: { fundId, ...validAt(date) },
    orderBy: { createdAt: 'asc' },
  });
}

/* ------------------------------ liquidez e passivo ------------------------------ */

export async function liquidityProfiles(date: string): Promise<Map<string, LiquidityProfile>> {
  const rows = await prisma.instrumentLiquidityProfile.findMany({
    where: validAt(date),
    orderBy: { validFrom: 'asc' },
  });
  return new Map(
    rows.map((r) => [
      r.instrumentId,
      { dailyVolume: num(r.dailyVolume), redemptionDays: r.redemptionDays },
    ]),
  );
}

/** Os resgates previstos da fila do fundo. */
export async function queuedRedemptions(fundId: string) {
  const rows = await prisma.fundRedemption.findMany({
    where: { fundId, status: 'previsto', kind: 'resgate' },
    select: { settlementDate: true, amount: true },
  });
  return rows.map((r) => ({ settlementDate: iso(r.settlementDate), amount: Number(r.amount) }));
}

/** As cotas de cada pessoa em cada classe do fundo até a data (movimentações do Passivo). */
export async function shareholderHoldings(fundId: string, upTo: string) {
  const rows = await prisma.shareholderMovement.findMany({
    where: { fundId, annulledAt: null, quotationDate: { lte: day(upTo) } },
    select: { classId: true, kind: true, quotas: true, personRole: { select: { personId: true } } },
  });
  const map = new Map<string, { personId: string; classId: string; quotas: number }>();
  for (const r of rows) {
    const key = `${r.personRole.personId}|${r.classId}`;
    const entry = map.get(key) ?? {
      personId: r.personRole.personId,
      classId: r.classId,
      quotas: 0,
    };
    entry.quotas += (r.kind === 'aplicacao' ? 1 : -1) * Number(r.quotas);
    map.set(key, entry);
  }
  return [...map.values()];
}

/* ------------------------------------ risco ------------------------------------ */

export async function stressScenariosAt(date: string) {
  return prisma.stressScenario.findMany({
    where: validAt(date),
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, shocks: true },
  });
}

/* ------------------------------ cenários do Simulador ------------------------------ */

export async function listScenarios(classId: string | null) {
  return prisma.pretradeScenario.findMany({
    where: { archivedAt: null, ...(classId ? { classId } : {}) },
    orderBy: [{ updatedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
  });
}
export type ScenarioRow = Awaited<ReturnType<typeof listScenarios>>[number];

export async function findScenario(id: string) {
  return prisma.pretradeScenario.findUnique({ where: { id } });
}

export async function createScenario(data: {
  fundId: string;
  classId: string;
  name: string;
  note: string | null;
  trades: unknown;
  flows: unknown;
  by: string | null;
}) {
  const created = await prisma.pretradeScenario.create({
    data: {
      fundId: data.fundId,
      classId: data.classId,
      name: data.name,
      note: data.note,
      trades: toJson(data.trades),
      flows: toJson(data.flows),
      createdBy: data.by,
    },
    select: { id: true },
  });
  return created.id;
}

export async function updateScenario(
  id: string,
  patch: { name?: string; note?: string | null; trades?: unknown; flows?: unknown },
  by: string | null,
  now: Date,
) {
  await prisma.pretradeScenario.update({
    where: { id },
    data: {
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.note !== undefined ? { note: patch.note } : {}),
      ...(patch.trades !== undefined ? { trades: toJson(patch.trades) } : {}),
      ...(patch.flows !== undefined ? { flows: toJson(patch.flows) } : {}),
      updatedBy: by,
      updatedAt: now,
    },
  });
}

export async function archiveScenario(id: string, by: string | null, now: Date) {
  await prisma.pretradeScenario.update({
    where: { id },
    data: { archivedAt: now, archivedBy: by },
  });
}
