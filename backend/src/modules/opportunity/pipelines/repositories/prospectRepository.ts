import type { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';
import { closeWorkItemByKey, openWorkItem, type WorkItemDraft } from '@shared/database/workQueue';

/**
 * Novos Ativos: o ativo em análise, o histórico de etapas e os pareceres.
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
    where: { deletedAt: null, ...(assetClass ? { assetClass } : {}) },
    orderBy: { updatedAt: 'desc' },
    include: { opinions: { select: { stage: true } } },
  });
}

export async function findProspect(id: string) {
  return prisma.assetProspect.findFirst({
    where: { id, deletedAt: null },
    include: {
      stageEvents: { orderBy: { at: 'desc' } },
      opinions: { orderBy: { at: 'desc' } },
      documents: { select: documentSelect, orderBy: { createdAt: 'desc' } },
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

/**
 * Exclui o ativo duplicado ou lançado por engano. Exclusão lógica, numa transação: o ativo sai
 * das listas, e a atividade dele em Atividades é cancelada, com o motivo. Pareceres, documentos e
 * histórico ficam guardados.
 */
export async function deleteProspect(params: {
  id: string;
  reason: string;
  by: string | null;
  now: Date;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.assetProspect.update({
      where: { id: params.id },
      data: { deletedAt: params.now, deletedBy: params.by, deleteReason: params.reason },
    });
    await closeWorkItemByKey(tx, {
      dedupeKey: prospectQueueKey(params.id),
      status: 'CANCELED',
      comment: `Ativo excluído: ${params.reason}`,
      actorId: params.by,
      now: params.now,
    });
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

export async function userNames(ids: string[]) {
  if (ids.length === 0) return new Map<string, string>();
  const rows = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((u) => [u.id, u.name]));
}
