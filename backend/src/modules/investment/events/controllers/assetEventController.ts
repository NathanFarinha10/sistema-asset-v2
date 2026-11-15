import type { RequestHandler } from 'express';

import type { AnnulBody } from '../schemas/quotaEventSchemas';
import type { AssetDraftBody, AssetRequestBody } from '../schemas/assetEventSchemas';
import { assetEventService } from '../services/assetEventService';
import {
  ASSET_EVENT_KIND_LABELS,
  ASSET_EVENT_KINDS,
  ASSET_EVENT_METHOD_VERSION,
  type AssetEventDraft,
  type AssetEventKind,
} from '../utils/assetEvents';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const kindName = (kind: string) => ASSET_EVENT_KIND_LABELS[kind as AssetEventKind] ?? kind;
const name = (people: ReadonlyMap<string, string>, id: string | null) =>
  id ? (people.get(id) ?? null) : null;

const draftOf = (b: AssetDraftBody): AssetEventDraft => ({
  instrumentId: b.instrumento_id,
  kind: b.tipo,
  recordDate: b.data_com,
  paymentDate: b.data_pagamento,
  perUnit: b.valor_por_unidade,
});

/** Os eventos de ativos lançados e os ativos que podem receber evento. */
export const getAssetOverview: RequestHandler = async (_req, res, next) => {
  try {
    const o = await assetEventService.overview();
    res.json({
      eventos_de_ativos: {
        versao: ASSET_EVENT_METHOD_VERSION,
        tipos: ASSET_EVENT_KINDS.map((id) => ({ id, nome: ASSET_EVENT_KIND_LABELS[id] })),
        pedidos_pendentes: o.pendingRequests,
        ativos: o.instruments.map((i) => ({ id: i.id, nome: i.name })),
        eventos: o.events.map((e) => ({
          id: e.id,
          instrumento_id: e.instrumentId,
          instrumento: e.instrumentName,
          tipo: e.kind,
          tipo_nome: kindName(e.kind),
          data_com: e.recordDate,
          data_pagamento: e.paymentDate,
          valor_por_unidade: e.perUnit,
          nota: e.note,
          livros: e.books,
          valor_lancado: e.amount,
          pedido_por: name(o.people, e.requestedBy),
          aprovado_por: name(o.people, e.approvedBy),
          registrado_em: e.createdAt.toISOString(),
          anulado_em: e.annulledAt?.toISOString() ?? null,
          anulado_por: name(o.people, e.annulledBy),
          motivo_da_anulacao: e.annulReason,
          pedido_de_anulacao_id: e.pendingAnnulmentId,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/** O evento e os lançamentos que ele fez em cada livro. */
export const getAssetEvent: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const d = await assetEventService.detail(req.params.id);
    const e = d.event;
    res.json({
      evento: {
        id: e.id,
        instrumento_id: e.instrumentId,
        instrumento: e.instrumentName,
        tipo: e.kind,
        tipo_nome: kindName(e.kind),
        data_com: e.recordDate,
        data_pagamento: e.paymentDate,
        valor_por_unidade: e.perUnit,
        nota: e.note,
        pedido_por: name(d.people, e.requestedBy),
        aprovado_por: name(d.people, e.approvedBy),
        registrado_em: e.createdAt.toISOString(),
        anulado_em: e.annulledAt?.toISOString() ?? null,
        anulado_por: name(d.people, e.annulledBy),
        motivo_da_anulacao: e.annulReason,
        pedido_de_anulacao_id: d.pendingAnnulmentId,
        lancamentos: d.entries.map((entry) => ({
          id: entry.id,
          classe_id: entry.classId,
          fundo: entry.fundName,
          classe: entry.className,
          tipo: entry.kind,
          data: entry.tradeDate,
          descricao: entry.description,
          estornado: entry.reversed,
          pernas: entry.legs.map((leg) => ({
            conta: leg.account,
            quantidade: leg.quantity,
            valor: leg.amount,
          })),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/** O que o evento lançaria em cada livro, antes de pedir. */
export const postAssetPreview: RequestHandler = async (req, res, next) => {
  try {
    const p = await assetEventService.preview(draftOf(req.body as AssetDraftBody));
    res.json({
      instrumento: p.instrumentName,
      data_ex: p.exDate,
      total: p.total,
      livros: p.books.map((b) => ({
        classe_id: b.classId,
        fundo: b.fundName,
        classe: b.className,
        quantidade: b.quantity,
        valor: b.amount,
        lancamentos: b.entries.map((entry) => ({
          tipo: entry.kind,
          data: entry.tradeDate,
          descricao: entry.description,
        })),
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const postAssetRequest: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as AssetRequestBody;
    const r = await assetEventService.request(draftOf(b), b.nota, b.motivo, actor(req));
    res.status(202).json({ pedido_id: r.requestId, livros: r.books, total: r.total });
  } catch (error) {
    next(error);
  }
};

export const postAssetAnnul: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as AnnulBody;
    const r = await assetEventService.requestAnnulment(req.params.id, b.motivo, actor(req));
    res.status(202).json({ pedido_id: r.requestId });
  } catch (error) {
    next(error);
  }
};
