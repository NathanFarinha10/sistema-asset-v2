import type { RequestHandler } from 'express';

import type { ManagerScope } from '@shared/domain/managerScope';
import { metric } from '@shared/domain/metrics';

import type { EndScenarioBody, FundQuery, RunBody, ScenarioBody } from '../schemas/riskSchemas';
import { riskService } from '../services/riskService';
import {
  MAX_GAP_BUSINESS_DAYS,
  MIN_OBSERVATIONS,
  RISK_METHOD_VERSION,
  STRESS_CATEGORIES,
  STRESS_CATEGORY_LABELS,
  WINDOW_BUSINESS_DAYS,
} from '../utils/policy';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const day = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);
const round = (value: number) => Math.round(value * 100) / 100;

/** Sem o middleware `attachManagerScope`, o escopo é vazio: não enxerga gestora nenhuma. */
const scopeOf = (req: Parameters<RequestHandler>[0]): ManagerScope =>
  req.managerScope ?? { userId: req.auth?.userId ?? '', all: false, managerCnpjs: [] };

type LiquidityRun = NonNullable<Awaited<ReturnType<typeof riskService.fund>>['liquidity']>;

/** O resumo da última Liquidez, lido da execução gravada dela. */
const liquidityOut = (run: LiquidityRun | null) => {
  if (!run) return null;
  const result = run.result as {
    curva?: {
      caixa_de_hoje?: number;
      degraus?: { dias: number; pct_pl: number }[];
      iliquido?: { pct_ativos: number };
    };
    cobertura?: { situacao?: string; razao?: number | null };
  };
  return {
    data_da_carteira: day(run.baseDate),
    em: run.runAt.toISOString(),
    caixa_de_hoje: result.curva?.caixa_de_hoje ?? null,
    d30_pct_pl: result.curva?.degraus?.find((d) => d.dias === 30)?.pct_pl ?? null,
    iliquido_pct_ativos: result.curva?.iliquido?.pct_ativos ?? null,
    cobertura: result.cobertura?.situacao ?? null,
    cobertura_razao: result.cobertura?.razao ?? null,
    sob_pressao: run.underPressure,
  };
};

const runOut = (
  run: NonNullable<Awaited<ReturnType<typeof riskService.fund>>['run']>,
  withInputs: boolean,
) => ({
  id: run.id,
  data: day(run.date),
  data_da_carteira: day(run.baseDate),
  em: run.runAt.toISOString(),
  pl: Number(run.netAssets),
  ...(withInputs ? { parametros: run.inputs } : {}),
  resultado: run.result,
});

export const getOverview: RequestHandler = async (req, res, next) => {
  try {
    const { rows, house } = await riskService.overview(scopeOf(req));
    res.json({
      risco: {
        versao: RISK_METHOD_VERSION,
        janela_dias_uteis: WINDOW_BUSINESS_DAYS,
        minimo_de_observacoes: MIN_OBSERVATIONS,
        lacuna_maxima_dias_uteis: MAX_GAP_BUSINESS_DAYS,
        categorias: STRESS_CATEGORIES.map((id) => ({ id, nome: STRESS_CATEGORY_LABELS[id] })),
        metricas: [
          'volatilidade_252',
          'var_historico_95',
          'concentracao_hhi',
          'resultado_no_cenario',
        ].map((id) => {
          const m = metric(id);
          return { id: m.id, nome: m.name, definicao: m.definition, selo: m.seal };
        }),
        fundos: rows.map(({ fund, run, liquidity }) => ({
          fundo_id: fund.fundId,
          fundo: fund.fundName,
          ultima_execucao: run ? runOut(run, false) : null,
          liquidez: liquidityOut(liquidity),
        })),
        casa: house.map((h) => ({
          cenario_id: h.scenario.id,
          cenario: h.scenario.name,
          fundos: h.funds,
          resultado: round(h.pnl),
          resultado_pct_pl: h.netAssets > 0 ? Math.round((h.pnl / h.netAssets) * 1e6) / 1e4 : 0,
          por_classe_ativo: h.byAssetClass.map((d) => ({
            classe_ativo: d.assetClass,
            classe_ativo_nome: d.name,
            resultado: round(d.value),
          })),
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
    const r = await riskService.runAll(b.data ?? null, actor(req), {
      ...(b.fundo_id ? { fundIds: [b.fundo_id] } : {}),
      scope: scopeOf(req),
    });
    res.status(201).json({
      data: r.date,
      avaliados: r.evaluated,
      sem_carteira: r.withoutPortfolio,
      cenarios: r.scenarios,
    });
  } catch (error) {
    next(error);
  }
};

export const getFund: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const { data } = req.query as FundQuery;
    const d = await riskService.fund(req.params.id, data ?? null);
    res.json({
      fundo: {
        fundo_id: d.fund.fundId,
        fundo: d.fund.fundName,
        classes: d.fund.classes.map((c) => ({ id: c.classId, nome: c.className })),
        ultima_execucao: d.run ? runOut(d.run, true) : null,
        liquidez: liquidityOut(d.liquidity),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const listScenarios: RequestHandler = async (_req, res, next) => {
  try {
    const { rows, people, shocksOf } = await riskService.scenarios();
    res.json({
      cenarios: rows.map((s) => ({
        id: s.id,
        nome: s.name,
        descricao: s.description,
        choques: Object.entries(shocksOf(s)).map(([categoria, choque]) => ({
          categoria,
          categoria_nome: STRESS_CATEGORY_LABELS[categoria as keyof typeof STRESS_CATEGORY_LABELS],
          choque_pct: choque,
        })),
        dono: s.owner,
        vigencia_desde: day(s.validFrom),
        vigencia_ate: day(s.validTo),
        criado_por: s.createdBy ? (people.get(s.createdBy) ?? null) : null,
        encerrado_por: s.endedBy ? (people.get(s.endedBy) ?? null) : null,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const postScenario: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as ScenarioBody;
    const id = await riskService.createScenario(
      {
        name: b.nome,
        description: b.descricao,
        shocks: b.choques as Record<string, number>,
        owner: b.dono,
        validFrom: b.vigencia_desde,
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postEndScenario: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as EndScenarioBody;
    await riskService.endScenario(req.params.id, b.ate, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
