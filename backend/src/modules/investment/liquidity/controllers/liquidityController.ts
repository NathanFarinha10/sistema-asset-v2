import type { RequestHandler } from 'express';

import type { ManagerScope } from '@shared/domain/managerScope';
import { metric } from '@shared/domain/metrics';

import type { EndProfileBody, PolicyBody, ProfileBody, RunBody } from '../schemas/liquiditySchemas';
import { liquidityService } from '../services/liquidityService';
import {
  CONVERSION_RULE_LABELS,
  CONVERSION_RULES,
  DEFAULT_PARTICIPATION_PCT,
  HORIZON_DAYS,
  LIQUIDITY_METHOD_VERSION,
  STEPS,
  STRESS_REDEMPTION_PCT,
} from '../utils/policy';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const day = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

/** Sem o middleware `attachManagerScope`, o escopo é vazio: não enxerga gestora nenhuma. */
const scopeOf = (req: Parameters<RequestHandler>[0]): ManagerScope =>
  req.managerScope ?? { userId: req.auth?.userId ?? '', all: false, managerCnpjs: [] };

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
export const getOverview: RequestHandler = async (req, res, next) => {
  try {
    const rows = await liquidityService.overview(scopeOf(req));
    res.json({
      liquidez: {
        versao: LIQUIDITY_METHOD_VERSION,
        horizonte_dias: HORIZON_DAYS,
        degraus: STEPS,
        stress_pct: STRESS_REDEMPTION_PCT,
        regras: CONVERSION_RULES.map((id) => ({ id, nome: CONVERSION_RULE_LABELS[id] })),
        participacao_padrao_pct: DEFAULT_PARTICIPATION_PCT,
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
    const r = await liquidityService.runAll(b.data ?? null, actor(req), {
      scope: scopeOf(req),
      ...(b.fundo_id ? { fundIds: [b.fundo_id] } : {}),
      ...(b.participacao_pct === undefined ? {} : { participationPct: b.participacao_pct }),
    });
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
        politicas: d.policies,
      },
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

export const listProfiles: RequestHandler = async (req, res, next) => {
  try {
    const r = await liquidityService.profiles(scopeOf(req));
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
