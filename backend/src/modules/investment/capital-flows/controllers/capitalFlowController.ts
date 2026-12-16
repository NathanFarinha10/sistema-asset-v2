import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import { capitalFlowService } from '../services/capitalFlowService';
import type { AnnulBody, CorrectBody, FlowBody } from '../schemas/capitalFlowSchemas';
import { FLOW_KIND_LABELS, isCondominium, type FlowKind } from '@shared/domain/capitalFlows';

/**
 * Captação registrada de um fundo. O contrato externo é em português `snake_case`.
 */

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;

export const getFund: RequestHandler = async (req, res, next) => {
  try {
    const { fund, flows } = await capitalFlowService.overview(req.params.fundoId as string);
    const condominium = isCondominium(fund.condominium) ? fund.condominium : null;
    res.json({
      fundo: { id: fund.id, nome: fund.name, condominio: condominium },
      // O que o fundo aceita lançar: o fechado só aporte em oferta; o aberto, aporte e resgate.
      aceita: {
        aporte: condominium !== null,
        resgate: condominium === 'aberto',
        oferta_obrigatoria: condominium === 'fechado',
      },
      classes: fund.classes.map((c) => ({ id: c.id, nome: c.name, encerrada_em: c.closedOn })),
      lancamentos: flows.map((f) => ({
        id: f.id,
        classe_id: f.classId,
        classe_nome: f.className,
        tipo: f.kind,
        tipo_rotulo: FLOW_KIND_LABELS[f.kind as FlowKind] ?? f.kind,
        canal: f.channel,
        identificacao: f.label,
        oferta: f.offering,
        data_liquidacao: f.date,
        data_solicitacao: f.requestDate,
        futuro: f.future,
        valor: f.amount,
        cotas: f.quotas,
        fonte: f.source,
        nota: f.note,
        lancado_por: f.createdBy,
        lancado_em: f.createdAt,
        anulado_em: f.annulledAt,
        motivo_da_anulacao: f.annulReason,
        corrige_id: f.replacesId,
        corrigido_por_id: f.correctedById,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const postFlow: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as FlowBody;
    const { id } = await capitalFlowService.register(
      req.params.fundoId as string,
      {
        classId: body.classe_id,
        kind: body.tipo,
        date: body.data_liquidacao,
        requestDate: body.data_solicitacao,
        amount: body.valor,
        quotas: body.cotas,
        offering: body.oferta,
        label: body.identificacao,
        note: body.nota,
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postAnnul: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as AnnulBody;
    const { id } = await capitalFlowService.annul(
      await getManagerScope(req),
      req.params.id as string,
      body.motivo,
      actor(req),
    );
    res.json({ id });
  } catch (error) {
    next(error);
  }
};

export const patchFlow: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as CorrectBody;
    const { id, replacedId, changed } = await capitalFlowService.correct(
      await getManagerScope(req),
      req.params.id as string,
      {
        classId: body.classe_id,
        date: body.data_liquidacao,
        requestDate: body.data_solicitacao,
        amount: body.valor,
        quotas: body.cotas,
        offering: body.oferta,
        label: body.identificacao,
        note: body.nota,
      },
      body.motivo,
      actor(req),
    );
    res.json({ id, substitui_id: replacedId, campos_alterados: changed });
  } catch (error) {
    next(error);
  }
};
