import { describe, expect, it } from 'vitest';

import {
  clientNameProblem,
  funnelReading,
  funnelSummary,
  missingCriteria,
  overdueActivities,
  PIPELINES,
  planActivityTask,
  planFundOwner,
  planStageChange,
  stageCriteria,
  structuringActivities,
  structuringProgress,
  sumOperationalPl,
  targetCoverage,
} from '../../utils/pipelineRules';

const NOW = new Date('2026-11-16T12:00:00Z');

const investors = PIPELINES.investidores;
const funds = PIPELINES.investment_solutions;

describe('os funis', () => {
  it('Investment Solutions e Discricionários têm o mesmo funil de fundos (7/12/2026)', () => {
    expect(PIPELINES.discricionarios).toBe(funds);
    expect(funds.stages.map((s) => s.id)).toEqual([
      'originacao',
      'analise_viabilidade',
      'comite',
      'termos_proposta',
      'estruturacao',
      'conclusao',
      'reprovada',
    ]);
    expect(funds.stages.map((s) => s.label).slice(0, 6)).toEqual([
      'Originação',
      'Análise e Viabilidade',
      'Comitê de Produtos',
      'Termos e Proposta',
      'Estruturação',
      'Conclusão',
    ]);
    expect(funds.stages.at(-1)?.label).toBe('Reprovada');
    expect([funds.won, funds.lost, funds.approval]).toEqual([
      'conclusao',
      'reprovada',
      'estruturacao',
    ]);
    expect(investors.won).toBe('ganha');
    expect(investors.approval).toBeNull();
  });
});

describe('de quem é a oportunidade de fundo (7/12/2026)', () => {
  it('"Eu" fica com quem cria; a fila não tem responsável até alguém puxar', () => {
    expect(planFundOwner({ queue: null, ownerId: null, actorId: 'u1' })).toEqual({
      ok: true,
      ownerId: 'u1',
      queue: null,
    });
    expect(planFundOwner({ queue: null, ownerId: 'u1', actorId: 'u1' })).toMatchObject({
      ok: true,
      ownerId: 'u1',
    });
    expect(planFundOwner({ queue: 'analise', ownerId: null, actorId: 'u1' })).toEqual({
      ok: true,
      ownerId: null,
      queue: 'analise',
    });
  });

  it('não vale usuário específico, nem fila junto com responsável, nem fila que não existe', () => {
    expect(planFundOwner({ queue: null, ownerId: 'u2', actorId: 'u1' })).toMatchObject({
      ok: false,
      code: 'RESPONSAVEL_DEVE_SER_FILA',
    });
    expect(planFundOwner({ queue: 'analise', ownerId: 'u1', actorId: 'u1' })).toMatchObject({
      ok: false,
      code: 'RESPONSAVEL_E_FILA',
    });
    expect(planFundOwner({ queue: 'mesa-credito', ownerId: null, actorId: 'u1' })).toMatchObject({
      ok: false,
      code: 'FILA_INVALIDA',
    });
  });

  it('o cliente ou parceiro é texto obrigatório', () => {
    expect(clientNameProblem('Banco Alfa')).toBeNull();
    expect(clientNameProblem('  ')).toMatchObject({ code: 'CLIENTE_OBRIGATORIO' });
    expect(clientNameProblem(null)).toMatchObject({ code: 'CLIENTE_OBRIGATORIO' });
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
    expect(planStageChange(funds, 'termos_proposta', 'reprovada', '', NOW)).toMatchObject({
      code: 'MOTIVO_OBRIGATORIO',
    });
    expect(planStageChange(funds, 'estruturacao', 'conclusao', null, NOW)).toEqual({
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

describe('critérios de etapa (bloqueiam; 17/11/2026)', () => {
  const none = { documentTypes: [], verdict: null, committeeDate: null, approvedBy: null };
  const ready = {
    documentTypes: ['estudo_viabilidade', 'term_sheet'],
    verdict: 'viavel_com_ressalvas',
    committeeDate: '2026-11-17',
    approvedBy: 'Comitê de Produtos',
  };

  it('o Comitê de Produtos pede o estudo anexado e o parecer favorável', () => {
    const c = stageCriteria(funds, 'comite', none);
    expect(c.map((i) => i.id)).toEqual(['estudo', 'parecer']);
    expect(missingCriteria(c)).toBe(
      'Para mover, falta: estudo de viabilidade anexado; viabilidade registrada com parecer favorável.',
    );
    expect(
      missingCriteria(
        stageCriteria(funds, 'comite', {
          ...none,
          ...ready,
          documentTypes: ['estudo_viabilidade'],
        }),
      ),
    ).toBeNull();
  });

  it('parecer inviável não deixa passar', () => {
    const c = stageCriteria(funds, 'comite', {
      ...ready,
      verdict: 'inviavel',
    });
    expect(c.find((i) => i.id === 'parecer')?.met).toBe(false);
  });

  it('a Estruturação pede também a proposta ou o term sheet, a data do comitê e quem aprovou', () => {
    expect(missingCriteria(stageCriteria(funds, 'estruturacao', ready))).toBeNull();
    expect(
      missingCriteria(stageCriteria(funds, 'estruturacao', { ...ready, approvedBy: '  ' })),
    ).toBe('Para mover, falta: quem aprovou.');
  });

  it('as etapas iniciais, a perda e o funil de investidores não têm critério', () => {
    expect(stageCriteria(funds, 'analise_viabilidade', none)).toEqual([]);
    expect(stageCriteria(funds, 'termos_proposta', none)).toEqual([]);
    expect(stageCriteria(funds, 'conclusao', none)).toEqual([]);
    expect(stageCriteria(funds, 'reprovada', none)).toEqual([]);
    expect(stageCriteria(investors, 'ganha', none)).toEqual([]);
  });
});

describe('leitura do funil', () => {
  const at = (d: string) => new Date(`${d}T12:00:00Z`);

  it('tempo médio só das passagens encerradas; quem está na etapa conta à parte', () => {
    const r = funnelReading(
      funds,
      [
        { opportunityId: 'a', toStage: 'originacao', at: at('2026-11-01') },
        { opportunityId: 'a', toStage: 'analise_viabilidade', at: at('2026-11-05') },
        { opportunityId: 'b', toStage: 'originacao', at: at('2026-11-02') },
        { opportunityId: 'b', toStage: 'analise_viabilidade', at: at('2026-11-04') },
        { opportunityId: 'b', toStage: 'reprovada', at: at('2026-11-10') },
      ],
      [{ stage: 'reprovada', lostReason: 'Sem lastro' }],
    );
    const origination = r.stages.find((s) => s.stage === 'originacao');
    expect(origination).toEqual({ stage: 'originacao', passages: 2, averageDays: 3, current: 0 });
    expect(r.stages.find((s) => s.stage === 'analise_viabilidade')).toEqual({
      stage: 'analise_viabilidade',
      passages: 1,
      averageDays: 6,
      current: 1,
    });
    expect(r.stages.map((s) => s.stage)).not.toContain('conclusao');
  });

  it('taxa de sucesso das encerradas e motivos agrupados sem diferenciar maiúsculas', () => {
    const r = funnelReading(
      funds,
      [],
      [
        { stage: 'conclusao', lostReason: null },
        { stage: 'reprovada', lostReason: 'Taxa alta' },
        { stage: 'reprovada', lostReason: 'taxa alta ' },
        { stage: 'reprovada', lostReason: 'Sem lastro' },
      ],
    );
    expect(r.successRate).toBe(0.25);
    expect(r.lossReasons).toEqual([
      { reason: 'Taxa alta', count: 2 },
      { reason: 'Sem lastro', count: 1 },
    ]);
    expect(funnelReading(funds, [], []).successRate).toBeNull();
  });
});

describe('atividade da estruturação e a tarefa em Atividades', () => {
  const pending = { status: 'pendente', ownerId: 'u1', dueDate: '2026-11-20' };

  it('com responsável e prazo, abre a tarefa; concluir resolve', () => {
    expect(planActivityTask({ ...pending, ownerId: null }, pending)).toEqual({
      close: null,
      open: true,
    });
    expect(planActivityTask(pending, { ...pending, status: 'concluida' })).toMatchObject({
      close: { status: 'RESOLVED' },
      open: false,
    });
  });

  it('trocar o responsável ou o prazo cancela a antiga e abre outra; tirar cancela', () => {
    expect(planActivityTask(pending, { ...pending, dueDate: '2026-11-25' })).toMatchObject({
      close: { status: 'CANCELED' },
      open: true,
    });
    expect(planActivityTask(pending, { ...pending, ownerId: null })).toMatchObject({
      close: { status: 'CANCELED' },
      open: false,
    });
    expect(planActivityTask(pending, pending)).toEqual({ close: null, open: false });
  });

  it('atrasada: pendente com prazo antes de hoje', () => {
    expect(
      overdueActivities(
        [
          { status: 'pendente', dueDate: '2026-11-16' },
          { status: 'pendente', dueDate: '2026-11-17' },
          { status: 'concluida', dueDate: '2026-11-01' },
          { status: 'pendente', dueDate: null },
        ],
        '2026-11-17',
      ),
    ).toBe(1);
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
