import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import { closeWorkItemByKey, openWorkItem, type WorkItemDraft } from '@shared/database/workQueue';

/**
 * Novos Ativos: o ativo em análise, o histórico de etapas e os pareceres. Lê o Cadastro
 * (instrumentos) e a esteira de Trading direto das tabelas, sem importar os outros módulos.
 */

/** A origem do item de Atividades que entrega o ativo em análise a uma pessoa ou a uma fila. */
export const PROSPECT_ORIGIN = 'oportunidade';
export const prospectQueueKey = (prospectId: string) => `ativo:fila:${prospectId}`;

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

/** Sem `assetClass`, todas as classes de ativo: o quadro único junta tudo. */
export async function listProspects(assetClass?: string) {
  return prisma.assetProspect.findMany({
    where: assetClass ? { assetClass } : {},
    orderBy: { updatedAt: 'desc' },
    include: { opinions: { select: { stage: true } } },
  });
}

export async function findProspect(id: string) {
  return prisma.assetProspect.findUnique({
    where: { id },
    include: {
      stageEvents: { orderBy: { at: 'desc' } },
      opinions: { orderBy: { at: 'desc' } },
      documents: { select: documentSelect, orderBy: { createdAt: 'desc' } },
      tradeOperation: { select: { id: true, status: true, assetLabel: true } },
    },
  });
}

export async function createProspect(
  data: Omit<Prisma.AssetProspectUncheckedCreateInput, 'id' | 'stage'>,
  stage: string,
) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.assetProspect.create({ data: { ...data, stage }, select: { id: true } });
    await tx.assetProspectStageEvent.create({
      data: { prospectId: row.id, fromStage: null, toStage: stage, by: data.createdBy ?? null },
    });
    return row.id;
  });
}

export async function updateProspect(id: string, data: Prisma.AssetProspectUncheckedUpdateInput) {
  await prisma.assetProspect.update({ where: { id }, data });
}

/**
 * Muda a etapa e grava o histórico, numa transação. Ao encerrar, o ativo deixa a fila de
 * Atividades: aprovado resolve o item; reprovado o cancela.
 */
export async function moveProspect(params: {
  id: string;
  from: string;
  to: string;
  closedAt: Date | null;
  lostReason: string | null;
  recommendation: string | null;
  /** Como fechar o item de Atividades, se o ativo se encerra. */
  closeItem: 'RESOLVED' | 'CANCELED' | null;
  note: string | null;
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.assetProspect.update({
      where: { id: params.id },
      data: {
        stage: params.to,
        closedAt: params.closedAt,
        lostReason: params.lostReason,
        // A recomendação fica; reabrir não a apaga, aprovar de novo a troca.
        ...(params.recommendation !== null ? { recommendation: params.recommendation } : {}),
      },
    });
    await tx.assetProspectStageEvent.create({
      data: {
        prospectId: params.id,
        fromStage: params.from,
        toStage: params.to,
        note: params.note,
        by: params.by,
        at: params.now,
      },
    });
    if (params.closeItem) {
      await closeWorkItemByKey(tx, {
        dedupeKey: prospectQueueKey(params.id),
        status: params.closeItem,
        comment: params.closeItem === 'RESOLVED' ? 'Ativo aprovado.' : 'Ativo reprovado.',
        actorId: params.by,
        now: params.now,
      });
    }
  });
}

export async function addOpinion(data: {
  prospectId: string;
  stage: string;
  verdict: string;
  text: string;
  by: string | null;
  at: Date;
}) {
  const row = await prisma.assetProspectOpinion.create({ data, select: { id: true } });
  return row.id;
}

/**
 * Atribui o ativo a outra pessoa ou fila, numa transação: troca o responsável, cancela a atividade
 * do responsável anterior (com o motivo, que fica no histórico dela) e abre a do novo.
 */
export async function assignProspect(params: {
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
    await tx.assetProspect.update({
      where: { id: params.id },
      data: { ownerId: params.ownerId, ownerAreaSlug: params.queue },
    });
    await openWorkItem(tx, params.item, params.by, params.now);
  });
}

/** O ativo ganhou o instrumento do Cadastro ou a operação na esteira (só se ainda não tinha). */
export async function linkInstrument(id: string, instrumentId: string) {
  const updated = await prisma.assetProspect.updateMany({
    where: { id, instrumentId: null },
    data: { instrumentId },
  });
  return updated.count > 0;
}

export async function linkOperation(id: string, operationId: string) {
  const updated = await prisma.assetProspect.updateMany({
    where: { id, tradeOperationId: null },
    data: { tradeOperationId: operationId },
  });
  return updated.count > 0;
}

/** Instrumentos do Cadastro pelo nome ou por um identificador (CETIP, ISIN, ticker). */
export async function searchInstruments(term: string) {
  const [byName, byCode] = await Promise.all([
    prisma.instrumentVersion.findMany({
      where: { knownTo: null, validTo: null, name: { contains: term, mode: 'insensitive' } },
      take: 20,
      orderBy: { name: 'asc' },
      select: { instrumentId: true, name: true, category: true },
    }),
    prisma.instrumentIdentifier.findMany({
      where: {
        knownTo: null,
        validTo: null,
        kind: { not: 'rotulo_fonte' },
        value: { contains: term.toUpperCase() },
      },
      take: 20,
      select: { instrumentId: true, value: true },
    }),
  ]);
  const extra = byCode.filter((c) => !byName.some((n) => n.instrumentId === c.instrumentId));
  const extraVersions = extra.length
    ? await prisma.instrumentVersion.findMany({
        where: {
          instrumentId: { in: extra.map((e) => e.instrumentId) },
          knownTo: null,
          validTo: null,
        },
        select: { instrumentId: true, name: true, category: true },
      })
    : [];
  return [...byName, ...extraVersions].slice(0, 20);
}

export async function instrumentName(id: string) {
  const row = await prisma.instrumentVersion.findFirst({
    where: { instrumentId: id, knownTo: null, validTo: null },
    select: { name: true },
  });
  return row?.name ?? null;
}

export async function instrumentExists(id: string) {
  return (await prisma.instrument.count({ where: { id } })) > 0;
}

export async function userNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const rows = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((u) => [u.id, u.name]));
}
