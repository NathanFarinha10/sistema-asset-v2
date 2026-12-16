import { prisma } from '@shared/database/prisma';

import type { Movement, MovementKind } from '../utils/liabilities';

/**
 * O Passivo lê o cadastro (fundos, subclasses, pessoas e os papéis de cotista) e a carteira do
 * administrador pelas tabelas, sem importar os módulos deles. Escreve só as movimentações do
 * cotista. Nada se apaga: anula-se.
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);
const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const num = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

/** No mesmo dia, o XML do administrador vence a memória de cálculo. */
const SOURCE_ORDER = ['xml_anbima', 'memoria_de_calculo'];
const sourceRank = (source: string) => {
  const index = SOURCE_ORDER.indexOf(source);
  return index === -1 ? SOURCE_ORDER.length : index;
};

export interface ClassRow {
  classId: string;
  className: string;
  fundId: string;
  fundName: string;
}

/** As subclasses vigentes, com o nome do fundo. */
export async function classes(now: Date): Promise<ClassRow[]> {
  const [classVersions, fundVersions] = await Promise.all([
    prisma.fundClassVersion.findMany({
      where: { knownTo: null },
      orderBy: { validFrom: 'asc' },
      select: { classId: true, name: true, validTo: true, fundClass: { select: { fundId: true } } },
    }),
    prisma.fundVersion.findMany({
      where: { knownTo: null, validTo: null },
      select: { fundId: true, name: true },
    }),
  ]);
  const names = new Map(fundVersions.map((f) => [f.fundId, f.name]));
  const latest = new Map<string, (typeof classVersions)[number]>();
  for (const v of classVersions) latest.set(v.classId, v);
  return [...latest.values()]
    .filter((v) => !(v.validTo && v.validTo <= now) && names.has(v.fundClass.fundId))
    .map((v) => ({
      classId: v.classId,
      className: v.name,
      fundId: v.fundClass.fundId,
      fundName: names.get(v.fundClass.fundId) as string,
    }))
    .sort(
      (a, b) =>
        a.fundName.localeCompare(b.fundName, 'pt-BR') ||
        a.className.localeCompare(b.className, 'pt-BR'),
    );
}

export interface ClassPortfolio {
  date: string;
  source: string;
  quotaCount: number;
  quotaValue: number;
  netAssets: number;
}

/** A carteira mais recente de cada subclasse até a data: as cotas do fundo e a cota. */
export async function latestPortfolios(upTo: string): Promise<Map<string, ClassPortfolio>> {
  const latest = await prisma.adminPosition.findMany({
    where: { knownTo: null, classId: { not: null }, positionDate: { lte: day(upTo) } },
    orderBy: [{ classId: 'asc' }, { positionDate: 'desc' }],
    distinct: ['classId'],
    select: { classId: true, positionDate: true },
  });
  if (latest.length === 0) return new Map();
  const rows = await prisma.adminPosition.findMany({
    where: {
      knownTo: null,
      OR: latest.map((l) => ({ classId: l.classId, positionDate: l.positionDate })),
    },
    select: {
      classId: true,
      positionDate: true,
      source: true,
      knownFrom: true,
      quotaCount: true,
      quotaValue: true,
      netAssets: true,
    },
  });
  const out = new Map<string, ClassPortfolio & { rank: number; knownFrom: number }>();
  for (const r of rows) {
    const key = r.classId as string;
    const candidate = {
      date: iso(r.positionDate),
      source: r.source,
      quotaCount: Number(r.quotaCount),
      quotaValue: Number(r.quotaValue),
      netAssets: Number(r.netAssets),
      rank: sourceRank(r.source),
      knownFrom: r.knownFrom.getTime(),
    };
    const current = out.get(key);
    if (
      !current ||
      candidate.rank < current.rank ||
      (candidate.rank === current.rank && candidate.knownFrom > current.knownFrom)
    ) {
      out.set(key, candidate);
    }
  }
  return new Map([...out.entries()].map(([k, v]) => [k, v]));
}

export interface ShareholderRole {
  roleId: string;
  personId: string;
  fundId: string;
  classId: string;
  distributorId: string | null;
  accountRef: string | null;
  investorProfile: string | null;
  suitability: string | null;
  validFrom: string;
  validTo: string | null;
}

/** Os papéis de cotista com subclasse (vigentes e encerrados: a posição pode sobreviver ao papel). */
export async function shareholderRoles(classIds?: string[]): Promise<ShareholderRole[]> {
  const rows = await prisma.personRole.findMany({
    where: {
      role: 'cotista',
      classId: classIds ? { in: classIds } : { not: null },
      fundId: { not: null },
    },
    orderBy: { validFrom: 'asc' },
  });
  return rows.map((r) => ({
    roleId: r.id,
    personId: r.personId,
    fundId: r.fundId as string,
    classId: r.classId as string,
    distributorId: r.distributorId,
    accountRef: r.accountRef,
    investorProfile: r.investorProfile,
    suitability: r.suitability,
    validFrom: iso(r.validFrom),
    validTo: r.validTo ? iso(r.validTo) : null,
  }));
}

export async function findRole(id: string) {
  return prisma.personRole.findUnique({ where: { id } });
}

/** O nome vigente e o documento de cada pessoa. */
export async function people(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  const map = new Map<string, { name: string; kind: string; document: string | null }>();
  if (wanted.length === 0) return map;
  const [persons, versions] = await Promise.all([
    prisma.person.findMany({
      where: { id: { in: wanted } },
      select: { id: true, kind: true, document: true },
    }),
    prisma.personVersion.findMany({
      where: { personId: { in: wanted }, knownTo: null },
      orderBy: { validFrom: 'asc' },
      select: { personId: true, name: true },
    }),
  ]);
  const names = new Map(versions.map((v) => [v.personId, v.name]));
  for (const p of persons) {
    map.set(p.id, { name: names.get(p.id) ?? '—', kind: p.kind, document: p.document });
  }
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

/* ------------------------------------ movimentações ------------------------------------ */

const toMovement = (r: {
  id: string;
  personRoleId: string;
  kind: string;
  quotationDate: Date;
  quotas: { toString(): string };
  amount: { toString(): string };
  annulledAt: Date | null;
}): Movement => ({
  id: r.id,
  roleId: r.personRoleId,
  kind: r.kind as MovementKind,
  quotationDate: iso(r.quotationDate),
  quotas: Number(r.quotas),
  amount: Number(r.amount),
  annulled: r.annulledAt !== null,
});

export async function movementsOf(filter: { classIds?: string[]; roleId?: string }) {
  const rows = await prisma.shareholderMovement.findMany({
    where: {
      ...(filter.classIds ? { classId: { in: filter.classIds } } : {}),
      ...(filter.roleId ? { personRoleId: filter.roleId } : {}),
    },
    orderBy: [{ quotationDate: 'desc' }, { createdAt: 'desc' }],
  });
  return rows.map((r) => ({
    ...toMovement(r),
    classId: r.classId,
    fundId: r.fundId,
    settlementDate: r.settlementDate ? iso(r.settlementDate) : null,
    quotaValue: num(r.quotaValue),
    source: r.source,
    note: r.note,
    createdBy: r.createdBy,
    createdAt: r.createdAt,
    annulledAt: r.annulledAt,
    annulledBy: r.annulledBy,
    annulReason: r.annulReason,
  }));
}

export async function findMovement(id: string) {
  return prisma.shareholderMovement.findUnique({ where: { id } });
}

export async function createMovement(data: {
  fundId: string;
  classId: string;
  roleId: string;
  kind: string;
  quotationDate: string;
  settlementDate: string | null;
  quotas: number;
  amount: number;
  quotaValue: number;
  note: string | null;
  by: string | null;
}) {
  const created = await prisma.shareholderMovement.create({
    data: {
      fundId: data.fundId,
      classId: data.classId,
      personRoleId: data.roleId,
      kind: data.kind,
      quotationDate: day(data.quotationDate),
      settlementDate: data.settlementDate ? day(data.settlementDate) : null,
      quotas: data.quotas,
      amount: data.amount,
      quotaValue: data.quotaValue,
      source: 'manual',
      note: data.note,
      createdBy: data.by,
    },
    select: { id: true },
  });
  return created.id;
}

export async function annulMovement(id: string, reason: string, by: string | null, now: Date) {
  await prisma.shareholderMovement.update({
    where: { id },
    data: { annulledAt: now, annulledBy: by, annulReason: reason },
  });
}
