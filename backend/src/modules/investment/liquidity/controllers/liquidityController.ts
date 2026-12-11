import type { RequestHandler } from 'express';

import { metric } from '@shared/domain/metrics';

import type {
  CancelBody,
  EndProfileBody,
  ListRedemptionsQuery,
  PolicyBody,
  ProfileBody,
  RedemptionBody,
  RunBody,
  SettleBody,
  SuggestQuery,
} from '../schemas/liquiditySchemas';
import { liquidityService } from '../services/liquidityService';
import {
  CONVERSION_RULE_LABELS,
  CONVERSION_RULES,
  HORIZON_DAYS,
  LIQUIDITY_METHOD_VERSION,
  REDEMPTION_KIND_LABELS,
  REDEMPTION_KINDS,
  REDEMPTION_STATUS_LABELS,
  REDEMPTION_STATUSES,
  STEPS,
  STRESS_REDEMPTION_PCT,
} from '../utils/policy';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const day = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

const terms = (fund: {
  condominium: string | null;
  redemptionQuotaDays: number | null;
  redemptionSettlementDays: number | null;
  termsDayCount: string | null;
}) => ({
  condominio: fund.condominium,
  prazo_cotizacao: fund.redemptionQuotaDays,
  prazo_liquidacao: fund.redemptionSettlementDays,
  contagem_de_dias: fund.termsDayCount,
});

/** Os fundos com a última execução, e os catálogos da tela. */
export const getOverview: RequestHandler = async (_req, res, next) => {
  try {
    const rows = await liquidityService.overview();
    res.json({
      liquidez: {
        versao: LIQUIDITY_METHOD_VERSION,
        horizonte_dias: HORIZON_DAYS,
        degraus: STEPS,
        stress_pct: STRESS_REDEMPTION_PCT,
        regras: CONVERSION_RULES.map((id) => ({ id, nome: CONVERSION_RULE_LABELS[id] })),
        tipos_de_resgate: REDEMPTION_KINDS.map((id) => ({ id, nome: REDEMPTION_KIND_LABELS[id] })),
        situacoes_de_resgate: REDEMPTION_STATUSES.map((id) => ({
          id,
          nome: REDEMPTION_STATUS_LABELS[id],
        })),
        metricas: ['caixa_de_hoje', 'liquidavel_ate', 'cobertura_de_resgate'].map((id) => {
          const m = metric(id);
          return { id: m.id, nome: m.name, definicao: m.definition, selo: m.seal };
        }),
        fundos: rows.map(({ fund, run, missing, queued }) => ({
          fundo_id: fund.fundId,
          fundo: fund.fundName,
          classes: fund.classes.map((c) => ({ id: c.classId, nome: c.className })),
          ...terms(fund),
          falta_no_cadastro: missing,
          resgates_previstos: queued,
          ultima_execucao: run
            ? {
                id: run.id,
                data: day(run.date),
                data_da_carteira: day(run.baseDate),
                em: run.runAt.toISOString(),
                pl: Number(run.netAssets),
                sob_pressao: run.underPressure,
                resultado: run.result,
              }
            : null,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const postRun: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as RunBody;
    const r = await liquidityService.runAll(
      b.data ?? null,
      actor(req),
      b.fundo_id ? { fundIds: [b.fundo_id] } : {},
    );
    res.status(201).json({
      data: r.date,
      avaliados: r.evaluated,
      sem_carteira: r.withoutPortfolio,
      sob_pressao: r.underPressure,
      pendencias_de_cadastro: r.pendencies,
    });
  } catch (error) {
    next(error);
  }
};

export const getFund: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const d = await liquidityService.fund(req.params.id);
    res.json({
      fundo: {
        fundo_id: d.fund.fundId,
        fundo: d.fund.fundName,
        classes: d.fund.classes.map((c) => ({ id: c.classId, nome: c.className })),
        ...terms(d.fund),
        falta_no_cadastro: d.missing,
        ultima_execucao: d.run
          ? {
              id: d.run.id,
              data: day(d.run.date),
              data_da_carteira: day(d.run.baseDate),
              em: d.run.runAt.toISOString(),
              pl: Number(d.run.netAssets),
              sob_pressao: d.run.underPressure,
              parametros: d.run.inputs,
              resultado: d.run.result,
            }
          : null,
        resgates: d.redemptions,
        proximos_30_dias: d.upcoming,
        politicas: d.policies,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getSuggestion: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const q = req.query as unknown as SuggestQuery;
    const r = await liquidityService.suggest(req.params.id, q.pedido, q.cotas ?? null);
    res.json({
      datas: r.dates
        ? { data_de_cotizacao: r.dates.quotationDate, data_de_liquidacao: r.dates.settlementDate }
        : null,
      contagem_de_dias: r.dayCount,
      falta_no_cadastro: r.missing,
      valor_estimado: r.estimate,
    });
  } catch (error) {
    next(error);
  }
};

export const postRedemption: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as RedemptionBody;
    const id = await liquidityService.createRedemption(
      {
        fundId: b.fundo_id,
        classId: b.classe_id,
        personRoleId: b.papel_id,
        kind: b.tipo,
        clientName: b.cliente,
        pcoCode: b.codigo_pco,
        requestDate: b.data_do_pedido,
        quotationDate: b.data_de_cotizacao,
        settlementDate: b.data_de_liquidacao,
        quotaCount: b.cotas,
        isTotal: b.resgate_total,
        amount: b.valor,
        note: b.observacao,
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postSettle: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as SettleBody;
    await liquidityService.closeRedemption(req.params.id, 'liquidado', b.nota, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const postCancel: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as CancelBody;
    await liquidityService.closeRedemption(req.params.id, 'cancelado', b.motivo, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const listRedemptions: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as ListRedemptionsQuery;
    if (!q.fundo_id) {
      res.json({ resgates: [] });
      return;
    }
    const d = await liquidityService.fund(q.fundo_id);
    res.json({
      resgates: q.situacao ? d.redemptions.filter((r) => r.situacao === q.situacao) : d.redemptions,
    });
  } catch (error) {
    next(error);
  }
};

export const postPolicy: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as PolicyBody;
    const id = await liquidityService.setPolicy(
      {
        fundId: b.fundo_id,
        minCashPct: b.caixa_minimo_pct,
        cashOverride: b.caixa_manual,
        considerPlan: b.considerar_plano,
        note: b.nota,
        validFrom: b.vigencia_desde,
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const listProfiles: RequestHandler = async (_req, res, next) => {
  try {
    const r = await liquidityService.profiles();
    res.json({ perfis: r.profiles, cotas_nas_carteiras: r.candidates });
  } catch (error) {
    next(error);
  }
};

export const postProfile: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as ProfileBody;
    const id = await liquidityService.createProfile(
      {
        instrumentId: b.instrumento_id,
        dailyVolume: b.giro_diario,
        redemptionDays: b.prazo_de_resgate,
        note: b.nota,
        validFrom: b.vigencia_desde,
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postEndProfile: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as EndProfileBody;
    await liquidityService.endProfile(req.params.id, b.ate, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
