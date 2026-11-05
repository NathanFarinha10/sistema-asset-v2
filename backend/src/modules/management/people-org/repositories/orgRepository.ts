import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

/**
 * A organização no banco (ADR 0012). Unidade: identidade + versões bitemporais. Pessoas e
 * fundos ligados às unidades: linhas com período, que se fecham e não se apagam.
 */

const day = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

export interface UnitFields {
  name: string;
  parentId: string | null;
  cnpj: string | null;
  areaKind: string | null;
  specialty: string | null;
  managerUnitId: string | null;
  description: string | null;
}

/** As versões que valem agora, como sabemos agora (uma por unidade viva). */
export async function currentUnits() {
  const units = await prisma.orgUnit.findMany({
    include: {
      versions: {
        where: { knownTo: null },
        orderBy: { validFrom: 'desc' },
      },
    },
    orderBy: { createdAt: 'asc' },
  });
  return units.map((unit) => {
    const open = unit.versions.find((v) => v.validTo === null) ?? null;
    const last = unit.versions[0] ?? null;
    return {
      id: unit.id,
      slug: unit.slug,
      kind: unit.kind,
      version: open ?? last,
      closed: open === null,
    };
  });
}
export type CurrentUnit = Awaited<ReturnType<typeof currentUnits>>[number];

export async function slugs(): Promise<Set<string>> {
  const rows = await prisma.orgUnit.findMany({ select: { slug: true } });
  return new Set(rows.map((r) => r.slug));
}

export async function createUnit(params: {
  kind: string;
  slug: string;
  fields: UnitFields;
  userId: string | null;
}) {
  const now = new Date();
  return prisma.orgUnit.create({
    data: {
      kind: params.kind,
      slug: params.slug,
      createdBy: params.userId,
      versions: {
        create: { ...params.fields, validFrom: now, knownFrom: now, recordedBy: params.userId },
      },
    },
  });
}

/**
 * Muda a unidade a partir de agora (ADR 0004): a versão aberta deixa de ser o que sabemos, uma
 * cópia dela passa a valer até agora, e a nova vale a partir de agora. Com `fields` nulo, a
 * unidade é encerrada (não há versão nova).
 */
export async function changeUnit(params: {
  unitId: string;
  fields: UnitFields | null;
  userId: string | null;
}) {
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const open = await tx.orgUnitVersion.findFirst({
      where: { unitId: params.unitId, knownTo: null, validTo: null },
    });
    if (!open) return null;
    await tx.orgUnitVersion.update({ where: { id: open.id }, data: { knownTo: now } });
    await tx.orgUnitVersion.create({
      data: {
        unitId: open.unitId,
        name: open.name,
        parentId: open.parentId,
        cnpj: open.cnpj,
        areaKind: open.areaKind,
        specialty: open.specialty,
        managerUnitId: open.managerUnitId,
        description: open.description,
        validFrom: open.validFrom,
        validTo: now,
        knownFrom: now,
        recordedBy: params.userId,
      },
    });
    if (params.fields) {
      await tx.orgUnitVersion.create({
        data: {
          unitId: params.unitId,
          ...params.fields,
          validFrom: now,
          knownFrom: now,
          recordedBy: params.userId,
        },
      });
    }
    return open;
  });
}

/* ------------------------------ cargos ------------------------------ */

export const jobTitles = () =>
  prisma.jobTitle.findMany({
    orderBy: [{ active: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }],
  });

export const findJobTitle = (id: string) => prisma.jobTitle.findUnique({ where: { id } });
export const findJobTitleByName = (name: string) => prisma.jobTitle.findUnique({ where: { name } });

export async function createJobTitle(data: {
  name: string;
  description: string | null;
  areaKind: string | null;
  userId: string | null;
}) {
  const last = await prisma.jobTitle.aggregate({ _max: { sortOrder: true } });
  return prisma.jobTitle.create({
    data: {
      name: data.name,
      description: data.description,
      areaKind: data.areaKind,
      sortOrder: (last._max.sortOrder ?? 0) + 10,
      createdBy: data.userId,
    },
  });
}

export const updateJobTitle = (id: string, data: Prisma.JobTitleUpdateInput) =>
  prisma.jobTitle.update({ where: { id }, data });

/* ------------------------------ pessoas nas unidades ------------------------------ */

export const activeMemberships = () =>
  prisma.orgMembership.findMany({
    where: { endedOn: null },
    include: {
      user: { select: { id: true, name: true, email: true } },
      jobTitle: { select: { id: true, name: true } },
    },
    orderBy: { startedOn: 'asc' },
  });

export const findMembership = (id: string) => prisma.orgMembership.findUnique({ where: { id } });

export const findActiveMembership = (userId: string, unitId: string) =>
  prisma.orgMembership.findFirst({ where: { userId, unitId, endedOn: null } });

export const userExists = async (id: string) => (await prisma.user.count({ where: { id } })) > 0;

export const createMembership = (data: {
  userId: string;
  unitId: string;
  jobTitleId: string;
  startedOn: string;
  assignedBy: string | null;
}) =>
  prisma.orgMembership.create({
    data: {
      userId: data.userId,
      unitId: data.unitId,
      jobTitleId: data.jobTitleId,
      startedOn: day(data.startedOn),
      assignedBy: data.assignedBy,
    },
  });

export const endMembership = (id: string, endedOn: string, endedBy: string | null) =>
  prisma.orgMembership.update({ where: { id }, data: { endedOn: day(endedOn), endedBy } });

/* ------------------------------ fundos nas mesas ------------------------------ */

export const activeDeskFunds = () =>
  prisma.deskFundAssignment.findMany({
    where: { endedOn: null },
    include: {
      fund: {
        select: {
          id: true,
          cnpj: true,
          versions: {
            where: { knownTo: null, validTo: null },
            select: { name: true },
            take: 1,
          },
        },
      },
      fundClass: {
        select: {
          id: true,
          versions: {
            where: { knownTo: null },
            orderBy: { validFrom: 'desc' },
            select: { name: true },
            take: 1,
          },
        },
      },
    },
    orderBy: { startedOn: 'asc' },
  });

export const findDeskFund = (id: string) => prisma.deskFundAssignment.findUnique({ where: { id } });

export const activeSharesOfFund = async (fundId: string) =>
  (
    await prisma.deskFundAssignment.findMany({
      where: { fundId, endedOn: null },
      select: { sharePct: true },
    })
  ).map((row) => (row.sharePct === null ? null : Number(row.sharePct.toString())));

export const fundExists = async (id: string) => (await prisma.fund.count({ where: { id } })) > 0;
export const classOfFund = (classId: string, fundId: string) =>
  prisma.fundClass.findFirst({ where: { id: classId, fundId } });

export const findActiveDeskFund = (deskId: string, fundId: string, classId: string | null) =>
  prisma.deskFundAssignment.findFirst({ where: { deskId, fundId, classId, endedOn: null } });

export const createDeskFund = (data: {
  deskId: string;
  fundId: string;
  classId: string | null;
  role: string;
  sharePct: number | null;
  note: string | null;
  startedOn: string;
  assignedBy: string | null;
}) =>
  prisma.deskFundAssignment.create({
    data: {
      deskId: data.deskId,
      fundId: data.fundId,
      classId: data.classId,
      role: data.role,
      sharePct: data.sharePct,
      note: data.note,
      startedOn: day(data.startedOn),
      assignedBy: data.assignedBy,
    },
  });

export const endDeskFund = (id: string, endedOn: string, endedBy: string | null) =>
  prisma.deskFundAssignment.update({ where: { id }, data: { endedOn: day(endedOn), endedBy } });

/** Quantas ligações abertas a unidade tem (pessoas, fundos) e quantas unidades estão nela. */
export async function openLinks(unitId: string) {
  const [people, funds] = await Promise.all([
    prisma.orgMembership.count({ where: { unitId, endedOn: null } }),
    prisma.deskFundAssignment.count({ where: { deskId: unitId, endedOn: null } }),
  ]);
  return { people, funds };
}
