import { describe, expect, it } from 'vitest';

import {
  checklistProgress,
  planProspectMove,
  prospectCriteria,
  prospectSummary,
  TRACK_SPECS,
  trackChecks,
  type ProspectFacts,
} from '../../utils/prospectRules';

const NOW = new Date('2026-11-17T12:00:00Z');

const allDone = (track: 'credito' | 'fundos') =>
  trackChecks(track).map((c) => ({ stage: c.stage, status: 'feito' }));

const creditReady: ProspectFacts = {
  checks: allDone('credito'),
  documentTypes: ['parecer_analise'],
  category: 'cri',
  counterpartyName: 'Securitizadora X',
  amount: 10_000_000,
  code: 'CRI24A0001',
  indexer: 'IPCA',
  rate: 7.5,
  maturityDate: '2030-12-15',
  recommendation: null,
};

describe('as esteiras de Novos Ativos', () => {
  it('crédito estruturado e cotas de fundos, cada uma com o próprio checklist', () => {
    expect(TRACK_SPECS.credito.stages.map((s) => s.id)).toEqual([
      'originacao',
      'analise_preliminar',
      'due_diligence',
      'credito',
      'termos',
      'recomendado',
      'descartado',
    ]);
    expect(TRACK_SPECS.fundos.stages.map((s) => s.id)).toEqual([
      'originacao',
      'regulamento',
      'gestor',
      'carteira',
      'recomendado',
      'descartado',
    ]);
    expect(trackChecks('credito')).toHaveLength(15);
    expect(trackChecks('fundos')).toHaveLength(12);
  });
});

describe('critérios (bloqueiam)', () => {
  it('entrar numa etapa pede o checklist das anteriores resolvido', () => {
    const checks = trackChecks('credito').map((c) => ({
      stage: c.stage,
      status: c.stage === 'originacao' ? 'feito' : 'pendente',
    }));
    const c = prospectCriteria('credito', 'due_diligence', { ...creditReady, checks });
    expect(c.map((i) => [i.id, i.met])).toEqual([
      ['checklist:originacao', true],
      ['checklist:analise_preliminar', false],
    ]);
  });

  it('"não se aplica" conta como resolvido', () => {
    const checks = trackChecks('fundos').map((c) => ({ stage: c.stage, status: 'nao_se_aplica' }));
    expect(
      prospectCriteria('fundos', 'carteira', { ...creditReady, checks }).every((i) => i.met),
    ).toBe(true);
  });

  it('recomendar pede os dados da esteira, o parecer anexado e a recomendação', () => {
    const missing = prospectCriteria('credito', 'recomendado', {
      ...creditReady,
      rate: null,
      documentTypes: [],
    }).filter((i) => !i.met);
    expect(missing.map((i) => i.id)).toEqual(['taxa', 'parecer', 'recomendacao']);
  });

  it('nos fundos, o código é o CNPJ do fundo; indexador e taxa não se pedem', () => {
    const ids = prospectCriteria('fundos', 'recomendado', {
      ...creditReady,
      checks: allDone('fundos'),
    }).map((i) => i.id);
    expect(ids).toContain('codigo');
    expect(ids).not.toContain('taxa');
  });

  it('o descarte e a primeira etapa não têm critério', () => {
    expect(prospectCriteria('credito', 'descartado', { ...creditReady, checks: [] })).toEqual([]);
    expect(prospectCriteria('credito', 'originacao', creditReady)).toEqual([]);
  });
});

describe('mover o ativo', () => {
  it('recomendar com tudo pronto fecha e grava a recomendação', () => {
    expect(
      planProspectMove(
        'credito',
        'termos',
        'recomendado',
        { recommendation: 'Comprar R$ 10 mi para o FIDC' },
        creditReady,
        NOW,
      ),
    ).toEqual({
      ok: true,
      closedAt: NOW,
      lostReason: null,
      recommendation: 'Comprar R$ 10 mi para o FIDC',
    });
  });

  it('sem a recomendação escrita, bloqueia com a lista do que falta', () => {
    expect(
      planProspectMove('credito', 'termos', 'recomendado', {}, creditReady, NOW),
    ).toMatchObject({
      ok: false,
      code: 'CRITERIO_PENDENTE',
      message: 'Para mover, falta: recomendação escrita.',
    });
  });

  it('descartar pede o motivo; voltar a uma etapa aberta reabre', () => {
    expect(planProspectMove('credito', 'termos', 'descartado', {}, creditReady, NOW)).toMatchObject(
      { code: 'MOTIVO_OBRIGATORIO' },
    );
    expect(
      planProspectMove('credito', 'descartado', 'originacao', {}, creditReady, NOW),
    ).toMatchObject({ ok: true, closedAt: null, lostReason: null });
    expect(planProspectMove('fundos', 'originacao', 'termos', {}, creditReady, NOW)).toMatchObject({
      code: 'ETAPA_INVALIDA',
    });
  });
});

describe('resumo e progresso', () => {
  it('conta e soma por etapa; em análise só as abertas', () => {
    const s = prospectSummary('fundos', [
      { stage: 'gestor', amount: 5_000_000 },
      { stage: 'recomendado', amount: 2_000_000 },
      { stage: 'gestor', amount: null },
    ]);
    expect(s.openCount).toBe(2);
    expect(s.openAmount).toBe(5_000_000);
    expect(s.byStage.find((b) => b.stage === 'gestor')).toEqual({
      stage: 'gestor',
      count: 2,
      amount: 5_000_000,
    });
  });

  it('o checklist resolvido inclui o "não se aplica"', () => {
    expect(
      checklistProgress([
        { stage: 'a', status: 'feito' },
        { stage: 'a', status: 'nao_se_aplica' },
        { stage: 'b', status: 'pendente' },
        { stage: 'b', status: 'pendente' },
      ]),
    ).toEqual({ total: 4, resolved: 2, pct: 50 });
  });
});
