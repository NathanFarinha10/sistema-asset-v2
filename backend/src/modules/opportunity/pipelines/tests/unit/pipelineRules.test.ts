import { describe, expect, it } from 'vitest';

import {
  funnelSummary,
  PIPELINES,
  planStageChange,
  structuringActivities,
  structuringProgress,
  sumOperationalPl,
  targetCoverage,
} from '../../utils/pipelineRules';

const NOW = new Date('2026-11-16T12:00:00Z');

const investors = PIPELINES.investidores;
const funds = PIPELINES.investment_solutions;

describe('os funis', () => {
  it('Investment Solutions e Discricionários têm o mesmo funil de fundos, até a proposta aprovada', () => {
    expect(PIPELINES.discricionarios).toBe(funds);
    expect(funds.stages.map((s) => s.id)).toEqual([
      'originacao',
      'analise',
      'desenho',
      'proposta',
      'aprovada',
      'descartada',
    ]);
    expect(investors.won).toBe('ganha');
  });
});

describe('mudança de etapa', () => {
  it('a etapa de perda exige o motivo; as finais fecham; reabrir limpa', () => {
    expect(planStageChange(investors, 'proposta', 'perdida', '', NOW)).toMatchObject({
      ok: false,
      code: 'MOTIVO_OBRIGATORIO',
    });
    expect(planStageChange(investors, 'proposta', 'perdida', 'Taxa alta', NOW)).toEqual({
      ok: true,
      closedAt: NOW,
      lostReason: 'Taxa alta',
    });
    expect(planStageChange(funds, 'proposta', 'descartada', '', NOW)).toMatchObject({
      code: 'MOTIVO_OBRIGATORIO',
    });
    expect(planStageChange(funds, 'proposta', 'aprovada', null, NOW)).toEqual({
      ok: true,
      closedAt: NOW,
      lostReason: null,
    });
    expect(planStageChange(investors, 'perdida', 'reuniao', null, NOW)).toEqual({
      ok: true,
      closedAt: null,
      lostReason: null,
    });
    expect(planStageChange(investors, 'reuniao', 'reuniao', null, NOW)).toMatchObject({
      ok: false,
    });
  });

  it('etapa de outro funil é recusada', () => {
    expect(planStageChange(funds, 'originacao', 'negociacao', null, NOW)).toMatchObject({
      code: 'ETAPA_INVALIDA',
    });
  });
});

describe('funil', () => {
  it('conta e soma por etapa; o ponderado só das abertas; diz quantas estão sem valor', () => {
    const s = funnelSummary(investors, [
      { stage: 'proposta', expectedAmount: 10_000_000, probabilityPct: 50 },
      { stage: 'proposta', expectedAmount: null, probabilityPct: null },
      { stage: 'ganha', expectedAmount: 5_000_000, probabilityPct: 100 },
    ]);
    expect(s.byStage.find((b) => b.stage === 'proposta')).toEqual({
      stage: 'proposta',
      count: 2,
      amount: 10_000_000,
    });
    expect(s.openCount).toBe(2);
    expect(s.openAmount).toBe(10_000_000);
    expect(s.weightedAmount).toBe(5_000_000);
    expect(s.withoutAmount).toBe(1);
  });
});

describe('estruturação', () => {
  it('o modelo tem 6 fases, 15 etapas e 57 atividades', () => {
    const acts = structuringActivities();
    expect(acts).toHaveLength(57);
    expect(new Set(acts.map((a) => a.phaseOrder)).size).toBe(6);
    expect(new Set(acts.map((a) => `${a.phaseOrder}.${a.stageOrder}`)).size).toBe(15);
  });

  it('progresso e fase atual: a primeira fase com atividade aberta', () => {
    const acts = structuringActivities().map((a) => ({
      ...a,
      status: a.phaseOrder === 1 ? 'concluida' : 'pendente',
    }));
    const p = structuringProgress(acts);
    expect(p).toMatchObject({ total: 57, done: 8, pct: 14 });
    expect(p.currentPhase).toBe('Estruturação jurídica e documental');
    const all = structuringProgress(acts.map((a) => ({ ...a, status: 'concluida' })));
    expect(all.pct).toBe(100);
    expect(all.currentPhase).toBe('Captação e início das operações');
  });
});

describe('operacionalizados (somarPL do sistema anterior)', () => {
  it('soma o PL; o fundo sem carteira é contado, não escondido; negativo entra como está', () => {
    expect(sumOperationalPl([{ netAssets: 1_000_000 }, { netAssets: 2_500_000 }])).toEqual({
      total: 3_500_000,
      withoutPortfolio: 0,
    });
    expect(sumOperationalPl([{ netAssets: 1_000_000 }, { netAssets: null }])).toEqual({
      total: 1_000_000,
      withoutPortfolio: 1,
    });
    expect(sumOperationalPl([])).toEqual({ total: 0, withoutPortfolio: 0 });
    expect(sumOperationalPl([{ netAssets: -50_000 }]).total).toBe(-50_000);
  });
});

describe('meta de captação', () => {
  it('quanto o PL cobre; sem PL, não há número', () => {
    expect(targetCoverage(100, 80)).toEqual({ pct: 0.8, gap: 20 });
    expect(targetCoverage(100, null)).toEqual({ pct: null, gap: null });
  });
});
