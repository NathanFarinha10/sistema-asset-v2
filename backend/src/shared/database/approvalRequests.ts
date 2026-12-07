import type { Prisma } from '@prisma/client';

import { AppError } from '@shared/errors';

import { prisma } from './prisma';

/**
 * Abertura de pedido de aprovação (`approval_requests`) por quem é dono do dado: o livro pede o
 * estorno aqui, e o módulo de Aprovações decide. Promovido a `shared/` porque um módulo não
 * importa o outro.
 */

const toJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;

export interface ApprovalDraft {
  kind: string;
  subjectType: string;
  subjectId: string;
  subjectLabel: string;
  fundId: string | null;
  payload: Record<string, unknown>;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string;
  requestedBy: string;
  /** Direciona o pedido a uma pessoa: só ela decide e só a lista dela o mostra. */
  assignedTo?: string | null;
  /** Um pedido aberto por chave: o segundo pedido igual é recusado. */
  openKey: string;
}

export async function openApprovalRequest(draft: ApprovalDraft): Promise<string> {
  const existing = await prisma.approvalRequest.findUnique({ where: { openKey: draft.openKey } });
  if (existing) {
    throw new AppError('Já há um pedido aguardando aprovação para isto.', 409, {
      code: 'PEDIDO_JA_ABERTO',
      details: { pedido_id: existing.id },
    });
  }
  const created = await prisma.approvalRequest.create({
    data: {
      kind: draft.kind,
      subjectType: draft.subjectType,
      subjectId: draft.subjectId,
      subjectLabel: draft.subjectLabel,
      fundId: draft.fundId,
      payload: toJson(draft.payload),
      before: draft.before ? toJson(draft.before) : undefined,
      after: draft.after ? toJson(draft.after) : undefined,
      reason: draft.reason,
      requestedBy: draft.requestedBy,
      assignedTo: draft.assignedTo ?? null,
      openKey: draft.openKey,
    },
    select: { id: true },
  });
  return created.id;
}

/** As chaves com pedido pendente de um tipo (para a tela dona marcar "aguardando aprovação"). */
export async function pendingApprovalKeys(kind: string): Promise<Map<string, string>> {
  const rows = await prisma.approvalRequest.findMany({
    where: { kind, status: 'pendente', openKey: { not: null } },
    select: { id: true, openKey: true },
  });
  return new Map(rows.map((r) => [r.openKey as string, r.id]));
}
