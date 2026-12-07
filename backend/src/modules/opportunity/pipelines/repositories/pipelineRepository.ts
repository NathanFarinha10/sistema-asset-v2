import { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import {
  closeWorkItemByKey,
  closeWorkItems,
  openWorkItem,
  type WorkItemDraft,
} from '@shared/database/workQueue';

/**
 * Os funis de Oportunidades. Lê o cadastro (pessoas, fundos e classes), os usuários e o PL da
 * carteira do administrador direto das tabelas, sem importar os outros módulos.
 */

/** A origem do item de fila que entrega a oportunidade de fundo a uma área. */
export const OPPORTUNITY_ORIGIN = 'oportunidade';
export const opportunityQueueKey = (opportunityId: string) => `oportunidade:fila:${opportunityId}`;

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

const documentSelect = {
  id: true,
  opportunityId: true,
  structuringFundId: true,
  assetProspectId: true,
  type: true,
  title: true,
  fileName: true,
  fileSize: true,
  createdBy: true,
  createdAt: true,
  withdrawnAt: true,
  withdrawnBy: true,
  withdrawReason: true,
} satisfies Prisma.PipelineDocumentSelect;

const participantSelect = {
  id: true,
  opportunityId: true,
  structuringFundId: true,
  role: true,
  personId: true,
  notes: true,
  addedBy: true,
  addedAt: true,
} satisfies Prisma.PipelineParticipantSelect;

export type DocumentRow = Prisma.PipelineDocumentGetPayload<{ select: typeof documentSelect }>;
export type ParticipantRow = Prisma.PipelineParticipantGetPayload<{
  select: typeof participantSelect;
}>;

export async function findOpportunity(id: string) {
  return prisma.opportunity.findUnique({
    where: { id },
    include: {
      stageEvents: { orderBy: { at: 'desc' } },
      structuringFunds: { select: { id: true, name: true, status: true } },
      viabilities: { orderBy: { createdAt: 'desc' } },
      documents: { select: documentSelect, orderBy: { createdAt: 'desc' } },
      participants: {
        where: { removedAt: null },
        select: participantSelect,
        orderBy: { addedAt: 'asc' },
      },
    },
  });
}

/** O histórico de etapas e as encerradas da área, para a leitura do funil. */
export async function funnelHistory(area: string) {
  const [events, closed] = await Promise.all([
    prisma.opportunityStageEvent.findMany({
      where: { opportunity: { area } },
      select: { opportunityId: true, toStage: true, at: true },
    }),
    prisma.opportunity.findMany({
      where: { area, closedAt: { not: null } },
      select: { stage: true, lostReason: true },
    }),
  ]);
  return { events, closed };
}

export async function createViability(data: Prisma.OpportunityViabilityUncheckedCreateInput) {
  const row = await prisma.opportunityViability.create({ data, select: { id: true } });
  return row.id;
}

export async function createDocument(data: Prisma.PipelineDocumentUncheckedCreateInput) {
  const row = await prisma.pipelineDocument.create({ data, select: { id: true } });
  return row.id;
}

export async function findDocument(id: string) {
  return prisma.pipelineDocument.findUnique({ where: { id } });
}

export async function withdrawDocument(id: string, by: string | null, reason: string, now: Date) {
  await prisma.pipelineDocument.update({
    where: { id },
    data: { withdrawnAt: now, withdrawnBy: by, withdrawReason: reason },
  });
}

export async function createParticipant(data: Prisma.PipelineParticipantUncheckedCreateInput) {
  const row = await prisma.pipelineParticipant.create({ data, select: { id: true } });
  return row.id;
}

export async function findParticipant(id: string) {
  return prisma.pipelineParticipant.findUnique({ where: { id } });
}

export async function removeParticipant(id: string, by: string | null, now: Date) {
  await prisma.pipelineParticipant.update({
    where: { id },
    data: { removedAt: now, removedBy: by },
  });
}

/** O nome vigente e o documento (CPF/CNPJ) das pessoas. */
export async function peopleWithDocument(ids: string[]) {
  if (ids.length === 0) return new Map<string, { name: string; document: string | null }>();
  const rows = await prisma.personVersion.findMany({
    where: { personId: { in: ids }, knownTo: null, validTo: null },
    select: { personId: true, name: true, person: { select: { document: true } } },
  });
  return new Map(rows.map((r) => [r.personId, { name: r.name, document: r.person.document }]));
}

export async function userExists(id: string) {
  return (await prisma.user.count({ where: { id } })) > 0;
}

/**
 * Cria a oportunidade e o primeiro evento de etapa. Com `queueItem`, abre na mesma transação o
 * item da fila de Atividades que a entrega à fila (origem `oportunidade`).
 */
export async function createOpportunity(
  data: Omit<Prisma.OpportunityUncheckedCreateInput, 'id' | 'stage' | 'createdAt' | 'updatedAt'>,
  stage: string,
  queueItem?: (opportunityId: string) => WorkItemDraft,
) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.opportunity.create({ data: { ...data, stage }, select: { id: true } });
    await tx.opportunityStageEvent.create({
      data: { opportunityId: row.id, fromStage: null, toStage: stage, by: data.createdBy ?? null },
    });
    if (queueItem) await openWorkItem(tx, queueItem(row.id), data.createdBy ?? null, new Date());
    return row.id;
  });
}

/**
 * Quem responde por cada oportunidade entregue a uma fila: o item mais recente de cada uma (a fila
 * e, se alguém puxou, quem puxou). A oportunidade guarda só a fila; o responsável vem do item.
 */
export async function queueOwners(opportunityIds: string[]) {
  const owners = new Map<
    string,
    { areaSlug: string | null; assignee: { id: string; name: string } | null }
  >();
  if (opportunityIds.length === 0) return owners;
  const items = await prisma.queueItem.findMany({
    where: { origin: OPPORTUNITY_ORIGIN, subjectId: { in: opportunityIds } },
    orderBy: { createdAt: 'desc' },
    select: { subjectId: true, areaSlug: true, assignee: { select: { id: true, name: true } } },
  });
  for (const item of items) {
    if (item.subjectId && !owners.has(item.subjectId)) {
      owners.set(item.subjectId, { areaSlug: item.areaSlug, assignee: item.assignee });
    }
  }
  return owners;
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
  committeeDate: Date | null;
  approvedBy: string | null;
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.opportunity.update({
      where: { id: params.id },
      data: { stage: params.to, closedAt: params.closedAt, lostReason: params.lostReason },
    });
    await tx.opportunityStageEvent.create({
      data: {
        opportunityId: params.id,
        fromStage: params.from,
        toStage: params.to,
        note: params.note,
        committeeDate: params.committeeDate,
        approvedBy: params.approvedBy,
        by: params.by,
        at: params.now,
      },
    });
    // Encerrada, a oportunidade deixa de estar na fila: concluída resolve o item; reprovada o cancela.
    if (params.closedAt) {
      await closeWorkItems(tx, {
        origin: OPPORTUNITY_ORIGIN,
        subjectId: params.id,
        status: params.lostReason === null ? 'RESOLVED' : 'CANCELED',
        comment:
          params.lostReason === null
            ? 'A oportunidade foi concluída.'
            : 'A oportunidade foi reprovada.',
        actorId: params.by,
        now: params.now,
      });
    }
  });
}

/* -------------------------------------- estruturação -------------------------------------- */

export async function listStructuring(area: string) {
  return prisma.structuringFund.findMany({
    where: { area },
    orderBy: { createdAt: 'desc' },
    include: {
      activities: { select: { phaseOrder: true, phase: true, status: true, dueDate: true } },
    },
  });
}

export async function findStructuring(id: string) {
  return prisma.structuringFund.findUnique({
    where: { id },
    include: {
      activities: { orderBy: [{ phaseOrder: 'asc' }, { stageOrder: 'asc' }, { order: 'asc' }] },
      documents: { select: documentSelect, orderBy: { createdAt: 'desc' } },
      participants: {
        where: { removedAt: null },
        select: participantSelect,
        orderBy: { addedAt: 'asc' },
      },
      opportunity: {
        select: {
          id: true,
          title: true,
          viabilities: { orderBy: { createdAt: 'desc' }, take: 1 },
          documents: { select: documentSelect, orderBy: { createdAt: 'desc' } },
          participants: {
            where: { removedAt: null },
            select: participantSelect,
            orderBy: { addedAt: 'asc' },
          },
        },
      },
    },
  });
}

/** O fundo em estruturação ganhou o fundo do Cadastro (só se ainda não tinha). */
export async function linkStructuringFund(id: string, fundId: string) {
  const updated = await prisma.structuringFund.updateMany({
    where: { id, fundId: null },
    data: { fundId },
  });
  return updated.count > 0;
}

/** O que muda na fila de Atividades junto com a atividade (na mesma transação). */
export interface ActivityTaskPlan {
  close?: { status: 'RESOLVED' | 'CANCELED'; comment: string };
  open?: WorkItemDraft;
}

export const activityTaskKey = (activityId: string) => `estruturacao:atividade:${activityId}`;
export const STRUCTURING_ORIGIN = 'estruturacao';

/** Grava a atividade e mantém a tarefa dela em Atividades, numa transação. */
export async function saveActivity(params: {
  id: string;
  data: Prisma.StructuringActivityUncheckedUpdateInput;
  task: ActivityTaskPlan;
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.structuringActivity.update({ where: { id: params.id }, data: params.data });
    if (params.task.close) {
      await closeWorkItemByKey(tx, {
        dedupeKey: activityTaskKey(params.id),
        ...params.task.close,
        actorId: params.by,
        now: params.now,
      });
    }
    if (params.task.open) await openWorkItem(tx, params.task.open, params.by, params.now);
  });
}

/**
 * Grava a mudança do fundo em estruturação. Encerrar (concluir ou cancelar) cancela as tarefas
 * abertas das atividades; reabrir abre de novo as que têm responsável e prazo.
 */
export async function saveStructuring(params: {
  id: string;
  data: Prisma.StructuringFundUncheckedUpdateInput;
  closeTasks?: string;
  openTasks?: WorkItemDraft[];
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.structuringFund.update({ where: { id: params.id }, data: params.data });
    if (params.closeTasks) {
      await closeWorkItems(tx, {
        origin: STRUCTURING_ORIGIN,
        subjectId: params.id,
        status: 'CANCELED',
        comment: params.closeTasks,
        actorId: params.by,
        now: params.now,
      });
    }
    for (const draft of params.openTasks ?? []) {
      await openWorkItem(tx, draft, params.by, params.now);
    }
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
    include: {
      structuringFund: { select: { id: true, status: true, name: true, area: true, fundId: true } },
    },
  });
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
