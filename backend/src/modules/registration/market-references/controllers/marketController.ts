import type { RequestHandler } from 'express';

import { dayInSaoPaulo } from '@shared/domain/calendar';
import { metric } from '@shared/domain/metrics';

import type { HistoryQuery, OverviewQuery } from '../schemas/marketSchemas';
import { marketService } from '../services/marketService';
import { FOCUS_UNITS, MARKET_ENGINE_VERSION } from '../utils/catalog';

const curveOut = (curve: Awaited<ReturnType<typeof marketService.overview>>['curve']) =>
  curve
    ? {
        data: curve.date,
        vertices: curve.points.map((p) => ({
          dias_uteis: p.businessDays,
          anos: Math.round((p.businessDays / 252) * 100) / 100,
          prefixada: p.prefixed,
          real: p.real,
          implicita: p.implied,
        })),
      }
    : null;

/** Dashboard Geral › Mercado: o que o mercado fez e espera, numa data. */
export const getOverview: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as OverviewQuery;
    const date = query.data ?? dayInSaoPaulo(new Date());
    const o = await marketService.overview(date);
    res.json({
      mercado: {
        data: o.date,
        versao: MARKET_ENGINE_VERSION,
        series: o.summaries.map(({ series: s, at, stale }) => ({
          codigo: s.code,
          nome: s.name,
          tipo: s.kind,
          categoria: s.category,
          unidade: s.unit,
          fonte: `BCB SGS ${s.providerCode}`,
          ultimo: at.last ? { data: at.last.date, valor: at.last.value } : null,
          anterior: at.previous ? { data: at.previous.date, valor: at.previous.value } : null,
          anualizada: at.annualized,
          variacao: at.change,
          em_pontos: at.inPoints,
          doze_meses: at.twelveMonths,
          no_ano: at.yearToDate,
          atrasada: stale,
        })),
        focus: o.focus.map((f) => ({
          indicador: f.indicator,
          unidade: FOCUS_UNITS[f.indicator as keyof typeof FOCUS_UNITS] ?? '',
          pesquisa: f.surveyDate,
          pesquisa_anterior: f.previousSurveyDate,
          anos: f.years.map((y) => ({ ano: y.year, mediana: y.median, anterior: y.previous })),
        })),
        curva: curveOut(o.curve),
        juro_real_esperado: o.expectedReal
          ? {
              valor: o.expectedReal.real,
              selic_meta: o.expectedReal.selic,
              ipca_esperado: o.expectedReal.inflation,
              pesquisa: o.expectedReal.surveyDate,
            }
          : null,
        metricas: MARKET_METRICS.map((id) => {
          const m = metric(id);
          return { id: m.id, nome: m.name, definicao: m.definition, selo: m.seal };
        }),
        coletas: o.collections.map((c) => ({
          id: c.id,
          gatilho: c.trigger,
          iniciada_em: c.startedAt.toISOString(),
          terminada_em: c.finishedAt?.toISOString() ?? null,
          resultados: c.results,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/** As métricas do catálogo que a aba Mercado mostra (ADR 0008). */
const MARKET_METRICS = [
  'taxa_diaria_anualizada',
  'acumulado_indice',
  'focus_mediana',
  'curva_ettj',
  'juro_real_esperado',
  'juro_real_realizado',
  'variacao_mensal_indice',
];

const points = (list: { data: string; valor: number }[]) =>
  list.map((p) => ({ data: p.data, valor: p.valor }));

/**
 * Dashboard Geral › Mercado: as séries de juros e de inflação para os gráficos, numa janela de
 * meses até a data, com as projeções do Focus de fim de ano.
 */
export const getHistory: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as HistoryQuery;
    const date = query.data ?? dayInSaoPaulo(new Date());
    const h = await marketService.history(date, query.meses);
    res.json({
      historico: {
        data: h.date,
        meses: h.months,
        pesquisa_focus: h.surveyDate,
        juros: {
          selic_meta: points(h.rates.selicTarget),
          cdi_12m: points(h.rates.cdi12m),
          selic_focus: points(h.rates.selicFocus),
        },
        inflacao: {
          ipca_12m: points(h.inflation.ipca12m),
          igpm_12m: points(h.inflation.igpm12m),
          incc_12m: points(h.inflation.incc12m),
          ipca_focus: points(h.inflation.ipcaFocus),
          igpm_focus: points(h.inflation.igpmFocus),
        },
        juro_real: {
          esperado: points(h.realRate.expected),
          realizado: points(h.realRate.realized),
        },
        cambio: {
          dolar: points(h.fx.usd),
          euro: points(h.fx.eur),
          dolar_focus: points(h.fx.usdFocus),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Dashboard Geral › Mercado › quadro mensal: a variação de cada mês do CDI, INCC, IPCA e IGP-M, e
 * o acumulado de cada ano.
 */
export const getMonthly: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as OverviewQuery;
    const date = query.data ?? dayInSaoPaulo(new Date());
    const m = await marketService.monthly(date);
    res.json({
      mensal: {
        data: m.date,
        indices: m.indices.map((index) => ({
          codigo: index.code,
          nome: index.label,
          meses: index.months.map((v) => ({
            mes: v.month,
            valor: v.value,
            parcial: v.partial,
            ate: v.lastDate,
          })),
          anos: index.years.map((y) => ({
            ano: y.year,
            valor: y.value,
            meses: y.months,
            parcial: y.partial,
          })),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/** Coleta agora (botão "Coletar agora"). */
export const postCollection: RequestHandler = async (req, res, next) => {
  try {
    const r = await marketService.collect('manual', req.auth?.userId ?? null);
    res.status(201).json({ coleta: { id: r.id, resultados: r.results } });
  } catch (error) {
    next(error);
  }
};
