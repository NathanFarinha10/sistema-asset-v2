import {
  approvalExecutor,
  decideApproval,
  type ApprovalAction,
  type ApprovalStatus,
} from '@shared/domain/approvals';
import { fundIdsInScope, managerCnpjOfFund } from '@shared/database/managerScope';
import { hasCapability } from '@shared/domain/capabilities';
import {
  managerInScope,
  OUT_OF_SCOPE_MESSAGE,
  type ManagerScope,
} from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/approvalRepository';

/**
 * Atividades › Aprovações (pacote atividades): o segundo olho. O módulo dono do dado abre o
 * pedido; aqui outra pessoa aprova, devolve ou quem pediu cancela. Aprovar executa o pedido
 * pelo executor do tipo, que confere as regras de novo.
 */

export const APPROVAL_VIEWS = ['pendentes', 'meus', 'decididos'] as const;
export type ApprovalView = (typeof APPROVAL_VIEWS)[number];

export interface Actor {
  userId: string | null;
  permissions: readonly string[];
  /** As gestoras que a pessoa enxerga (`attachManagerScope`). */
  scope: ManagerScope;
}

const closedAs: Record<ApprovalAction, Exclude<ApprovalStatus, 'pendente'>> = {
  aprovar: 'aprovado',
  devolver: 'devolvido',
  cancelar: 'cancelado',
};

export const approvalService = {
  async list(view: ApprovalView, actor: Actor) {
    const allowed = await fundIdsInScope(actor.scope);
    const fundIds = allowed === null ? null : [...allowed];
    const rows = await repository.list(
      view === 'pendentes'
        ? { statuses: ['pendente'], visibleTo: actor.userId ?? '', fundIds }
        : view === 'meus'
          ? {
              statuses: ['pendente', 'aprovado', 'devolvido', 'cancelado'],
              requestedBy: actor.userId ?? '',
              fundIds,
            }
          : {
              statuses: ['aprovado', 'devolvido', 'cancelado'],
              visibleTo: actor.userId ?? '',
              fundIds,
            },
    );
    const [people, funds, pending] = await Promise.all([
      repository.userNames(rows.flatMap((r) => [r.requestedBy, r.decidedBy, r.assignedTo])),
      repository.fundNames(rows.map((r) => r.fundId)),
      repository.countPending(actor.userId ?? '', fundIds),
    ]);
    return { rows, people, funds, pending };
  },

  /** O que quem está olhando pode fazer com o pedido (a tela só mostra o botão que vale). */
  allowed(
    request: { kind: string; status: string; requestedBy: string; assignedTo?: string | null },
    actor: Actor,
  ) {
    const executor = approvalExecutor(request.kind);
    const who = {
      userId: actor.userId ?? '',
      capable: executor
        ? hasCapability(actor.permissions, executor.capability, actor.userId)
        : false,
    };
    const can = (action: ApprovalAction) => decideApproval(request, action, who, 'x').ok;
    const refusal = decideApproval(request, 'aprovar', who, null);
    return {
      approve: can('aprovar'),
      return: can('devolver'),
      cancel: can('cancelar'),
      why: request.status === 'pendente' && !refusal.ok ? refusal.message : null,
    };
  },

  async decide(
    id: string,
    action: ApprovalAction,
    note: string | null,
    actor: Actor,
    now = new Date(),
  ) {
    if (!actor.userId) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const request = await repository.find(id);
    if (!request) throw new AppError('Pedido não encontrado.', 404, { code: 'NAO_ENCONTRADO' });
    // O pedido de um fundo é decidido por quem é da gestora do fundo.
    if (request.fundId && !managerInScope(actor.scope, await managerCnpjOfFund(request.fundId))) {
      throw new AppError(OUT_OF_SCOPE_MESSAGE, 403, { code: 'FORA_DA_GESTORA' });
    }
    const executor = approvalExecutor(request.kind);
    if (!executor) {
      throw new AppError('Este tipo de pedido não tem quem o execute.', 500, {
        code: 'TIPO_SEM_EXECUTOR',
      });
    }
    const decision = decideApproval(
      request,
      action,
      {
        userId: actor.userId,
        capable: hasCapability(actor.permissions, executor.capability, actor.userId),
      },
      note,
    );
    if (!decision.ok) {
      throw new AppError(decision.message, decision.code === 'PEDIDO_FECHADO' ? 409 : 403, {
        code: decision.code,
      });
    }
    const closed = await repository.close({
      id,
      status: closedAs[action],
      by: actor.userId,
      note,
      now,
    });
    if (!closed) {
      throw new AppError('O pedido não está mais pendente.', 409, { code: 'PEDIDO_FECHADO' });
    }
    if (action !== 'aprovar') return { status: closedAs[action], result: null };
    try {
      const result = await executor.execute({
        subjectId: request.subjectId,
        payload: request.payload,
        reason: request.reason,
        requestedBy: request.requestedBy,
        approvedBy: actor.userId,
      });
      await repository.saveResult(id, result);
      return { status: 'aprovado' as const, result };
    } catch (error) {
      // O que foi pedido não pôde ser aplicado (o livro mudou, por exemplo): o pedido volta a
      // pendente, para ser devolvido ou cancelado com o motivo à vista.
      await repository.reopen(id, request.openKey);
      throw error;
    }
  },
};
