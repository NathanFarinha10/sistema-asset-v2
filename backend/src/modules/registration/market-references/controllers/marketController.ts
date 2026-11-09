import type { RequestHandler } from 'express';

import { dayInSaoPaulo } from '@shared/domain/calendar';
import { metric } from '@shared/domain/metrics';

import type { OverviewQuery } from '../schemas/marketSchemas';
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

/** Dashboard Geral › Mercado: o que o mercado fez e espera, numa data (e noutra, para comparar). */
export const getOverview: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as OverviewQuery;
    const date = query.data ?? dayInSaoPaulo(new Date());
    const o = await marketService.overview(date, query.comparar ?? null);
    res.json({
      mercado: {
        data: o.date,
        comparar: o.compare,
        versao: MARKET_ENGINE_VERSION,
        series: o.summaries.map(({ series: s, at, stale, compared }) => ({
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
          comparado: compared
            ? {
                ultimo: compared.last
                  ? { data: compared.last.date, valor: compared.last.value }
                  : null,
                anualizada: compared.annualized,
                doze_meses: compared.twelveMonths,
              }
            : null,
        })),
        focus: o.focus.map((f) => ({
          indicador: f.indicator,
          unidade: FOCUS_UNITS[f.indicator as keyof typeof FOCUS_UNITS] ?? '',
          pesquisa: f.surveyDate,
          pesquisa_anterior: f.previousSurveyDate,
          anos: f.years.map((y) => ({ ano: y.year, mediana: y.median, anterior: y.previous })),
        })),
        curva: curveOut(o.curve),
        curva_comparada: curveOut(o.comparedCurve),
        metricas: ['taxa_diaria_anualizada', 'acumulado_indice', 'focus_mediana', 'curva_ettj'].map(
          (id) => {
            const m = metric(id);
            return { id: m.id, nome: m.name, definicao: m.definition, selo: m.seal };
          },
        ),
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

/** Coleta agora (botão "Coletar agora"). */
export const postCollection: RequestHandler = async (req, res, next) => {
  try {
    const r = await marketService.collect('manual', req.auth?.userId ?? null);
    res.status(201).json({ coleta: { id: r.id, resultados: r.results } });
  } catch (error) {
    next(error);
  }
};
