import { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

/**
 * Os funis de Oportunidades. Lê o cadastro (pessoas, fundos e classes), os usuários e o PL da
 * carteira do administrador direto das tabelas, sem importar os outros módulos.
 */

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const dec = (v: Prisma.Decimal | null) => (v === null ? null : Number(v.toString()));

/* ----------------------------------------- leitura ----------------------------------------- */

/** Nomes vigentes de pessoas, fundos, classes e usuários, por id. */
export async function names(ids: {
  people?: string[];
  funds?: string[];
  classes?: string[];
  users?: string[];
}) {
  const [people, funds, classes, users] = await Promise.all([
    ids.people?.length
      ? prisma.personVersion.findMany({
          where: { personId: { in: ids.people }, knownTo: null, validTo: null },
          select: { personId: true, name: true },
        })
      : [],
    ids.funds?.length
      ? prisma.fundVersion.findMany({
          where: { fundId: { in: ids.funds }, knownTo: null, validTo: null },
          select: { fundId: true, name: true },
        })
      : [],
    ids.classes?.length
      ? prisma.fundClassVersion.findMany({
          where: { classId: { in: ids.classes }, knownTo: null },
          orderBy: { validFrom: 'desc' },
          select: { classId: true, name: true },
        })
      : [],
    ids.users?.length
      ? prisma.user.findMany({ where: { id: { in: ids.users } }, select: { id: true, name: true } })
      : [],
  ]);
  const classNames = new Map<string, string>();
  for (const c of classes) if (!classNames.has(c.classId)) classNames.set(c.classId, c.name);
  return {
    people: new Map(people.map((p) => [p.personId, p.name])),
    funds: new Map(funds.map((f) => [f.fundId, f.name])),
    classes: classNames,
    users: new Map(users.map((u) => [u.id, u.name])),
  };
}

/** O PL de hoje por classe e por fundo: a carteira mais recente de cada classe. */
export async function latestNetAssets(fundIds: string[]) {
  if (fundIds.length === 0) {
    return {
      byFund: new Map<string, { netAssets: number; date: string }>(),
      byClass: new Map<string, number>(),
    };
  }
  const rows = await prisma.adminPosition.findMany({
    where: { fundId: { in: fundIds }, classId: { not: null }, knownTo: null },
    orderBy: [{ classId: 'asc' }, { positionDate: 'desc' }, { knownFrom: 'desc' }],
    distinct: ['classId'],
    select: { fundId: true, classId: true, netAssets: true, positionDate: true },
  });
  const byFund = new Map<string, { netAssets: number; date: string }>();
  const byClass = new Map<string, number>();
  for (const r of rows) {
    const value = Number(r.netAssets.toString());
    byClass.set(r.classId as string, value);
    const current = byFund.get(r.fundId as string);
    const date = iso(r.positionDate) as string;
    byFund.set(r.fundId as string, {
      netAssets: (current?.netAssets ?? 0) + value,
      date: current && current.date > date ? current.date : date,
    });
  }
  return { byFund, byClass };
}

/** As opções dos formulários: fundos com classes vigentes e os usuários ativos. */
export async function options() {
  const [funds, classes, users] = await Promise.all([
    prisma.fundVersion.findMany({
      where: { knownTo: null, validTo: null },
      orderBy: { name: 'asc' },
      select: { fundId: true, name: true },
    }),
    prisma.fundClassVersion.findMany({
      where: { knownTo: null, validTo: null },
      orderBy: { name: 'asc' },
      select: { classId: true, name: true, fundClass: { select: { fundId: true } } },
    }),
    prisma.user.findMany({
      where: { status: { name: 'ACTIVE' } },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
  ]);
  return { funds, classes, users };
}

/** Pessoas do Cadastro pelo nome ou documento, para escolher o cliente. */
export async function searchPeople(term: string) {
  const digits = term.replace(/\D/g, '');
  return prisma.personVersion.findMany({
    where: {
      knownTo: null,
      validTo: null,
      OR: [
        { name: { contains: term, mode: 'insensitive' } },
        ...(digits.length >= 3 ? [{ person: { document: { contains: digits } } }] : []),
      ],
    },
    take: 20,
    orderBy: { name: 'asc' },
    select: { personId: true, name: true, person: { select: { kind: true, document: true } } },
  });
}

/* -------------------------------------- oportunidades -------------------------------------- */

export async function listOpportunities(area: string) {
  return prisma.opportunity.findMany({ where: { area }, orderBy: { updatedAt: 'desc' } });
}

export async function findOpportunity(id: string) {
  return prisma.opportunity.findUnique({
    where: { id },
    include: {
      stageEvents: { orderBy: { at: 'desc' } },
      structuringFunds: { select: { id: true, name: true, status: true } },
    },
  });
}

export async function createOpportunity(
  data: Omit<Prisma.OpportunityUncheckedCreateInput, 'id' | 'stage' | 'createdAt' | 'updatedAt'>,
  stage: string,
) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.opportunity.create({ data: { ...data, stage }, select: { id: true } });
    await tx.opportunityStageEvent.create({
      data: { opportunityId: row.id, fromStage: null, toStage: stage, by: data.createdBy ?? null },
    });
    return row.id;
  });
}

export async function updateOpportunity(id: string, data: Prisma.OpportunityUncheckedUpdateInput) {
  await prisma.opportunity.update({ where: { id }, data });
}

/** Muda a etapa e grava o histórico, numa transação. */
export async function moveOpportunity(params: {
  id: string;
  from: string;
  to: string;
  closedAt: Date | null;
  lostReason: string | null;
  note: string | null;
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction([
    prisma.opportunity.update({
      where: { id: params.id },
      data: { stage: params.to, closedAt: params.closedAt, lostReason: params.lostReason },
    }),
    prisma.opportunityStageEvent.create({
      data: {
        opportunityId: params.id,
        fromStage: params.from,
        toStage: params.to,
        note: params.note,
        by: params.by,
        at: params.now,
      },
    }),
  ]);
}

/* -------------------------------------- estruturação -------------------------------------- */

export async function listStructuring(area: string) {
  return prisma.structuringFund.findMany({
    where: { area },
    orderBy: { createdAt: 'desc' },
    include: { activities: { select: { phaseOrder: true, phase: true, status: true } } },
  });
}

export async function findStructuring(id: string) {
  return prisma.structuringFund.findUnique({
    where: { id },
    include: {
      activities: { orderBy: [{ phaseOrder: 'asc' }, { stageOrder: 'asc' }, { order: 'asc' }] },
    },
  });
}

export async function createStructuring(
  data: Omit<Prisma.StructuringFundUncheckedCreateInput, 'id' | 'activities'>,
  activities: Omit<Prisma.StructuringActivityCreateManyInput, 'structuringFundId' | 'status'>[],
) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.structuringFund.create({ data, select: { id: true } });
    await tx.structuringActivity.createMany({
      data: activities.map((a) => ({ ...a, structuringFundId: row.id, status: 'pendente' })),
    });
    return row.id;
  });
}

export async function findActivity(id: string) {
  return prisma.structuringActivity.findUnique({
    where: { id },
    include: { structuringFund: { select: { status: true } } },
  });
}

export async function updateActivity(
  id: string,
  data: Prisma.StructuringActivityUncheckedUpdateInput,
) {
  await prisma.structuringActivity.update({ where: { id }, data });
}

export async function updateStructuring(
  id: string,
  data: Prisma.StructuringFundUncheckedUpdateInput,
) {
  await prisma.structuringFund.update({ where: { id }, data });
}

/* ------------------------------------ operacionalizados ------------------------------------ */

export async function listOperational(area: string) {
  return prisma.operationalFund.findMany({
    where: { area, unmarkedAt: null },
    orderBy: { markedAt: 'desc' },
  });
}

export async function findOpenOperational(area: string, fundId: string) {
  return prisma.operationalFund.findFirst({ where: { area, fundId, unmarkedAt: null } });
}

export async function findOperational(id: string) {
  return prisma.operationalFund.findUnique({ where: { id } });
}

export async function createOperational(data: Prisma.OperationalFundUncheckedCreateInput) {
  const row = await prisma.operationalFund.create({ data, select: { id: true } });
  return row.id;
}

export async function unmarkOperational(id: string, by: string | null, now: Date) {
  await prisma.operationalFund.update({ where: { id }, data: { unmarkedAt: now, unmarkedBy: by } });
}

/* ------------------------------------------ metas ------------------------------------------ */

export async function listTargets() {
  return prisma.captureTarget.findMany({
    where: { endedAt: null },
    orderBy: { createdAt: 'desc' },
  });
}

export async function findTarget(id: string) {
  return prisma.captureTarget.findUnique({ where: { id } });
}

export async function createTarget(data: Prisma.CaptureTargetUncheckedCreateInput) {
  const row = await prisma.captureTarget.create({ data, select: { id: true } });
  return row.id;
}

export async function endTarget(id: string, by: string | null, now: Date) {
  await prisma.captureTarget.update({ where: { id }, data: { endedAt: now, endedBy: by } });
}

export async function fundExists(id: string) {
  return (await prisma.fund.count({ where: { id } })) > 0;
}

export async function classOfFund(classId: string, fundId: string) {
  return (await prisma.fundClass.count({ where: { id: classId, fundId } })) > 0;
}

export async function personExists(id: string) {
  return (await prisma.person.count({ where: { id } })) > 0;
}

export const toNumber = dec;
export const toDay = iso;
