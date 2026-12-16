import type { RequestHandler } from 'express';

import { metric } from '@shared/domain/metrics';

import { getManagerScope } from '../../../../api/middlewares';
import type { StoredEvent } from '../repositories/quotaEventRepository';
import type { AnnulBody, EditBody, PreviewBody, RequestBody } from '../schemas/quotaEventSchemas';
import { quotaEventService } from '../services/quotaEventService';
import {
  QUOTA_EVENT_KIND_LABELS,
  QUOTA_EVENT_KINDS,
  QUOTA_EVENT_METHOD_VERSION,
  type QuotaEventKind,
} from '@shared/domain/quotaEvents';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;

const eventOut = (
  e: StoredEvent,
  people: ReadonlyMap<string, string>,
  pendingAnnulmentId: string | null,
) => ({
  id: e.id,
  data: e.date,
  tipo: e.kind,
  tipo_nome: QUOTA_EVENT_KIND_LABELS[e.kind as QuotaEventKind] ?? e.kind,
  valor_total: e.amount,
  valor_por_cota: e.perQuota,
  fator: e.factor,
  nota: e.note,
  origem: e.source,
  segundo_olho: e.secondEye,
  pedido_por:
    e.source === 'sistema_anterior'
      ? e.legacyAuthor
      : e.requestedBy
        ? (people.get(e.requestedBy) ?? null)
        : null,
  aprovado_por: e.approvedBy ? (people.get(e.approvedBy) ?? null) : null,
  origem_no_sistema_anterior: e.legacyOrigin,
  registrado_em: (e.legacyCreatedAt ?? e.createdAt).toISOString(),
  anulado_em: e.annulledAt?.toISOString() ?? null,
  anulado_por: e.annulledBy ? (people.get(e.annulledBy) ?? null) : null,
  motivo_da_anulacao: e.annulReason,
  pedido_de_anulacao_id: pendingAnnulmentId,
});

/** As subclasses, com os eventos de cada uma e o que eles fazem com o retorno. */
export const getOverview: RequestHandler = async (req, res, next) => {
  try {
    const rows = await quotaEventService.overview(await getManagerScope(req));
    res.json({
      eventos: {
        versao: QUOTA_EVENT_METHOD_VERSION,
        tipos: QUOTA_EVENT_KINDS.map((id) => ({ id, nome: QUOTA_EVENT_KIND_LABELS[id] })),
        metricas: ['cota_ajustada_por_eventos', 'retorno_ajustado_por_eventos'].map((id) => {
          const m = metric(id);
          return { id: m.id, nome: m.name, definicao: m.definition, selo: m.seal };
        }),
        classes: rows.map((c) => ({
          classe_id: c.classId,
          classe: c.ended ? `${c.className} (encerrada)` : c.className,
          fundo_id: c.fundId,
          fundo: c.fundName,
          carteiras: c.portfolios,
          primeira_carteira: c.first,
          ultima_carteira: c.last,
          eventos: c.events,
          sem_segundo_olho: c.withoutSecondEye,
          total_pago: Math.round(c.paid * 100) / 100,
          fora_do_ajuste: c.skipped,
          retorno_bruto: c.rawReturn,
          retorno_ajustado: c.adjustedReturn,
          candidatos: c.candidates,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/** A subclasse por inteiro: a série (cota do arquivo e ajustada), os eventos e os candidatos. */
export const getClass: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const d = await quotaEventService.classDetail(req.params.id, await getManagerScope(req));
    const adjusted = new Map(d.adjusted.series.map((p) => [p.date, p.quotaValue]));
    res.json({
      classe: {
        classe_id: d.label.classId,
        classe: d.label.ended ? `${d.label.className} (encerrada)` : d.label.className,
        fundo_id: d.label.fundId,
        fundo: d.label.fundName,
        retorno_bruto: d.rawReturn,
        retorno_ajustado: d.adjustedReturn,
        serie: d.series.map((p) => ({
          data: p.date,
          fonte: p.source,
          cota: p.quotaValue,
          cota_ajustada: adjusted.get(p.date) ?? p.quotaValue,
          cotas: p.quotaCount,
        })),
        eventos: d.events.map((e) => eventOut(e, d.people, d.pendingAnnulments.get(e.id) ?? null)),
        aplicados: d.adjusted.applied.map((a) => ({
          data_do_evento: a.eventDate,
          data_na_serie: a.date,
          tipo: a.kind,
          fator_sobre_o_passado: a.scale,
          valor_por_cota: a.perQuota,
        })),
        fora_do_ajuste: d.adjusted.skipped.map((s) => ({
          data: s.eventDate,
          tipo: s.kind,
          motivo: s.reason,
        })),
        candidatos: d.candidates.map((c) => ({
          data: c.date,
          tipo: c.kind,
          valor_total: c.amount,
          valor_por_cota: c.perQuota,
          fator: c.factor,
          variacao_da_cota: c.quotaChange,
          texto: c.text,
        })),
        pedidos_pendentes: d.pendingRequests,
      },
    });
  } catch (error) {
    next(error);
  }
};

/** Lê a lista colada: o que entraria, com o total de cada linha, e o que foi recusado. */
export const postPreview: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as PreviewBody;
    const p = await quotaEventService.preview(
      b.classe_id,
      b.tipo,
      b.texto,
      await getManagerScope(req),
    );
    res.json({
      linhas: p.lines.map((l) => ({
        data: l.date,
        valor_por_cota: l.perQuota,
        valor_total: l.check.ok ? l.check.event.amount : null,
        cotas: l.check.ok ? l.check.quantity : null,
        problema: l.check.ok ? null : l.check.message,
      })),
      erros: p.errors.map((e) => ({ linha: e.line, texto: e.text, motivo: e.reason })),
    });
  } catch (error) {
    next(error);
  }
};

export const postRequest: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as RequestBody;
    const r = await quotaEventService.request(
      b.classe_id,
      b.tipo,
      b.eventos.map((e) => ({
        date: e.data,
        amount: e.valor_total,
        perQuota: e.valor_por_cota,
        factor: e.fator,
      })),
      b.nota,
      b.motivo,
      actor(req),
      await getManagerScope(req),
    );
    res.status(202).json({ pedido_id: r.requestId, eventos: r.events });
  } catch (error) {
    next(error);
  }
};

export const putEdit: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as EditBody;
    const r = await quotaEventService.requestEdit(
      req.params.id,
      { date: b.data, amount: b.valor_total, perQuota: b.valor_por_cota, factor: b.fator },
      b.nota,
      b.motivo,
      actor(req),
      await getManagerScope(req),
    );
    res.status(202).json({ pedido_id: r.requestId });
  } catch (error) {
    next(error);
  }
};

export const postAnnul: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as AnnulBody;
    const r = await quotaEventService.requestAnnulment(
      req.params.id,
      b.motivo,
      actor(req),
      await getManagerScope(req),
    );
    res.status(202).json({ pedido_id: r.requestId });
  } catch (error) {
    next(error);
  }
};
