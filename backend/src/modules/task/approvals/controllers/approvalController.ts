import type { RequestHandler } from 'express';

import { approvalExecutor } from '@shared/domain/approvals';

import type { DecisionBody, ListQuery } from '../schemas/approvalSchemas';
import { approvalService, type Actor } from '../services/approvalService';

const actorOf = (req: Parameters<RequestHandler>[0]): Actor => ({
  userId: req.auth?.userId ?? null,
  permissions: req.auth?.permissions ?? [],
  // Sem o middleware `attachManagerScope`, o escopo é vazio: não enxerga gestora nenhuma.
  scope: req.managerScope ?? { userId: req.auth?.userId ?? '', all: false, managerCnpjs: [] },
});

/** Atividades › Aprovações: os pedidos, com o que quem olha pode fazer em cada um. */
export const listApprovals: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ListQuery;
    const actor = actorOf(req);
    const { rows, people, funds, pending } = await approvalService.list(query.visao, actor);
    res.json({
      pendentes: pending,
      pedidos: rows.map((r) => {
        const executor = approvalExecutor(r.kind);
        const allowed = approvalService.allowed(r, actor);
        return {
          id: r.id,
          tipo: r.kind,
          tipo_nome: executor?.label ?? r.kind,
          assunto: r.subjectLabel,
          assunto_tipo: r.subjectType,
          assunto_id: r.subjectId,
          onde_ver: executor?.whereToSee?.({ subjectId: r.subjectId, payload: r.payload }) ?? null,
          fundo_id: r.fundId,
          fundo_nome: r.fundId ? (funds.get(r.fundId) ?? null) : null,
          antes: r.before,
          depois: r.after,
          motivo: r.reason,
          situacao: r.status,
          pedido_por: people.get(r.requestedBy) ?? null,
          meu: r.requestedBy === actor.userId,
          designado_a: r.assignedTo ? (people.get(r.assignedTo) ?? null) : null,
          pedido_em: r.requestedAt.toISOString(),
          decidido_por: r.decidedBy ? (people.get(r.decidedBy) ?? null) : null,
          decidido_em: r.decidedAt?.toISOString() ?? null,
          observacao: r.decisionNote,
          resultado: r.result,
          pode: {
            aprovar: allowed.approve,
            devolver: allowed.return,
            cancelar: allowed.cancel,
            porque_nao: allowed.why,
          },
        };
      }),
    });
  } catch (error) {
    next(error);
  }
};

export const postDecision: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as DecisionBody;
    const r = await approvalService.decide(
      String(req.params.id),
      body.decisao,
      body.observacao,
      actorOf(req),
    );
    res.json({ situacao: r.status, resultado: r.result });
  } catch (error) {
    next(error);
  }
};
