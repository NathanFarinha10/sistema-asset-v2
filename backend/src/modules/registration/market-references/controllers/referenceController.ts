import type { RequestHandler } from 'express';

import { dayInSaoPaulo } from '@shared/domain/calendar';

import type {
  CalendarQuery,
  CorrectionBody,
  CreateSeriesBody,
  HolidayBody,
  PointsQuery,
} from '../schemas/referenceSchemas';
import { referenceService } from '../services/referenceService';
import { FOCUS_UNITS } from '../utils/catalog';
import { CALENDARS, DAY_COUNTS } from '../utils/references';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;

/** Cadastro › Índices, curvas e calendários: as réguas com que o sistema calcula. */
export const getReferences: RequestHandler = async (_req, res, next) => {
  try {
    const o = await referenceService.overview();
    res.json({
      referencias: {
        data: o.today,
        series: o.rows.map(({ series: s, coverage, last, corrections, pending, stale }) => ({
          id: s.id,
          codigo: s.code,
          nome: s.name,
          tipo: s.kind,
          categoria: s.category,
          unidade: s.unit,
          fonte: 'BCB SGS',
          numero_sgs: s.providerCode,
          origem: s.createdBy ? 'manual' : 'catalogo',
          ativa: s.active,
          encerrada_em: s.endedAt?.toISOString() ?? null,
          pontos: coverage.points,
          primeiro: coverage.first,
          ultimo: last
            ? { data: last.date, valor: last.value, corrigido: !!last.correction }
            : null,
          correcoes: corrections,
          pedidos_pendentes: pending,
          atrasada: stale,
        })),
        curva: {
          fonte: 'ETTJ da ANBIMA',
          dias: o.curve.days,
          primeira: o.curve.first,
          ultima: o.curve.last,
          vertices: o.curve.vertices,
          coletada_em: o.curve.collectedAt?.toISOString() ?? null,
        },
        focus: o.focus.map((f) => ({
          indicador: f.indicator,
          unidade: FOCUS_UNITS[f.indicator as keyof typeof FOCUS_UNITS] ?? '',
          linhas: f.rows,
          primeira: f.first,
          ultima: f.last,
        })),
        convencoes: DAY_COUNTS.map((c) => ({
          id: c.id,
          nome: c.name,
          regra: c.rule,
          onde: c.usedIn,
          em_uso: c.inUse,
        })),
        ultima_coleta: o.collection
          ? {
              iniciada_em: o.collection.startedAt.toISOString(),
              terminada_em: o.collection.finishedAt?.toISOString() ?? null,
              gatilho: o.collection.trigger,
            }
          : null,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getPoints: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as PointsQuery;
    const p = await referenceService.points(req.params.id, query.limite);
    res.json({
      serie: {
        id: p.series.id,
        codigo: p.series.code,
        nome: p.series.name,
        unidade: p.series.unit,
      },
      pontos: p.rows.map((r) => ({
        data: r.date,
        valor: r.value,
        da_fonte: r.original,
        correcao: r.correction
          ? {
              motivo: r.correction.reason,
              valor_anterior: r.correction.previous,
              pedida_por: p.people.get(r.correction.requestedBy) ?? null,
              aprovada_por: p.people.get(r.correction.approvedBy) ?? null,
              em: r.correction.appliedAt.toISOString(),
            }
          : null,
      })),
      aguardando_aprovacao: p.waiting.map((w) => ({ data: w.date, pedido_id: w.requestId })),
    });
  } catch (error) {
    next(error);
  }
};

export const postSeries: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as CreateSeriesBody;
    const r = await referenceService.createSeries(
      {
        code: b.codigo,
        name: b.nome,
        kind: b.tipo,
        providerCode: b.numero_sgs,
        unit: b.unidade,
        category: b.categoria,
      },
      actor(req),
    );
    res.status(201).json({ id: r.id, pontos: r.points, ultimo_dia: r.lastDate });
  } catch (error) {
    next(error);
  }
};

export const postEndSeries: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await referenceService.endSeries(req.params.id, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const postCorrection: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as CorrectionBody;
    const r = await referenceService.requestCorrection(
      req.params.id,
      { date: b.data, value: b.valor, reason: b.motivo },
      actor(req),
    );
    res.status(202).json({ pedido_id: r.requestId });
  } catch (error) {
    next(error);
  }
};

export const getCalendar: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as CalendarQuery;
    const year = query.ano ?? Number(dayInSaoPaulo(new Date()).slice(0, 4));
    const c = await referenceService.calendar(year);
    const launched = new Map(c.launched.map((h) => [h.id, h]));
    res.json({
      calendario: {
        ano: c.year,
        dias_uteis: c.businessDays,
        pracas: CALENDARS.map((p) => ({ id: p.id, nome: p.name, uso: p.use, conta: p.counts })),
        feriados: c.rows.map((r) => {
          const h = r.id ? launched.get(r.id) : undefined;
          return {
            id: r.id,
            data: r.date,
            nome: r.name,
            praca: r.calendar,
            origem: r.origin,
            fim_de_semana: r.weekend,
            lancado_por: h?.createdBy ? (c.people.get(h.createdBy) ?? null) : null,
            lancado_em: h?.createdAt.toISOString() ?? null,
          };
        }),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const postHoliday: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as HolidayBody;
    const id = await referenceService.addHoliday(
      { calendar: b.praca, date: b.data, name: b.nome },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postWithdrawHoliday: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await referenceService.withdrawHoliday(req.params.id, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
