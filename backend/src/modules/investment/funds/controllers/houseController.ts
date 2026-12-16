import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import { asOfFromDates } from '@shared/database/bitemporal';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import { metric } from '@shared/domain/metrics';

import type { HouseQuery } from '../schemas/fundOverviewSchemas';
import { houseService, STALE_AFTER_BUSINESS_DAYS } from '../services/houseService';
import { BIG_NUMBERS_VERSION, type Bucket } from '../utils/bigNumbers';

const bucket = (b: Bucket) => ({
  chave: b.key,
  nome: b.label,
  valor: b.value,
  quantidade: b.count,
  pct: b.pct,
});

const comparison = (c: { previous: number | null; change: number | null; pct: number | null }) => ({
  aum: c.previous,
  variacao: c.change,
  variacao_pct: c.pct,
});

/** As métricas do catálogo que esta resposta mostra (ADR 0008). */
const METRICS = [
  'aum_bruto',
  'aum_variacao',
  'concentracao_aum',
  'receita_gestao_estimada',
  'captacao_liquida_estimada',
  'variacao_cota',
];

/** Dashboard Geral › Visão da gestora: os Big Numbers numa data, para a casa ou uma gestora. */
export const getHouse: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as HouseQuery;
    const now = new Date();
    const asOf = asOfFromDates(query.data ?? dayInSaoPaulo(now), query.conhecido, now);
    const h = await houseService.overview({
      date: query.data,
      knownAt: asOf.knownAt,
      manager: query.gestora,
      scope: await getManagerScope(req),
    });
    if (!h) {
      res.json({ visao: null });
      return;
    }
    res.json({
      visao: {
        data: h.asOf,
        primeira_data: h.minDate,
        ultima_data: h.maxDate,
        conhecido_em: asOf.knownAt.toISOString(),
        versao: BIG_NUMBERS_VERSION,
        gestora: h.manager,
        gestoras: h.managers.map((m) => ({
          chave: m.key,
          nome: m.label,
          cnpj: m.cnpj,
          fundos: m.fundCount,
          aum: m.aum,
          por_nome: m.byName,
        })),
        aum_bruto: h.aum,
        fundos: h.fundCount,
        classes: h.classCount,
        janela: { de: h.window.from, ate: h.window.to },
        comparacao: {
          dias_30: comparison(h.comparisons.days30),
          fim_do_ano: comparison(h.comparisons.yearEnd),
          meses_12: comparison(h.comparisons.months12),
        },
        por_gestora: h.byManager.map(bucket),
        por_tipo: h.byType.map(bucket),
        por_administrador: h.byAdministrator.map(bucket),
        receita_gestao: {
          anual: h.revenue.annual,
          aum_com_taxa: h.revenue.aumWithFee,
          aum_sem_taxa: h.revenue.aumWithoutFee,
          taxa_media_aa: h.revenue.averageFeePct,
          cobertura_pct: h.revenue.coveragePct,
        },
        captacao_mensal: h.flows.map((f) => ({
          mes: f.month,
          entradas: f.inflows,
          saidas: f.outflows,
          liquida: f.net,
        })),
        captacao_12_meses: {
          entradas: h.flowsTotal.inflows,
          saidas: h.flowsTotal.outflows,
          liquida: h.flowsTotal.net,
          // Quanto do quadro tem captação lançada: o resto é "sem registro", e não "zero".
          fundos: h.captureCoverage.funds,
          fundos_com_lancamento: h.captureCoverage.withEntries,
          fundos_abertos: h.captureCoverage.open,
          fundos_fechados: h.captureCoverage.closed,
          fundos_sem_condominio: h.captureCoverage.unclassified,
        },
        carteiras: h.classes.map((c) => ({
          fundo_id: c.fundId,
          fundo_nome: c.fundName,
          classe_id: c.classId,
          classe_nome: c.className,
          data: c.date,
          fonte: c.source,
          pl: c.netAssets,
          dias_uteis: c.businessDaysOld,
          parada: c.stale,
          gestora: c.manager?.label ?? null,
        })),
        // Um fundo por linha: as subclasses somadas, com a participação no AUM.
        fundos_no_aum: h.funds.map((f) => ({
          fundo_id: f.fundId,
          fundo_nome: f.fundName,
          gestora: f.manager?.label ?? null,
          classes: f.classCount,
          data: f.date,
          parada: f.stale,
          pl: f.netAssets,
          pct_aum: f.pct,
        })),
        concentracao: {
          maior_fundo: h.concentration.largest
            ? { nome: h.concentration.largest.name, pct: h.concentration.largest.pct }
            : null,
          tres_maiores_pct: h.concentration.topThreePct,
          fundos: h.concentration.funds,
        },
        parada_acima_de_dias_uteis: STALE_AFTER_BUSINESS_DAYS,
        maiores_variacoes: h.variations.map((v) => ({
          fundo_id: v.fundId,
          fundo_nome: v.fundName,
          classe_nome: v.className,
          de: v.from,
          ate: v.to,
          variacao: v.change,
        })),
        metricas: METRICS.map((id) => {
          const m = metric(id);
          return { id: m.id, nome: m.name, definicao: m.definition, selo: m.seal };
        }),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * A evolução do AUM bruto mês a mês (a casa ou uma gestora), no total e por gestora, e o
 * crescimento de cada gestora em 12 meses. Dado contínuo, de leitura (ADR 0008).
 */
export const getHouseEvolution: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as HouseQuery;
    const now = new Date();
    const asOf = asOfFromDates(query.data ?? dayInSaoPaulo(now), query.conhecido, now);
    const e = await houseService.evolution({
      date: query.data,
      knownAt: asOf.knownAt,
      manager: query.gestora,
      scope: await getManagerScope(req),
    });
    if (!e) {
      res.json({ evolucao: null });
      return;
    }
    res.json({
      evolucao: {
        data: e.asOf,
        gestora: e.manager,
        aum: e.aum,
        aum_12_meses_antes: e.aumPreviousYear,
        pontos: e.series.map((p) => ({
          data: p.date,
          aum: p.aum,
          por_gestora: Object.fromEntries(p.byManager),
        })),
        gestoras: e.managers.map((m) => ({
          chave: m.key,
          nome: m.label,
          aum: m.aum,
          aum_12_meses_antes: m.previous,
          variacao_12_meses_pct: m.pct,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};
