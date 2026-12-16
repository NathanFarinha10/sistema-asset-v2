import { prisma } from '@shared/database/prisma';

/**
 * As entradas do Big Numbers (pacote dashboard-geral), lidas das carteiras do administrador e
 * do cadastro de fundos, só leitura. Tudo "como sabíamos em" `knownAt` (ADR 0004).
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const num = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

export interface HousePoint {
  positionId: string;
  fundId: string;
  classId: string;
  date: string;
  source: string;
  netAssets: number;
  quotaValue: number | null;
  quotaCount: number | null;
  managerCnpj: string | null;
  managerName: string | null;
  fundTypeCode: string | null;
  administratorCnpj: string | null;
  administratorName: string | null;
}

/** Cada carteira de subclasse casada com o cadastro, a de cada fonte e dia. */
export async function points(knownAt: Date): Promise<HousePoint[]> {
  const rows = await prisma.adminPosition.findMany({
    where: {
      classId: { not: null },
      fundId: { not: null },
      knownFrom: { lte: knownAt },
      OR: [{ knownTo: null }, { knownTo: { gt: knownAt } }],
    },
    orderBy: [{ positionDate: 'asc' }, { knownFrom: 'asc' }],
    select: {
      id: true,
      fundId: true,
      classId: true,
      positionDate: true,
      source: true,
      netAssets: true,
      quotaValue: true,
      quotaCount: true,
      managerCnpj: true,
      managerName: true,
      fundTypeCode: true,
      administratorCnpj: true,
      administratorName: true,
    },
  });
  // No mesmo dia e subclasse, duas fontes: a conhecida por último (como o cadastro de carteiras).
  const byClassDay = new Map<string, HousePoint>();
  for (const r of rows) {
    if (!r.classId || !r.fundId) continue;
    byClassDay.set(`${r.classId}|${iso(r.positionDate)}`, {
      positionId: r.id,
      fundId: r.fundId,
      classId: r.classId,
      date: iso(r.positionDate),
      source: r.source,
      netAssets: Number(r.netAssets.toString()),
      quotaValue: num(r.quotaValue),
      quotaCount: num(r.quotaCount),
      managerCnpj: r.managerCnpj?.replace(/\D/g, '') || null,
      managerName: r.managerName,
      fundTypeCode: r.fundTypeCode,
      administratorCnpj: r.administratorCnpj?.replace(/\D/g, '') || null,
      administratorName: r.administratorName,
    });
  }
  return [...byClassDay.values()];
}

export interface FundRegistry {
  name: string;
  managerCnpj: string | null;
  managerName: string | null;
  typeCode: string | null;
  administratorCnpj: string | null;
  administratorName: string | null;
  managementFeePct: number | null;
  /** O perfil configurado no Enquadramento (FII, FIAGRO, FIDC…); nulo se ninguém configurou. */
  profile: string | null;
  /** `aberto` ou `fechado`, como a ficha registra; nulo se ainda não foi classificado. */
  condominium: string | null;
}

/**
 * O cadastro de hoje de cada fundo: nome, gestora, tipo, administrador e taxa de gestão, e o
 * perfil configurado no Enquadramento (lido da tabela, sem importar o módulo).
 */
export async function registry(): Promise<Map<string, FundRegistry>> {
  const [rows, settings] = await Promise.all([
    prisma.fundVersion.findMany({
      where: { knownTo: null, validTo: null },
      select: {
        fundId: true,
        name: true,
        managerCnpj: true,
        managerName: true,
        anbimaTypeCode: true,
        administratorCnpj: true,
        administratorName: true,
        managementFee: true,
        condominium: true,
      },
    }),
    prisma.complianceSetting.findMany({
      where: { validTo: null },
      select: { fundId: true, profile: true },
    }),
  ]);
  const profiles = new Map(settings.map((s) => [s.fundId, s.profile]));
  return new Map(
    rows.map((r) => [
      r.fundId,
      {
        name: r.name,
        managerCnpj: r.managerCnpj,
        managerName: r.managerName,
        typeCode: r.anbimaTypeCode,
        administratorCnpj: r.administratorCnpj?.replace(/\D/g, '') || null,
        administratorName: r.administratorName,
        managementFeePct: num(r.managementFee),
        profile: profiles.get(r.fundId) ?? null,
        condominium: r.condominium,
      },
    ]),
  );
}

export interface CapturedFlowRow {
  fundId: string;
  date: string;
  kind: string;
  amount: number;
}

/**
 * A captação registrada entre duas datas (`fund_capital_flows`, lida da tabela sem importar o
 * módulo dono), sem os lançamentos anulados.
 */
export async function capturedFlows(from: string, to: string): Promise<CapturedFlowRow[]> {
  const rows = await prisma.fundCapitalFlow.findMany({
    where: {
      annulledAt: null,
      flowDate: { gte: new Date(`${from}T00:00:00.000Z`), lte: new Date(`${to}T00:00:00.000Z`) },
    },
    select: { fundId: true, flowDate: true, kind: true, amount: true },
  });
  return rows.map((r) => ({
    fundId: r.fundId,
    date: iso(r.flowDate),
    kind: r.kind,
    amount: Number(r.amount.toString()),
  }));
}

/** O nome de cada subclasse e, se encerrada no cadastro, desde quando. */
export async function classNames(
  classIds: string[],
): Promise<Map<string, { name: string; closedOn: string | null }>> {
  const rows = await prisma.fundClassVersion.findMany({
    where: { classId: { in: classIds }, knownTo: null },
    orderBy: { validFrom: 'desc' },
    select: { classId: true, name: true, validTo: true },
  });
  const names = new Map<string, { name: string; closedOn: string | null }>();
  for (const r of rows) {
    if (!names.has(r.classId)) {
      names.set(r.classId, { name: r.name, closedOn: r.validTo ? iso(r.validTo) : null });
    }
  }
  return names;
}
