import { Prisma } from '@prisma/client';

import { fundScopeWhere } from '@shared/database/managerScope';
import { prisma } from '@shared/database/prisma';
import {
  closeWorkItemByKey,
  closeWorkItems,
  openWorkItem,
  type WorkItemDraft,
} from '@shared/database/workQueue';
import type { ManagerScope } from '@shared/domain/managerScope';

import {
  opportunityScopeWhere,
  operationalScopeWhere,
  structuringScopeWhere,
  targetScopeWhere,
} from './scopeRepository';

/**
 * Os funis de Oportunidades. Lê o cadastro (pessoas, fundos e subclasses), os usuários e o PL da
 * carteira do administrador direto das tabelas, sem importar os outros módulos.
 */

/** O tipo do pedido de Atividades › Aprovações que carrega a aprovação de uma etapa. */
export const STAGE_APPROVAL_KIND = 'etapa_oportunidade';

/** A origem do item de fila que entrega a oportunidade de fundo a uma área. */
export const OPPORTUNITY_ORIGIN = 'oportunidade';
export const opportunityQueueKey = (opportunityId: string) => `oportunidade:fila:${opportunityId}`;

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const dec = (v: Prisma.Decimal | null) => (v === null ? null : Number(v.toString()));

/* ----------------------------------------- leitura ----------------------------------------- */

/** Nomes vigentes de pessoas, fundos, subclasses e usuários, por id. */
export async function names(ids: {
  people?: string[];
  parties?: string[];
  funds?: string[];
  classes?: string[];
  users?: string[];
}) {
  const [people, parties, funds, classes, users] = await Promise.all([
    ids.people?.length
      ? prisma.personVersion.findMany({
          where: { personId: { in: ids.people }, knownTo: null, validTo: null },
          select: { personId: true, name: true },
        })
      : [],
    ids.parties?.length
      ? prisma.irParty.findMany({
          where: { id: { in: ids.parties } },
          select: { id: true, name: true },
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
    parties: new Map(parties.map((p) => [p.id, p.name])),
    funds: new Map(funds.map((f) => [f.fundId, f.name])),
    classes: classNames,
    users: new Map(users.map((u) => [u.id, u.name])),
  };
}

/** O PL de hoje por subclasse e por fundo: a carteira mais recente de cada subclasse. */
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

/**
 * As opções dos formulários: fundos com subclasses vigentes e os usuários ativos. Os fundos são só
 * os das gestoras da pessoa (escopo por gestora): não se liga oportunidade a fundo que ela não vê.
 */
export async function options(scope: ManagerScope) {
  const fund = fundScopeWhere(scope);
  const [funds, classes, users] = await Promise.all([
    prisma.fundVersion.findMany({
      where: { knownTo: null, validTo: null, ...(fund ? { fund } : {}) },
      orderBy: { name: 'asc' },
      select: { fundId: true, name: true },
    }),
    prisma.fundClassVersion.findMany({
      where: {
        knownTo: null,
        validTo: null,
        ...(fund ? { fundClass: { fund } } : {}),
      },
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

export async function listOpportunities(area: string, scope: ManagerScope) {
  return prisma.opportunity.findMany({
    where: { area, deletedAt: null, ...opportunityScopeWhere(scope) },
    orderBy: { updatedAt: 'desc' },
  });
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
  return prisma.opportunity.findFirst({
    where: { id, deletedAt: null },
    include: {
      stageEvents: { orderBy: { at: 'desc' } },
      structuringFunds: { select: { id: true, name: true, status: true, fundId: true } },
      approvals: { where: { revokedAt: null }, orderBy: { createdAt: 'asc' } },
      checklistItems: { where: { undoneAt: null }, orderBy: { doneAt: 'asc' } },
      viabilities: {
        orderBy: { createdAt: 'desc' },
        include: { classes: { orderBy: { position: 'asc' } } },
      },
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
export async function funnelHistory(area: string, scope: ManagerScope) {
  const scoped = opportunityScopeWhere(scope);
  const [events, closed] = await Promise.all([
    prisma.opportunityStageEvent.findMany({
      where: { opportunity: { area, deletedAt: null, ...scoped } },
      select: { opportunityId: true, toStage: true, at: true },
    }),
    prisma.opportunity.findMany({
      where: { area, deletedAt: null, closedAt: { not: null }, ...scoped },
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

/**
 * Atribui a oportunidade (7/12/2026), numa transação: troca o responsável, cancela a atividade do
 * responsável anterior (com o motivo, que fica no histórico dela) e abre a do novo.
 */
export async function assignOpportunity(params: {
  id: string;
  ownerId: string | null;
  queue: string | null;
  item: WorkItemDraft;
  comment: string;
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    await closeWorkItemByKey(tx, {
      dedupeKey: params.item.dedupeKey,
      status: 'CANCELED',
      comment: params.comment,
      actorId: params.by,
      now: params.now,
    });
    await tx.opportunity.update({
      where: { id: params.id },
      data: { ownerId: params.ownerId, ownerAreaSlug: params.queue },
    });
    await openWorkItem(tx, params.item, params.by, params.now);
  });
}

export async function updateOpportunity(id: string, data: Prisma.OpportunityUncheckedUpdateInput) {
  await prisma.opportunity.update({ where: { id }, data });
}

/** A atividade do checklist, no que a tarefa dela em Atividades precisa. */
export interface ReopenedActivity {
  id: string;
  title: string;
  phase: string;
  stage: string;
  ownerId: string;
  dueDate: string;
}

/**
 * O que a mudança de etapa faz com o fundo em estruturação da oportunidade: `enter` cria o fundo
 * (com o checklist) ou, se ele já existiu, o retoma com as tarefas das atividades que têm
 * responsável e prazo; `leave` o encerra e cancela as tarefas abertas.
 */
export type StructuringPlan =
  | {
      kind: 'enter';
      data: Omit<
        Prisma.StructuringFundUncheckedCreateInput,
        'id' | 'activities' | 'opportunityId' | 'status'
      >;
      activities: Omit<Prisma.StructuringActivityCreateManyInput, 'structuringFundId' | 'status'>[];
      reopenTasks: (
        structuring: { id: string; name: string; area: string; fundId: string | null },
        activities: ReopenedActivity[],
      ) => WorkItemDraft[];
    }
  | { kind: 'leave'; status: 'concluido' | 'cancelado'; comment: string };

/** Muda a etapa e grava o histórico (e o fundo em estruturação, se for o caso), numa transação. */
export async function moveOpportunity(params: {
  id: string;
  from: string;
  to: string;
  closedAt: Date | null;
  lostReason: string | null;
  note: string | null;
  structuring?: StructuringPlan;
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    if (params.structuring?.kind === 'enter') {
      const plan = params.structuring;
      const existing = await tx.structuringFund.findFirst({
        where: { opportunityId: params.id },
        orderBy: { createdAt: 'desc' },
        include: { activities: { where: { status: 'pendente' } } },
      });
      if (!existing) {
        const created = await tx.structuringFund.create({
          data: { ...plan.data, opportunityId: params.id, status: 'em_andamento' },
          select: { id: true },
        });
        await tx.structuringActivity.createMany({
          data: plan.activities.map((a) => ({
            ...a,
            structuringFundId: created.id,
            status: 'pendente',
          })),
        });
      } else if (existing.status !== 'em_andamento') {
        await tx.structuringFund.update({
          where: { id: existing.id },
          data: { status: 'em_andamento', closedAt: null },
        });
        const withTask = existing.activities.flatMap((a) =>
          a.ownerId && a.dueDate
            ? [
                {
                  id: a.id,
                  title: a.title,
                  phase: a.phase,
                  stage: a.stage,
                  ownerId: a.ownerId,
                  dueDate: iso(a.dueDate) as string,
                },
              ]
            : [],
        );
        const structuring = {
          id: existing.id,
          name: existing.name,
          area: existing.area,
          fundId: existing.fundId,
        };
        for (const draft of plan.reopenTasks(structuring, withTask)) {
          await openWorkItem(tx, draft, params.by, params.now);
        }
      }
    }
    if (params.structuring?.kind === 'leave') {
      const plan = params.structuring;
      const open = await tx.structuringFund.findMany({
        where: { opportunityId: params.id, status: 'em_andamento' },
        select: { id: true },
      });
      for (const fund of open) {
        await tx.structuringFund.update({
          where: { id: fund.id },
          data: { status: plan.status, closedAt: params.now },
        });
        await closeWorkItems(tx, {
          origin: STRUCTURING_ORIGIN,
          subjectId: fund.id,
          status: 'CANCELED',
          comment: plan.comment,
          actorId: params.by,
          now: params.now,
        });
      }
    }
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

/**
 * Exclui a oportunidade duplicada ou lançada por engano. Exclusão lógica, numa transação: ela sai
 * das listas e do funil; a atividade dela na fila, o fundo em estruturação ainda em andamento
 * (com as tarefas das atividades) e os pedidos de aprovação de etapa abertos são cancelados, com o
 * motivo. Documentos, viabilidades, aprovações e histórico ficam guardados.
 */
export async function deleteOpportunity(params: {
  id: string;
  reason: string;
  by: string | null;
  now: Date;
}) {
  const comment = `Oportunidade excluída: ${params.reason}`;
  await prisma.$transaction(async (tx) => {
    await tx.opportunity.update({
      where: { id: params.id },
      data: { deletedAt: params.now, deletedBy: params.by, deleteReason: params.reason },
    });
    await closeWorkItems(tx, {
      origin: OPPORTUNITY_ORIGIN,
      subjectId: params.id,
      status: 'CANCELED',
      comment,
      actorId: params.by,
      now: params.now,
    });
    const open = await tx.structuringFund.findMany({
      where: { opportunityId: params.id, status: 'em_andamento' },
      select: { id: true },
    });
    for (const fund of open) {
      await tx.structuringFund.update({
        where: { id: fund.id },
        data: { status: 'cancelado', closedAt: params.now },
      });
      await closeWorkItems(tx, {
        origin: STRUCTURING_ORIGIN,
        subjectId: fund.id,
        status: 'CANCELED',
        comment,
        actorId: params.by,
        now: params.now,
      });
    }
    await tx.approvalRequest.updateMany({
      where: { kind: STAGE_APPROVAL_KIND, subjectId: params.id, status: 'pendente' },
      data: {
        status: 'cancelado',
        decidedBy: params.by,
        decidedAt: params.now,
        decisionNote: comment,
        openKey: null,
      },
    });
  });
}

/* ------------------------------ aprovações e checklist da etapa ------------------------------ */

export async function createApproval(data: Prisma.OpportunityApprovalUncheckedCreateInput) {
  const row = await prisma.opportunityApproval.create({ data, select: { id: true } });
  return row.id;
}

/** Os pedidos de aprovação de etapa ainda abertos desta oportunidade (aguardando o designado). */
export async function pendingStageRequests(opportunityId: string) {
  const rows = await prisma.approvalRequest.findMany({
    where: { kind: STAGE_APPROVAL_KIND, subjectId: opportunityId, status: 'pendente' },
    select: { id: true, assignedTo: true, requestedAt: true, payload: true },
    orderBy: { requestedAt: 'asc' },
  });
  return rows.flatMap((r) => {
    const payload = r.payload as { etapa?: string; aprovacao?: string };
    return payload.etapa && payload.aprovacao
      ? [
          {
            id: r.id,
            assignedTo: r.assignedTo,
            requestedAt: r.requestedAt,
            stage: payload.etapa,
            approvalKey: payload.aprovacao,
          },
        ]
      : [];
  });
}

export async function findApproval(id: string) {
  return prisma.opportunityApproval.findUnique({ where: { id } });
}

export async function revokeApproval(id: string, by: string | null, reason: string, now: Date) {
  await prisma.opportunityApproval.update({
    where: { id },
    data: { revokedAt: now, revokedBy: by, revokeReason: reason },
  });
}

/** Marca (acrescenta o registro) ou desmarca (encerra o vigente) o item do checklist da etapa. */
export async function setChecklistItem(params: {
  opportunityId: string;
  stage: string;
  itemKey: string;
  done: boolean;
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    const current = await tx.opportunityChecklistItem.findFirst({
      where: {
        opportunityId: params.opportunityId,
        stage: params.stage,
        itemKey: params.itemKey,
        undoneAt: null,
      },
    });
    if (params.done && !current) {
      await tx.opportunityChecklistItem.create({
        data: {
          opportunityId: params.opportunityId,
          stage: params.stage,
          itemKey: params.itemKey,
          doneBy: params.by,
          doneAt: params.now,
        },
      });
    }
    if (!params.done && current) {
      await tx.opportunityChecklistItem.update({
        where: { id: current.id },
        data: { undoneAt: params.now, undoneBy: params.by },
      });
    }
  });
}
/* -------------------------------------- estruturação -------------------------------------- */

/** O fundo em estruturação some junto com a oportunidade excluída; o sem oportunidade segue. */
const notDeletedOpportunity = {
  OR: [{ opportunityId: null }, { opportunity: { is: { deletedAt: null } } }],
} satisfies Prisma.StructuringFundWhereInput;

export async function listStructuring(area: string, scope: ManagerScope) {
  return prisma.structuringFund.findMany({
    where: { area, AND: [notDeletedOpportunity, structuringScopeWhere(scope)] },
    orderBy: { createdAt: 'desc' },
    include: {
      activities: { select: { phaseOrder: true, phase: true, status: true, dueDate: true } },
      opportunity: { select: { stage: true } },
    },
  });
}

export async function findStructuring(id: string) {
  return prisma.structuringFund.findFirst({
    where: { id, ...notDeletedOpportunity },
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

/** Grava a mudança do fundo em estruturação (o fundo do Cadastro, o montante-alvo, o responsável). */
export async function saveStructuring(
  id: string,
  data: Prisma.StructuringFundUncheckedUpdateInput,
) {
  await prisma.structuringFund.update({ where: { id }, data });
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

export async function listOperational(area: string, scope: ManagerScope) {
  return prisma.operationalFund.findMany({
    where: { area, unmarkedAt: null, ...operationalScopeWhere(scope) },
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

export async function listTargets(scope: ManagerScope) {
  return prisma.captureTarget.findMany({
    where: { endedAt: null, ...targetScopeWhere(scope) },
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

/** A relação do cadastro de Relações com Investidores que o negócio do funil de investidores liga. */
export async function partyExists(id: string) {
  return (await prisma.irParty.count({ where: { id, deletedAt: null } })) > 0;
}

export const toNumber = dec;
export const toDay = iso;
