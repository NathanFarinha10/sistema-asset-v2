import type { RequestHandler } from 'express';

import { areaLabel, WORK_AREAS } from '@shared/domain/areas';

import { getManagerScope } from '../../../../api/middlewares';
import type {
  CloseBody,
  CreateRequestBody,
  ListQuery,
  TriageBody,
} from '../schemas/requestSchemas';
import { requestService } from '../services/requestService';
import {
  isOpenRequest,
  REQUEST_CHANNELS,
  REQUEST_CHANNEL_LABELS,
  REQUEST_STATUS_LABELS,
  REQUESTER_KINDS,
  REQUESTER_KIND_LABELS,
  type RequestChannel,
  type RequesterKind,
  type RequestStatus,
} from '../utils/requestRules';

const day = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);
const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;

const TASK_STATUS: Record<string, string> = {
  OPEN: 'na fila',
  IN_PROGRESS: 'em andamento',
  WAITING: 'aguardando',
  RESOLVED: 'resolvida',
  CANCELED: 'cancelada',
};

/** As listas da tela (tipos de solicitante, canais, áreas). */
export const getOptions: RequestHandler = async (req, res, next) => {
  try {
    const funds = await requestService.funds(await getManagerScope(req));
    res.json({
      fundos: funds.map((f) => ({ id: f.fundId, nome: f.name })),
      solicitantes: REQUESTER_KINDS.map((k) => ({ codigo: k, nome: REQUESTER_KIND_LABELS[k] })),
      canais: REQUEST_CHANNELS.map((c) => ({ codigo: c, nome: REQUEST_CHANNEL_LABELS[c] })),
      areas: WORK_AREAS.map((a) => ({ area: a.slug, nome: areaLabel(a.slug) })),
    });
  } catch (error) {
    next(error);
  }
};

export const listRequests: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ListQuery;
    const { rows, funds, items, people, today } = await requestService.list(
      query.visao,
      await getManagerScope(req),
    );
    res.json({
      hoje: today,
      solicitacoes: rows.map((r) => {
        const item = r.queueItemId ? items.get(r.queueItemId) : null;
        const due = day(r.dueDate);
        return {
          id: r.id,
          titulo: r.title,
          descricao: r.description,
          solicitante_tipo: r.requesterKind,
          solicitante_tipo_nome:
            REQUESTER_KIND_LABELS[r.requesterKind as RequesterKind] ?? r.requesterKind,
          solicitante_nome: r.requesterName,
          canal: r.channel,
          canal_nome: REQUEST_CHANNEL_LABELS[r.channel as RequestChannel] ?? r.channel,
          fundo_id: r.fundId,
          fundo_nome: r.fundId ? (funds.get(r.fundId) ?? null) : null,
          recebida_em: day(r.receivedOn),
          prazo: due,
          atrasada: isOpenRequest(r.status) && due !== null && due < today,
          situacao: r.status,
          situacao_nome: REQUEST_STATUS_LABELS[r.status as RequestStatus] ?? r.status,
          area: r.areaSlug,
          area_nome: r.areaSlug ? areaLabel(r.areaSlug) : null,
          tarefa: r.queueItemId
            ? {
                id: r.queueItemId,
                situacao: item ? (TASK_STATUS[item.status] ?? item.status) : null,
                fechada: item ? item.status === 'RESOLVED' || item.status === 'CANCELED' : false,
                responsavel: item?.assignee ?? null,
              }
            : null,
          resposta: r.closeNote,
          registrada_por: r.createdBy ? (people.get(r.createdBy) ?? null) : null,
          registrada_em: r.createdAt.toISOString(),
          encerrada_por: r.closedBy ? (people.get(r.closedBy) ?? null) : null,
          encerrada_em: r.closedAt?.toISOString() ?? null,
        };
      }),
    });
  } catch (error) {
    next(error);
  }
};

export const postRequest: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as CreateRequestBody;
    const created = await requestService.create(
      {
        title: b.titulo,
        description: b.descricao,
        requesterKind: b.solicitante_tipo,
        requesterName: b.solicitante_nome,
        channel: b.canal,
        fundId: b.fundo_id,
        receivedOn: b.recebida_em,
        dueDate: b.prazo,
      },
      actor(req),
      await getManagerScope(req),
    );
    res.status(201).json({ id: created.id });
  } catch (error) {
    next(error);
  }
};

export const postTriage: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as TriageBody;
    const scope = await getManagerScope(req);
    await requestService.triage(String(req.params.id), b.area, b.prazo, scope);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const postConvert: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as { pessoa_id: string | null };
    const itemId = await requestService.convert(
      String(req.params.id),
      b.pessoa_id,
      actor(req),
      await getManagerScope(req),
    );
    res.status(201).json({ tarefa_id: itemId });
  } catch (error) {
    next(error);
  }
};

export const postClose: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as CloseBody;
    await requestService.close(
      String(req.params.id),
      b.situacao,
      b.resposta,
      actor(req),
      await getManagerScope(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
