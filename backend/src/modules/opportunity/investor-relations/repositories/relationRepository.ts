import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

import {
  LOST_STAGE,
  WON_STAGE,
  type Registry,
  type RelationshipStatus,
} from '../utils/relationRules';

/**
 * Relações com Investidores: os dois cadastros (Investidores e Parceiros), o funil de prospecção,
 * os contatos, as interações e o histórico de etapas. Lê usuários e pessoas direto das tabelas,
 * sem importar os outros módulos. A tabela de tarefas (ir_tasks) ficou guardada, sem uso: a aba
 * Tarefas foi retirada e nada de negócio se apaga.
 */

export interface PartyFilters {
  stage?: string;
  status?: 'aberto' | 'ganho' | 'perdido';
  playerType?: string;
  institution?: string;
  area?: string;
  classification?: string;
  ownerId?: string;
  /** Só quem tem etapa no funil. */
  funnelOnly?: boolean;
  /** Só quem já está no cadastro, no dos investidores ou no dos parceiros. */
  registry?: Registry;
  relationshipStatus?: RelationshipStatus;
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
    deletedAt: null,
    ...status,
    ...(filters.stage ? { stage: filters.stage } : {}),
    ...(filters.playerType ? { playerType: filters.playerType } : {}),
    ...(filters.institution ? { institutionTypes: { has: filters.institution } } : {}),
    ...(filters.area ? { areas: { has: filters.area } } : {}),
    ...(filters.classification ? { classification: filters.classification } : {}),
    ...(filters.ownerId ? { ownerId: filters.ownerId } : {}),
    ...(filters.funnelOnly && !filters.stage && !filters.status ? { stage: { not: null } } : {}),
    ...(filters.registry ? { registeredAt: { not: null } } : {}),
    ...(filters.registry === 'investidores' ? { playerType: 'investidor' } : {}),
    ...(filters.registry === 'parceiros' ? { playerType: { not: 'investidor' } } : {}),
    ...(filters.relationshipStatus ? { relationshipStatus: filters.relationshipStatus } : {}),
  };
}

/** A lista dos cadastros e do funil: contatos vigentes e a última interação. */
export async function listParties(filters: PartyFilters) {
  return prisma.irParty.findMany({
    where: partyWhere(filters),
    orderBy: [{ updatedAt: 'desc' }],
    include: {
      contacts: { where: { endedAt: null }, select: { id: true } },
      interactions: { orderBy: { occurredAt: 'desc' }, take: 1, select: { occurredAt: true } },
    },
  });
}

/** O que o motor do painel lê: todas as relações e as interações do último ano. */
export async function engineInputs(since: Date) {
  const [parties, interactions] = await Promise.all([
    prisma.irParty.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        ownerId: true,
        stage: true,
        playerType: true,
        institutionTypes: true,
        areas: true,
        classification: true,
        createdAt: true,
        closedAt: true,
        registeredAt: true,
        relationshipStatus: true,
        interactions: { orderBy: { occurredAt: 'desc' }, take: 1, select: { occurredAt: true } },
      },
    }),
    prisma.irInteraction.findMany({
      where: { occurredAt: { gte: since }, party: { deletedAt: null } },
      select: { occurredAt: true },
    }),
  ]);
  return { parties, interactions };
}

export async function findParty(id: string) {
  return prisma.irParty.findFirst({
    where: { id, deletedAt: null },
    include: {
      contacts: { orderBy: [{ endedAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }] },
      interactions: { orderBy: { occurredAt: 'desc' } },
      stageEvents: { orderBy: { at: 'desc' } },
    },
  });
}

export async function createParty(
  data: Omit<Prisma.IrPartyUncheckedCreateInput, 'id' | 'stage'>,
  stage: string | null,
) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.irParty.create({ data: { ...data, stage }, select: { id: true } });
    if (stage) {
      await tx.irPartyStageEvent.create({
        data: { partyId: row.id, fromStage: null, toStage: stage, by: data.createdBy ?? null },
      });
    }
    return row.id;
  });
}

export async function updateParty(id: string, data: Prisma.IrPartyUncheckedUpdateInput) {
  await prisma.irParty.update({ where: { id }, data });
}

/**
 * Muda a etapa e grava o histórico, numa transação. Fechar leva a relação ao cadastro, como ativa.
 */
export async function moveParty(params: {
  id: string;
  from: string | null;
  to: string;
  closedAt: Date | null;
  lostReason: string | null;
  registers: boolean;
  note: string | null;
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.irParty.update({
      where: { id: params.id },
      data: {
        stage: params.to,
        closedAt: params.closedAt,
        lostReason: params.lostReason,
        ...(params.registers
          ? { registeredAt: params.now, relationshipStatus: 'ativo', inactiveReason: null }
          : {}),
      },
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

/** Ativa ou inativa a relação já cadastrada; inativar guarda o motivo. */
export async function setRelationshipStatus(
  id: string,
  status: RelationshipStatus,
  inactiveReason: string | null,
) {
  await prisma.irParty.update({
    where: { id },
    data: { relationshipStatus: status, inactiveReason },
  });
}

/**
 * Exclui a relação (cadastro duplicado ou lançado por engano). Exclusão lógica: a linha, os
 * contatos e as interações ficam guardados; a relação só sai das telas, das contagens e do painel.
 */
export async function deleteParty(id: string, by: string | null, reason: string, now: Date) {
  await prisma.irParty.update({
    where: { id },
    data: { deletedAt: now, deletedBy: by, deleteReason: reason },
  });
}

/* ------------------------------------------- contatos ------------------------------------------ */

export async function findContact(id: string) {
  return prisma.irContact.findFirst({ where: { id, party: { deletedAt: null } } });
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
    where: { name: { contains: term, mode: 'insensitive' }, deletedAt: null },
    orderBy: { name: 'asc' },
    take: 12,
    select: { id: true, name: true, playerType: true, document: true },
  });
}
