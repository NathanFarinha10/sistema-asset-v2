import type { RequestHandler } from 'express';

import { isRichTextEmpty } from '@shared/domain/richText';

import { getManagerScope } from '../../../../api/middlewares';
import type {
  CancelOpinionBody,
  ListOpinionsQuery,
  NewOpinionBody,
  OpinionPatchBody,
} from '../schemas/opinionSchemas';
import { opinionService } from '../services/opinionService';
import { SIDE_LABELS, type Side } from '../types/trading.types';
import { OPINION_STATUS_LABELS, type OpinionStatus } from '../utils/opinion';

const iso = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

type Named = Awaited<ReturnType<typeof opinionService.list>>[number];

const opinionOut = ({ row, funds, users }: Named, withContent: boolean) => {
  const name = (id: string | null) => (id ? (users.get(id) ?? null) : null);
  return {
    id: row.id,
    fundo_id: row.fundId,
    fundo_nome: funds.get(row.fundId) ?? row.fundId,
    titulo: row.title,
    situacao: row.status,
    situacao_nome: OPINION_STATUS_LABELS[row.status as OpinionStatus] ?? row.status,
    pedido: row.requestNote,
    tem_texto: !isRichTextEmpty(row.content),
    ...(withContent ? { conteudo: row.content } : {}),
    boleta: row.boleta
      ? {
          id: row.boleta.id,
          descricao: row.boleta.description,
          tipo: row.boleta.kind,
          data_operacao: iso(row.boleta.tradeDate),
        }
      : null,
    operacao: row.operation
      ? {
          id: row.operation.id,
          ativo: row.operation.assetLabel,
          lado_nome: SIDE_LABELS[row.operation.side as Side],
        }
      : null,
    solicitado_por: name(row.requestedBy),
    solicitado_em: row.requestedAt.toISOString(),
    atualizado_em: row.updatedAt?.toISOString() ?? null,
    assinado_por: name(row.signedBy),
    assinado_em: row.signedAt?.toISOString() ?? null,
    cancelado_por: name(row.cancelledBy),
    cancelado_em: row.cancelledAt?.toISOString() ?? null,
    motivo_cancelamento: row.cancelReason,
  };
};

export const listOpinions: RequestHandler = async (req, res, next) => {
  try {
    const rows = await opinionService.list(
      req.query as unknown as ListOpinionsQuery,
      await getManagerScope(req),
    );
    res.json({ pareceres: rows.map((r) => opinionOut(r, false)) });
  } catch (error) {
    next(error);
  }
};

export const getOpinion: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const detail = await opinionService.detail(req.params.id, await getManagerScope(req));
    res.json({ parecer: opinionOut(detail, true) });
  } catch (error) {
    next(error);
  }
};

export const createOpinion: RequestHandler = async (req, res, next) => {
  try {
    const id = await opinionService.create(
      req.body as NewOpinionBody,
      req.auth?.userId ?? null,
      new Date(),
      await getManagerScope(req),
    );
    res.status(201).json({ parecer: { id } });
  } catch (error) {
    next(error);
  }
};

export const patchOpinion: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as OpinionPatchBody;
    await opinionService.save(
      req.params.id,
      { title: body.titulo, content: body.conteudo },
      req.auth?.userId ?? null,
      new Date(),
      await getManagerScope(req),
    );
    res.json({ parecer: { id: req.params.id } });
  } catch (error) {
    next(error);
  }
};

export const signOpinion: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await opinionService.sign(
      req.params.id,
      req.auth?.userId ?? null,
      new Date(),
      await getManagerScope(req),
    );
    res.json({ parecer: { id: req.params.id, situacao: 'assinado' } });
  } catch (error) {
    next(error);
  }
};

export const cancelOpinion: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await opinionService.cancel(
      req.params.id,
      (req.body as CancelOpinionBody).motivo,
      req.auth?.userId ?? null,
      new Date(),
      await getManagerScope(req),
    );
    res.json({ parecer: { id: req.params.id, situacao: 'cancelado' } });
  } catch (error) {
    next(error);
  }
};
