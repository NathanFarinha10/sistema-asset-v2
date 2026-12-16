import { asOfWhere, type AsOf } from '@shared/database/bitemporal';
import { prisma } from '@shared/database/prisma';

import type { ClassSheet, FundSheet } from '../utils/fundSheet';

import { classSheetOf, fundSheetOf } from './sheetRows';

export interface ClassSnapshot {
  id: string;
  legacyKey: string | null;
  name: string;
  kind: string;
  kindSource: string;
  validFrom: Date;
  validTo: Date | null;
  /** Taxas da subclasse; nulas = valem as do fundo. */
  managementFee: number | null;
  administrationFee: number | null;
  custodyFee: number | null;
  /** A ficha da subclasse: nulo = vale o do fundo. */
  sheet: ClassSheet;
  identifiers: { kind: string; value: string; source: string }[];
}

/** Uma conta do fundo vigente na data. */
export interface AccountSnapshot {
  id: string;
  classId: string | null;
  label: string;
  kind: string;
  bankCode: string | null;
  bankName: string | null;
  branch: string | null;
  accountNumber: string | null;
  accountDigit: string | null;
  accountType: string | null;
  currency: string;
  identifier: string | null;
  primary: boolean;
  notes: string | null;
  validFrom: Date;
}

/** Um fundo como o cadastro o via numa data, com as subclasses e os nomes por fonte. */
export interface FundSnapshot {
  id: string;
  cnpj: string;
  name: string;
  anbimaTypeCode: string | null;
  managerCnpj: string | null;
  managerName: string | null;
  administratorCnpj: string | null;
  administratorName: string | null;
  custodianCnpj: string | null;
  custodianName: string | null;
  listed: boolean | null;
  listingVenue: string | null;
  ticker: string | null;
  portfolioManagerUserId: string | null;
  condominium: string | null;
  managementFee: number | null;
  administrationFee: number | null;
  custodyFee: number | null;
  auditorCnpj: string | null;
  auditorName: string | null;
  registrarCnpj: string | null;
  registrarName: string | null;
  distributorCnpj: string | null;
  distributorName: string | null;
  applicationQuotaDays: number | null;
  applicationSettlementDays: number | null;
  redemptionQuotaDays: number | null;
  redemptionSettlementDays: number | null;
  termsDayCount: string | null;
  sheet: FundSheet;
  fieldSources: unknown;
  validFrom: Date;
  knownFrom: Date;
  labels: { value: string; source: string; firstSeenOn: Date | null; lastSeenOn: Date | null }[];
  /** Todas as subclasses que o fundo já teve até a data, inclusive as encerradas. */
  classes: ClassSnapshot[];
}

/**
 * Linhas conhecidas em `knownAt` que já valiam em `validAt`, com qualquer fim: é o que deixa
 * a subclasse encerrada aparecer na estrutura do fundo, marcada como encerrada.
 */
const knownSince = (asOf: AsOf) => ({
  validFrom: { lte: asOf.validAt },
  knownFrom: { lte: asOf.knownAt },
  OR: [{ knownTo: null }, { knownTo: { gt: asOf.knownAt } }],
});

const decimal = (value: { toNumber(): number } | null): number | null =>
  value === null ? null : value.toNumber();

async function snapshots(asOf: AsOf, fundIds?: string[]): Promise<FundSnapshot[]> {
  const byFund = fundIds ? { fundId: { in: fundIds } } : {};
  const [versions, labels, classes] = await Promise.all([
    prisma.fundVersion.findMany({
      where: { ...asOfWhere(asOf), ...byFund },
      include: { fund: { select: { cnpj: true } } },
    }),
    prisma.fundIdentifier.findMany({
      where: { ...asOfWhere(asOf), ...byFund },
      orderBy: { firstSeenOn: 'asc' },
    }),
    prisma.fundClass.findMany({
      where: byFund,
      include: {
        versions: { where: knownSince(asOf), orderBy: { validFrom: 'desc' } },
        identifiers: { where: knownSince(asOf), orderBy: [{ kind: 'asc' }, { value: 'asc' }] },
      },
    }),
  ]);

  const labelsOf = new Map<string, FundSnapshot['labels']>();
  for (const label of labels) {
    labelsOf.set(label.fundId, [
      ...(labelsOf.get(label.fundId) ?? []),
      {
        value: label.value,
        source: label.source,
        firstSeenOn: label.firstSeenOn,
        lastSeenOn: label.lastSeenOn,
      },
    ]);
  }
  const classesOf = new Map<string, ClassSnapshot[]>();
  for (const fundClass of classes) {
    const [version] = fundClass.versions;
    if (!version) continue;
    classesOf.set(fundClass.fundId, [
      ...(classesOf.get(fundClass.fundId) ?? []),
      {
        id: fundClass.id,
        legacyKey: fundClass.legacyKey,
        name: version.name,
        kind: version.kind,
        kindSource: version.kindSource,
        validFrom: version.validFrom,
        validTo: version.validTo,
        managementFee: decimal(version.managementFee),
        administrationFee: decimal(version.administrationFee),
        custodyFee: decimal(version.custodyFee),
        sheet: classSheetOf(version),
        identifiers: fundClass.identifiers.map(({ kind, value, source }) => ({
          kind,
          value,
          source,
        })),
      },
    ]);
  }

  return versions.map((version) => ({
    id: version.fundId,
    cnpj: version.fund.cnpj,
    name: version.name,
    anbimaTypeCode: version.anbimaTypeCode,
    managerCnpj: version.managerCnpj,
    managerName: version.managerName,
    administratorCnpj: version.administratorCnpj,
    administratorName: version.administratorName,
    custodianCnpj: version.custodianCnpj,
    custodianName: version.custodianName,
    listed: version.listed,
    listingVenue: version.listingVenue,
    ticker: version.ticker,
    portfolioManagerUserId: version.portfolioManagerUserId,
    condominium: version.condominium,
    managementFee: decimal(version.managementFee),
    administrationFee: decimal(version.administrationFee),
    custodyFee: decimal(version.custodyFee),
    auditorCnpj: version.auditorCnpj,
    auditorName: version.auditorName,
    registrarCnpj: version.registrarCnpj,
    registrarName: version.registrarName,
    distributorCnpj: version.distributorCnpj,
    distributorName: version.distributorName,
    applicationQuotaDays: version.applicationQuotaDays,
    applicationSettlementDays: version.applicationSettlementDays,
    redemptionQuotaDays: version.redemptionQuotaDays,
    redemptionSettlementDays: version.redemptionSettlementDays,
    termsDayCount: version.termsDayCount,
    sheet: fundSheetOf(version),
    fieldSources: version.fieldSources,
    validFrom: version.validFrom,
    knownFrom: version.knownFrom,
    labels: labelsOf.get(version.fundId) ?? [],
    classes: (classesOf.get(version.fundId) ?? []).sort(
      (a, b) =>
        a.validFrom.getTime() - b.validFrom.getTime() || a.name.localeCompare(b.name, 'pt-BR'),
    ),
  }));
}

/** As contas vigentes do fundo na data, a principal primeiro. */
async function accounts(fundId: string, asOf: AsOf): Promise<AccountSnapshot[]> {
  const rows = await prisma.fundAccountVersion.findMany({
    where: { ...asOfWhere(asOf), account: { fundId } },
    orderBy: [{ primary: 'desc' }, { label: 'asc' }],
  });
  return rows.map((v) => ({
    id: v.accountId,
    classId: v.classId,
    label: v.label,
    kind: v.kind,
    bankCode: v.bankCode,
    bankName: v.bankName,
    branch: v.branch,
    accountNumber: v.accountNumber,
    accountDigit: v.accountDigit,
    accountType: v.accountType,
    currency: v.currency,
    identifier: v.identifier,
    primary: v.primary,
    notes: v.notes,
    validFrom: v.validFrom,
  }));
}

/** O usuário do sistema que é o gestor do fundo. */
async function userById(id: string) {
  return prisma.user.findUnique({ where: { id }, select: { id: true, name: true } });
}

/** Os usuários que se pode escolher como gestor do fundo, por nome. */
async function selectableUsers() {
  return prisma.user.findMany({
    where: { status: { name: 'ACTIVE' } },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });
}

export const fundReadRepository = {
  accounts,
  userById,
  selectableUsers,
  listAsOf: (asOf: AsOf): Promise<FundSnapshot[]> => snapshots(asOf),
  findAsOf: async (id: string, asOf: AsOf): Promise<FundSnapshot | null> =>
    (await snapshots(asOf, [id]))[0] ?? null,
};
