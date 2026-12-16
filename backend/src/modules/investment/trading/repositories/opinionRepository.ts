import { Prisma } from '@prisma/client';

import { prisma } from '@shared/database/prisma';

/**
 * Leitura e escrita dos pareceres do gestor (15/12/2026). Assinado ou cancelado, o parecer não
 * muda: toda escrita confere a situação no `where`, e quem perdeu a corrida recebe `false`.
 */

const include = {
  boleta: { select: { id: true, kind: true, description: true, tradeDate: true } },
  operation: { select: { id: true, side: true, assetLabel: true } },
} satisfies Prisma.ManagerOpinionInclude;

export type OpinionRow = Prisma.ManagerOpinionGetPayload<{ include: typeof include }>;

export function listOpinions(filter: {
  fundId?: string;
  /** Os fundos que o escopo alcança (nulo ou ausente: todos). */
  fundIds?: string[];
  status?: string;
  boletaId?: string;
  operationId?: string;
}): Promise<OpinionRow[]> {
  return prisma.managerOpinion.findMany({
    where: {
      ...(filter.fundId ? { fundId: filter.fundId } : {}),
      ...(!filter.fundId && filter.fundIds ? { fundId: { in: filter.fundIds } } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.boletaId ? { boletaId: filter.boletaId } : {}),
      ...(filter.operationId ? { operationId: filter.operationId } : {}),
    },
    include,
    orderBy: { requestedAt: 'desc' },
    take: 500,
  });
}

export function findOpinion(id: string): Promise<OpinionRow | null> {
  return prisma.managerOpinion.findUnique({ where: { id }, include });
}

/** O fundo e o rótulo da boleta, para o parecer nascer no fundo certo. */
export function boletaOrigin(id: string) {
  return prisma.boleta.findUnique({
    where: { id },
    select: { id: true, fundId: true, description: true },
  });
}

/** O fundo e o rótulo da operação da esteira. */
export function operationOrigin(id: string) {
  return prisma.tradeOperation.findUnique({
    where: { id },
    select: { id: true, fundId: true, assetLabel: true, side: true },
  });
}

export async function createOpinion(data: {
  fundId: string;
  title: string;
  requestNote: string | null;
  content: string | null;
  boletaId: string | null;
  operationId: string | null;
  requestedBy: string | null;
  now: Date;
}): Promise<string> {
  const { now, ...rest } = data;
  const row = await prisma.managerOpinion.create({
    data: { ...rest, requestedAt: now },
    select: { id: true },
  });
  return row.id;
}

/** Edita o rascunho (só enquanto o parecer está `solicitado`). */
export async function updateOpinion(
  id: string,
  patch: { title?: string; content?: string | null },
  by: string | null,
  now: Date,
): Promise<boolean> {
  const result = await prisma.managerOpinion.updateMany({
    where: { id, status: 'solicitado' },
    data: {
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.content !== undefined ? { content: patch.content } : {}),
      updatedBy: by,
      updatedAt: now,
    },
  });
  return result.count === 1;
}

export async function signOpinion(id: string, by: string | null, now: Date): Promise<boolean> {
  const result = await prisma.managerOpinion.updateMany({
    where: { id, status: 'solicitado' },
    data: { status: 'assinado', signedBy: by, signedAt: now },
  });
  return result.count === 1;
}

export async function cancelOpinion(
  id: string,
  by: string | null,
  reason: string,
  now: Date,
): Promise<boolean> {
  const result = await prisma.managerOpinion.updateMany({
    where: { id, status: 'solicitado' },
    data: { status: 'cancelado', cancelledBy: by, cancelledAt: now, cancelReason: reason },
  });
  return result.count === 1;
}
