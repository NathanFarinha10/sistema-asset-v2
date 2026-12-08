import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import { closeWorkItemByKey, openWorkItem, type WorkItemDraft } from '@shared/database/workQueue';

import { DONE_COLUMN, LOST_STAGE, WON_STAGE } from '../utils/relationRules';

/**
 * Relações com Investidores: o cadastro, os contatos, as interações, as tarefas e o histórico de
 * etapas. Lê usuários e pessoas direto das tabelas, sem importar os outros módulos.
 */

/** A origem do item de Atividades que entrega a tarefa de captação à pessoa responsável. */
export const RELATION_ORIGIN = 'relacionamento';
export const taskQueueKey = (taskId: string) => `ri:tarefa:${taskId}`;

const OPEN_COLUMNS = ['inicio', 'entrar_em_contato', 'agendar_reuniao', 'follow_up'];

export interface PartyFilters {
  stage?: string;
  status?: 'aberto' | 'ganho' | 'perdido';
  playerType?: string;
  institution?: string;
  area?: string;
  classification?: string;
  ownerId?: string;
}

function partyWhere(filters: PartyFilters): Prisma.IrPartyWhereInput {
  const status =
    filters.status === 'ganho'
      ? { stage: WON_STAGE }
      : filters.status === 'perdido'
        ? { stage: LOST_STAGE }
        : filters.status === 'aberto'
          ? { stage: { notIn: [WON_STAGE, LOST_STAGE] } }
          : {};
  return {
    ...status,
    ...(filters.stage ? { stage: filters.stage } : {}),
    ...(filters.playerType ? { playerType: filters.playerType } : {}),
    ...(filters.institution ? { institutionTypes: { has: filters.institution } } : {}),
    ...(filters.area ? { areas: { has: filters.area } } : {}),
    ...(filters.classification ? { classification: filters.classification } : {}),
    ...(filters.ownerId ? { ownerId: filters.ownerId } : {}),
  };
}

/** A lista do cadastro e da prospecção: contatos vigentes, última interação e próxima tarefa. */
export async function listParties(filters: PartyFilters) {
  return prisma.irParty.findMany({
    where: partyWhere(filters),
    orderBy: [{ updatedAt: 'desc' }],
    include: {
      contacts: { where: { endedAt: null }, select: { id: true } },
      interactions: { orderBy: { occurredAt: 'desc' }, take: 1, select: { occurredAt: true } },
      tasks: {
        where: { column: { in: OPEN_COLUMNS } },
        orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }],
        select: { dueDate: true },
      },
    },
  });
}

/** O que o motor do painel lê: todas as relações, as tarefas e as interações do último ano. */
export async function engineInputs(since: Date) {
  const [parties, tasks, interactions] = await Promise.all([
    prisma.irParty.findMany({
      select: {
        id: true,
        name: true,
        ownerId: true,
        stage: true,
        playerType: true,
        institutionTypes: true,
        areas: true,
        classification: true,
        estimatedTicket: true,
        createdAt: true,
        closedAt: true,
        interactions: { orderBy: { occurredAt: 'desc' }, take: 1, select: { occurredAt: true } },
      },
    }),
    prisma.irTask.findMany({
      where: { OR: [{ column: { in: OPEN_COLUMNS } }, { doneAt: { gte: since } }] },
      select: { id: true, column: true, dueDate: true, doneAt: true },
    }),
    prisma.irInteraction.findMany({
      where: { occurredAt: { gte: since } },
      select: { occurredAt: true },
    }),
  ]);
  return { parties, tasks, interactions };
}

export async function findParty(id: string) {
  return prisma.irParty.findUnique({
    where: { id },
    include: {
      contacts: { orderBy: [{ endedAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }] },
      interactions: { orderBy: { occurredAt: 'desc' } },
      tasks: { orderBy: [{ createdAt: 'desc' }] },
      stageEvents: { orderBy: { at: 'desc' } },
      opportunities: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          stage: true,
          expectedAmount: true,
          probabilityPct: true,
          expectedCloseDate: true,
        },
      },
    },
  });
}

export async function createParty(
  data: Omit<Prisma.IrPartyUncheckedCreateInput, 'id' | 'stage'>,
  stage: string,
) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.irParty.create({ data: { ...data, stage }, select: { id: true } });
    await tx.irPartyStageEvent.create({
      data: { partyId: row.id, fromStage: null, toStage: stage, by: data.createdBy ?? null },
    });
    return row.id;
  });
}

export async function updateParty(id: string, data: Prisma.IrPartyUncheckedUpdateInput) {
  await prisma.irParty.update({ where: { id }, data });
}

/** Muda a etapa e grava o histórico, numa transação. */
export async function moveParty(params: {
  id: string;
  from: string;
  to: string;
  closedAt: Date | null;
  lostReason: string | null;
  note: string | null;
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.irParty.update({
      where: { id: params.id },
      data: { stage: params.to, closedAt: params.closedAt, lostReason: params.lostReason },
    });
    await tx.irPartyStageEvent.create({
      data: {
        partyId: params.id,
        fromStage: params.from,
        toStage: params.to,
        note: params.note,
        by: params.by,
        at: params.now,
      },
    });
  });
}

/* ------------------------------------------- contatos ------------------------------------------ */

export async function findContact(id: string) {
  return prisma.irContact.findUnique({ where: { id } });
}

/** O contato principal é um só por relação: marcar um desmarca o anterior, numa transação. */
export async function createContact(data: Prisma.IrContactUncheckedCreateInput) {
  return prisma.$transaction(async (tx) => {
    if (data.isPrimary) {
      await tx.irContact.updateMany({
        where: { partyId: data.partyId, endedAt: null },
        data: { isPrimary: false },
      });
    }
    const row = await tx.irContact.create({ data, select: { id: true } });
    return row.id;
  });
}

export async function updateContact(
  id: string,
  partyId: string,
  data: Prisma.IrContactUncheckedUpdateInput,
) {
  await prisma.$transaction(async (tx) => {
    if (data.isPrimary === true) {
      await tx.irContact.updateMany({
        where: { partyId, endedAt: null, id: { not: id } },
        data: { isPrimary: false },
      });
    }
    await tx.irContact.update({ where: { id }, data });
  });
}

export async function endContact(id: string, by: string | null, now: Date) {
  await prisma.irContact.update({
    where: { id },
    data: { endedAt: now, endedBy: by, isPrimary: false },
  });
}

export async function createInteraction(data: Prisma.IrInteractionUncheckedCreateInput) {
  const row = await prisma.irInteraction.create({ data, select: { id: true } });
  return row.id;
}

/* -------------------------------------------- tarefas ------------------------------------------ */

export interface TaskFilters {
  assigneeId?: string;
  partyId?: string;
  /** Inclui as concluídas e canceladas. */
  includeClosed?: boolean;
  doneSince?: Date;
}

export async function listTasks(filters: TaskFilters) {
  return prisma.irTask.findMany({
    where: {
      ...(filters.assigneeId ? { assigneeId: filters.assigneeId } : {}),
      ...(filters.partyId ? { partyId: filters.partyId } : {}),
      ...(filters.includeClosed
        ? {}
        : {
            OR: [
              { column: { in: OPEN_COLUMNS } },
              ...(filters.doneSince
                ? [{ column: DONE_COLUMN, doneAt: { gte: filters.doneSince } }]
                : []),
            ],
          }),
    },
    orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
    include: {
      party: { select: { id: true, name: true } },
      contact: { select: { id: true, name: true } },
    },
  });
}

export async function findTask(id: string) {
  return prisma.irTask.findUnique({
    where: { id },
    include: { party: { select: { id: true, name: true } } },
  });
}

/** Cria a tarefa e o item de Atividades da pessoa responsável, numa transação. */
export async function createTask(
  data: Prisma.IrTaskUncheckedCreateInput,
  item: (id: string) => WorkItemDraft,
  by: string | null,
  now: Date,
) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.irTask.create({ data, select: { id: true } });
    await openWorkItem(tx, item(row.id), by, now);
    return row.id;
  });
}

/**
 * Altera a tarefa e leva o item de Atividades junto. Se o responsável muda, o item do anterior é
 * cancelado (com o motivo) e abre-se o do novo; senão, título, prazo e prioridade são atualizados
 * no mesmo item.
 */
export async function updateTask(params: {
  id: string;
  data: Prisma.IrTaskUncheckedUpdateInput;
  item: WorkItemDraft;
  assigneeChanged: boolean;
  comment: string;
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.irTask.update({ where: { id: params.id }, data: params.data });
    if (params.assigneeChanged) {
      await closeWorkItemByKey(tx, {
        dedupeKey: params.item.dedupeKey,
        status: 'CANCELED',
        comment: params.comment,
        actorId: params.by,
        now: params.now,
      });
      await openWorkItem(tx, params.item, params.by, params.now);
      return;
    }
    await tx.queueItem.updateMany({
      where: { openDedupeKey: params.item.dedupeKey },
      data: {
        title: params.item.title,
        description: params.item.description,
        priority: params.item.priority,
        dueDate: params.item.dueDate ? new Date(`${params.item.dueDate}T00:00:00.000Z`) : null,
      },
    });
  });
}

/** Muda a coluna; concluir ou cancelar fecha o item de Atividades junto. */
export async function moveTask(params: {
  id: string;
  to: string;
  doneAt: Date | null;
  closeItem: 'RESOLVED' | 'CANCELED' | null;
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.irTask.update({
      where: { id: params.id },
      data: { column: params.to, doneAt: params.doneAt },
    });
    if (params.closeItem) {
      await closeWorkItemByKey(tx, {
        dedupeKey: taskQueueKey(params.id),
        status: params.closeItem,
        comment: params.to === DONE_COLUMN ? 'Tarefa concluída.' : 'Tarefa cancelada.',
        actorId: params.by,
        now: params.now,
      });
    }
  });
}

/* ---------------------------------------- referências ------------------------------------------ */

export async function personExists(id: string) {
  return (await prisma.person.count({ where: { id } })) > 0;
}

export async function userExists(id: string) {
  return (await prisma.user.count({ where: { id, status: { name: 'ACTIVE' } } })) > 0;
}

export async function activeUsers() {
  return prisma.user.findMany({
    where: { status: { name: 'ACTIVE' } },
    orderBy: { name: 'asc' },
    select: { id: true, name: true },
  });
}

export async function userNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const rows = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((u) => [u.id, u.name]));
}

export async function personNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const rows = await prisma.personVersion.findMany({
    where: { personId: { in: ids }, knownTo: null, validTo: null },
    select: { personId: true, name: true },
  });
  return new Map(rows.map((p) => [p.personId, p.name]));
}

/** Pessoas do Cadastro mestre pelo nome ou documento, para ligar a relação a uma delas. */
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
    orderBy: { name: 'asc' },
    take: 12,
    select: { personId: true, name: true, person: { select: { document: true } } },
  });
}

/** Relações pelo nome, para escolher a do negócio. */
export async function searchParties(term: string) {
  return prisma.irParty.findMany({
    where: { name: { contains: term, mode: 'insensitive' } },
    orderBy: { name: 'asc' },
    take: 12,
    select: { id: true, name: true, playerType: true, document: true },
  });
}
