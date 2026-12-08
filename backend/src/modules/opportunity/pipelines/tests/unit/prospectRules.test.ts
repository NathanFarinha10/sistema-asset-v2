import { describe, expect, it } from 'vitest';

import {
  checklistProgress,
  planProspectMove,
  PROSPECT_COLUMNS,
  prospectBoard,
  prospectColumn,
  prospectCriteria,
  TRACK_SPECS,
  trackChecks,
  TRACKS,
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

describe('o quadro único de Novos Ativos', () => {
  it('cada etapa aberta das duas esteiras cai numa coluna; as finais não têm', () => {
    expect(PROSPECT_COLUMNS.map((c) => c.id)).toEqual([
      'originacao',
      'analise',
      'diligencia',
      'parecer',
      'termos',
    ]);
    expect(prospectColumn('credito', 'analise_preliminar')).toBe('analise');
    expect(prospectColumn('fundos', 'regulamento')).toBe('analise');
    expect(prospectColumn('credito', 'due_diligence')).toBe('diligencia');
    expect(prospectColumn('fundos', 'gestor')).toBe('diligencia');
    expect(prospectColumn('credito', 'credito')).toBe('parecer');
    expect(prospectColumn('fundos', 'carteira')).toBe('parecer');
    expect(prospectColumn('credito', 'termos')).toBe('termos');
    expect(prospectColumn('fundos', 'recomendado')).toBeNull();
    expect(prospectColumn('credito', 'descartado')).toBeNull();
    for (const track of TRACKS) {
      const open = TRACK_SPECS[track].stages.filter(
        (s) => s.id !== TRACK_SPECS[track].won && s.id !== TRACK_SPECS[track].lost,
      );
      expect(open.every((s) => s.column !== undefined)).toBe(true);
    }
  });

  it('junta os dois tipos: conta e soma por coluna; em análise só as abertas', () => {
    const s = prospectBoard([
      { track: 'fundos', stage: 'gestor', amount: 5_000_000 },
      { track: 'credito', stage: 'due_diligence', amount: 3_000_000 },
      { track: 'fundos', stage: 'recomendado', amount: 2_000_000 },
      { track: 'credito', stage: 'descartado', amount: 1_000_000 },
      { track: 'fundos', stage: 'gestor', amount: null },
    ]);
    expect(s.openCount).toBe(3);
    expect(s.openAmount).toBe(8_000_000);
    expect(s.columns.find((c) => c.column === 'diligencia')).toEqual({
      column: 'diligencia',
      count: 3,
      amount: 8_000_000,
    });
    expect(s.columns.find((c) => c.column === 'termos')?.count).toBe(0);
    expect(s.recommended).toEqual({ count: 1, amount: 2_000_000 });
    expect(s.discarded).toEqual({ count: 1, amount: 1_000_000 });
  });
});

describe('progresso do checklist', () => {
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
