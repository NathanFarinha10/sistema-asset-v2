import type { RequestHandler } from 'express';

import { RULE_SOURCE_LABELS, isTemplate } from '@shared/domain/complianceRules';
import type { RedemptionCoverage } from '@shared/domain/liquidity/liquidity';

import { getManagerScope } from '../../../../api/middlewares';
import type {
  ContextQuery,
  CreateScenarioBody,
  RunBody,
  ScenariosQuery,
  UpdateScenarioBody,
} from '../schemas/simulatorSchemas';
import { simulatorService } from '../services/simulatorService';
import { pretradeResult } from '../utils/pipeline';
import { SIMULATOR_ENGINE_VERSION } from '../utils/simulator';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const round = (value: number, digits = 2) => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

const VERDICT = { positivo: 'enquadrada', ressalvas: 'com_alertas', negativo: 'desenquadrada' };

/** A cobertura como a tela lê: coberta ou insuficiente; nula quando não foi avaliada. */
const coverageOut = (c: RedemptionCoverage) => ({
  situacao: c.ok === false ? 'insuficiente' : 'coberta',
  exigido: round(c.required),
  liquidavel: round(c.available),
  razao: c.ratio === null ? null : round(c.ratio, 4),
});

export const getContext: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as ContextQuery;
    const scope = await getManagerScope(req);
    const c = await simulatorService.context(q.classe_id, q.data ?? null, new Date(), scope);
    res.json({
      contexto: {
        fundo_id: c.info.fundId,
        fundo: c.info.fundName,
        classe_id: c.info.classId,
        classe: c.info.className,
        base: c.base
          ? {
              carteira_id: c.base.id,
              data: c.base.date,
              pl: c.base.netAssets,
              fonte: c.base.source,
            }
          : null,
        base_da_regra: c.basis,
        perfil: c.profile,
        ativos_da_carteira: c.held.map((h) => ({
          instrumento_id: h.id,
          nome: h.name,
          segmento: h.segment,
          valor: round(h.value),
        })),
        instrumentos: c.instruments.map((i) => ({
          id: i.id,
          nome: i.name,
          categoria: i.category,
          segmento: i.segment,
        })),
        segmentos: c.segments.map((s) => ({ id: s.id, nome: s.name })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const postRun: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as RunBody;
    const scope = await getManagerScope(req);
    const r = await simulatorService.run(
      b.classe_id,
      b.data,
      b.operacoes,
      b.fluxos,
      new Date(),
      scope,
    );
    const { before, after } = r.simulation;
    const beforeByRule = new Map(before.checks.map((c) => [`${c.id}|${c.target ?? ''}`, c]));
    const newKeys = new Set(r.simulation.newBreaches.map((c) => `${c.id}|${c.target ?? ''}`));
    const curedKeys = new Set(r.simulation.curedBreaches.map((c) => `${c.id}|${c.target ?? ''}`));
    const evaluated = after.coverage.status === 'avaliada';
    res.json({
      simulacao: {
        versao: SIMULATOR_ENGINE_VERSION,
        base: {
          classe_id: b.classe_id,
          carteira_id: r.base.id,
          data: r.base.date,
          pl: r.base.netAssets,
        },
        base_da_regra: r.basis,
        perfil: r.profile,
        pl_antes: round(before.complianceNetAssets),
        pl_depois: round(after.complianceNetAssets),
        impacto_no_caixa: round(r.simulation.netCashImpact),
        veredito: {
          situacao: VERDICT[pretradeResult(r.simulation.counts)],
          bloqueantes: r.simulation.counts.blocking,
          alertas: r.simulation.counts.warnings,
        },
        metricas: [
          {
            rotulo: 'Caixa',
            unidade: 'pp',
            antes: before.metrics.cashPct,
            depois: after.metrics.cashPct,
          },
          {
            rotulo: 'Maior emissor',
            unidade: 'pp',
            antes: before.metrics.largestIssuerPct,
            depois: after.metrics.largestIssuerPct,
          },
          {
            rotulo: 'Top 5 emissores',
            unidade: 'pp',
            antes: before.metrics.top5Pct,
            depois: after.metrics.top5Pct,
          },
          {
            rotulo: 'Carrego médio',
            unidade: '%',
            antes: before.metrics.carryPct,
            depois: after.metrics.carryPct,
          },
          {
            rotulo: 'Prazo médio',
            unidade: 'anos',
            antes: before.metrics.durationYears,
            depois: after.metrics.durationYears,
          },
        ].map((m) => ({ ...m, antes: round(m.antes, 4), depois: round(m.depois, 4) })),
        enquadramento: after.checks.map((c) => {
          const key = `${c.id}|${c.target ?? ''}`;
          const prior = beforeByRule.get(key);
          return {
            regra_id: c.id,
            nome: c.name,
            fonte: c.source,
            fonte_nome: RULE_SOURCE_LABELS[c.source],
            modelo: isTemplate(c),
            severidade: c.severity,
            direcao: c.direction,
            limite: c.limitPct,
            antes: prior ? round(prior.actual, 4) : null,
            depois: round(c.actual, 4),
            ok_antes: prior ? prior.ok : null,
            ok_depois: c.ok,
            novo_rompimento: newKeys.has(key),
            curada: curedKeys.has(key),
          };
        }),
        liquidez: {
          curva: after.curve.map((p, i) => ({
            prazo_dias: p.days,
            pct_antes: round(before.curve[i]?.pct ?? 0, 4),
            pct_depois: round(p.pct, 4),
          })),
          cobertura: evaluated
            ? { antes: coverageOut(before.coverage), depois: coverageOut(after.coverage) }
            : null,
          nota: evaluated ? null : after.coverage.note,
        },
        risco: {
          hhi_emissor:
            before.hhiIssuer === null || after.hhiIssuer === null
              ? null
              : { antes: round(before.hhiIssuer, 6), depois: round(after.hhiIssuer, 6) },
          stress: after.stress.map((s, i) => ({
            cenario_id: s.id,
            cenario: s.name,
            antes: round(before.stress[i]?.pnl ?? 0),
            depois: round(s.pnl),
            antes_pct_pl: round(before.stress[i]?.pctNetAssets ?? 0, 4),
            depois_pct_pl: round(s.pctNetAssets, 4),
          })),
          nota:
            after.stress.length === 0
              ? 'Nenhum cenário de stress vigente: cadastre em Controle › Risco.'
              : null,
        },
        alertas: r.simulation.alerts.map((a) => ({
          id: a.id,
          nivel: a.level,
          mensagem: a.message,
        })),
        avisos: [...r.warnings, ...after.warnings].map((w) => ({ tipo: w.kind, texto: w.text })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getScenarios: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as ScenariosQuery;
    const { rows, people, byClass } = await simulatorService.scenarios(
      q.classe_id ?? null,
      await getManagerScope(req),
    );
    res.json({
      cenarios: rows.map((r) => ({
        id: r.id,
        nome: r.name,
        nota: r.note,
        fundo_id: r.fundId,
        fundo: byClass.get(r.classId)?.fundName ?? null,
        classe_id: r.classId,
        classe: byClass.get(r.classId)?.className ?? null,
        operacoes: r.trades,
        fluxos: r.flows,
        criado_por: r.createdBy ? (people.get(r.createdBy) ?? null) : null,
        criado_em: r.createdAt.toISOString(),
        atualizado_por: r.updatedBy ? (people.get(r.updatedBy) ?? null) : null,
        atualizado_em: r.updatedAt?.toISOString() ?? null,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const postScenario: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as CreateScenarioBody;
    const id = await simulatorService.createScenario(
      { classId: b.classe_id, name: b.nome, note: b.nota, trades: b.operacoes, flows: b.fluxos },
      actor(req),
      await getManagerScope(req),
    );
    res.status(201).json({ cenario_id: id });
  } catch (error) {
    next(error);
  }
};

export const putScenario: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as UpdateScenarioBody;
    const id = await simulatorService.updateScenario(
      req.params.id,
      { name: b.nome, note: b.nota, trades: b.operacoes, flows: b.fluxos },
      actor(req),
      new Date(),
      await getManagerScope(req),
    );
    res.json({ cenario_id: id });
  } catch (error) {
    next(error);
  }
};

export const postArchiveScenario: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const id = await simulatorService.archiveScenario(
      req.params.id,
      actor(req),
      new Date(),
      await getManagerScope(req),
    );
    res.json({ cenario_id: id });
  } catch (error) {
    next(error);
  }
};
