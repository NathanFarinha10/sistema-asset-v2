import { assertFundsInScope, fundIdsInScope } from '@shared/database/managerScope';
import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';
import { isRichTextEmpty } from '@shared/domain/richText';

import * as opinions from '../repositories/opinionRepository';
import * as repository from '../repositories/tradingRepository';
import type { ListOpinionsQuery, NewOpinionBody } from '../schemas/opinionSchemas';
import { SIDE_LABELS, type Side } from '../types/trading.types';
import { defaultOpinionTitle } from '../utils/opinion';

const notFound = () =>
  new AppError('Parecer não encontrado.', 404, { code: 'PARECER_NAO_ENCONTRADO' });

const closed = () =>
  new AppError('O parecer já foi assinado ou cancelado e não muda mais.', 409, {
    code: 'PARECER_ENCERRADO',
  });

async function withNames(rows: opinions.OpinionRow[]) {
  const [funds, users] = await Promise.all([
    repository.fundNames([...new Set(rows.map((r) => r.fundId))]),
    repository.userNames(
      rows.flatMap((r) => [r.requestedBy ?? '', r.signedBy ?? '', r.cancelledBy ?? '']),
    ),
  ]);
  return rows.map((row) => ({ row, funds, users }));
}

/**
 * Os pareceres do gestor (15/12/2026): pedir, redigir, assinar e cancelar o pedido. A assinatura é
 * só do gestor (capacidade `assinar_parecer_gestor`, conferida na rota); aqui se confere o estado.
 */
export const opinionService = {
  async list(filter: ListOpinionsQuery, scope?: ManagerScope) {
    if (scope && filter.fundo_id) await assertFundsInScope(scope, [filter.fundo_id]);
    const allowed = scope && !filter.fundo_id ? await fundIdsInScope(scope) : null;
    const rows = await opinions.listOpinions({
      fundId: filter.fundo_id,
      fundIds: allowed ? [...allowed] : undefined,
      status: filter.situacao,
      boletaId: filter.boleta_id,
      operationId: filter.operacao_id,
    });
    return withNames(rows);
  },

  async detail(id: string, scope?: ManagerScope) {
    const row = await opinions.findOpinion(id);
    if (!row) throw notFound();
    if (scope) await assertFundsInScope(scope, [row.fundId]);
    const [one] = await withNames([row]);
    return one;
  },

  async create(body: NewOpinionBody, actorId: string | null, now: Date, scope?: ManagerScope) {
    let fundId = body.fundo_id;
    let boletaLabel: string | null = null;
    let operationLabel: string | null = null;
    if (scope && fundId) await assertFundsInScope(scope, [fundId]);

    if (body.boleta_id) {
      const boleta = await opinions.boletaOrigin(body.boleta_id);
      if (!boleta) {
        throw new AppError('Boleta não encontrada.', 404, { code: 'BOLETA_NAO_ENCONTRADA' });
      }
      if (scope) await assertFundsInScope(scope, [boleta.fundId]);
      if (fundId && fundId !== boleta.fundId) {
        throw new AppError('A boleta é de outro fundo.', 409, { code: 'FUNDO_DIVERGENTE' });
      }
      fundId = boleta.fundId;
      boletaLabel = boleta.description;
    }
    if (body.operacao_id) {
      const operation = await opinions.operationOrigin(body.operacao_id);
      if (!operation) {
        throw new AppError('Operação não encontrada.', 404, { code: 'OPERACAO_NAO_ENCONTRADA' });
      }
      if (scope) await assertFundsInScope(scope, [operation.fundId]);
      if (fundId && fundId !== operation.fundId) {
        throw new AppError('A operação é de outro fundo.', 409, { code: 'FUNDO_DIVERGENTE' });
      }
      fundId = operation.fundId;
      operationLabel = `${SIDE_LABELS[operation.side as Side]} ${operation.assetLabel}`;
    }
    if (!fundId || !(await repository.fundExists(fundId))) {
      throw new AppError('Fundo não encontrado.', 404, { code: 'FUNDO_NAO_ENCONTRADO' });
    }

    return opinions.createOpinion({
      fundId,
      title: body.titulo ?? defaultOpinionTitle({ boleta: boletaLabel, operation: operationLabel }),
      requestNote: body.observacao,
      content: null,
      boletaId: body.boleta_id,
      operationId: body.operacao_id,
      requestedBy: actorId,
      now,
    });
  },

  /** Salva o rascunho: o gestor escreve, e o texto fica até assinar. */
  async save(
    id: string,
    patch: { title?: string; content?: string | null },
    actorId: string | null,
    now: Date,
    scope?: ManagerScope,
  ) {
    const row = await opinions.findOpinion(id);
    if (!row) throw notFound();
    if (scope) await assertFundsInScope(scope, [row.fundId]);
    if (row.status !== 'solicitado') throw closed();
    if (!(await opinions.updateOpinion(id, patch, actorId, now))) throw closed();
  },

  async sign(id: string, actorId: string | null, now: Date, scope?: ManagerScope) {
    const row = await opinions.findOpinion(id);
    if (!row) throw notFound();
    if (scope) await assertFundsInScope(scope, [row.fundId]);
    if (row.status !== 'solicitado') throw closed();
    if (isRichTextEmpty(row.content)) {
      throw new AppError('Escreva o parecer antes de assinar.', 409, { code: 'PARECER_SEM_TEXTO' });
    }
    if (!(await opinions.signOpinion(id, actorId, now))) throw closed();
  },

  async cancel(
    id: string,
    reason: string,
    actorId: string | null,
    now: Date,
    scope?: ManagerScope,
  ) {
    const row = await opinions.findOpinion(id);
    if (!row) throw notFound();
    if (scope) await assertFundsInScope(scope, [row.fundId]);
    if (row.status !== 'solicitado') throw closed();
    if (!(await opinions.cancelOpinion(id, actorId, reason, now))) throw closed();
  },
};
