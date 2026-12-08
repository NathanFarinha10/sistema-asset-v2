import { describe, expect, it } from 'vitest';

import {
  approvalLabel,
  clientNameProblem,
  funnelReading,
  funnelSummary,
  isApprovalOf,
  isChecklistItemOf,
  missingCriteria,
  nextStage,
  overdueActivities,
  PIPELINES,
  planActivityTask,
  planAdvanceAfterApproval,
  planFundOwner,
  planReassign,
  planStageChange,
  planStructuringMove,
  stageCriteria,
  stageRequirements,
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

  it('a única fila que recebe a oportunidade de fundo é a Análise', () => {
    for (const queue of ['monitoramento', 'gestao', 'backoffice']) {
      expect(planFundOwner({ queue, ownerId: null, actorId: 'u1' })).toMatchObject({
        ok: false,
        code: 'FILA_INVALIDA',
      });
    }
  });

  it('repassar vai a uma pessoa ou a uma fila de qualquer área, nunca aos dois', () => {
    const mine = { ownerId: 'u1', queue: null, pulledBy: null };
    expect(planReassign({ queue: null, userId: 'u2', current: mine })).toEqual({
      ok: true,
      ownerId: 'u2',
      queue: null,
    });
    for (const queue of ['analise', 'monitoramento', 'gestao', 'backoffice']) {
      expect(planReassign({ queue, userId: null, current: mine })).toEqual({
        ok: true,
        ownerId: null,
        queue,
      });
    }
    expect(planReassign({ queue: 'gestao', userId: 'u2', current: mine })).toMatchObject({
      ok: false,
      code: 'DESTINO_INVALIDO',
    });
    expect(planReassign({ queue: null, userId: null, current: mine })).toMatchObject({
      ok: false,
      code: 'DESTINO_INVALIDO',
    });
    expect(planReassign({ queue: 'mesa-credito', userId: null, current: mine })).toMatchObject({
      ok: false,
      code: 'FILA_INVALIDA',
    });
  });

  it('repassar a quem já responde não muda nada', () => {
    const mine = { ownerId: 'u1', queue: null, pulledBy: null };
    expect(planReassign({ queue: null, userId: 'u1', current: mine })).toMatchObject({
      code: 'MESMO_RESPONSAVEL',
    });
    const queued = { ownerId: null, queue: 'analise', pulledBy: null };
    expect(planReassign({ queue: 'analise', userId: null, current: queued })).toMatchObject({
      code: 'MESMO_RESPONSAVEL',
    });
    // Na fila, quem puxou o item é quem responde; a mesma fila, já puxada, pode voltar à fila.
    const pulled = { ownerId: null, queue: 'analise', pulledBy: 'u3' };
    expect(planReassign({ queue: null, userId: 'u3', current: pulled })).toMatchObject({
      code: 'MESMO_RESPONSAVEL',
    });
    expect(planReassign({ queue: 'analise', userId: null, current: pulled })).toMatchObject({
      ok: true,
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

describe('o fundo em estruturação segue a etapa (7/12/2026)', () => {
  it('chegar à Estruturação põe o fundo na aba; sair o encerra', () => {
    expect(planStructuringMove(funds, 'termos_proposta', 'estruturacao')).toEqual({
      kind: 'enter',
    });
    expect(planStructuringMove(funds, 'conclusao', 'estruturacao')).toEqual({ kind: 'enter' });
    expect(planStructuringMove(funds, 'estruturacao', 'conclusao')).toEqual({
      kind: 'leave',
      status: 'concluido',
    });
  });

  it('reprovar ou voltar a uma etapa anterior cancela o fundo', () => {
    expect(planStructuringMove(funds, 'estruturacao', 'reprovada')).toEqual({
      kind: 'leave',
      status: 'cancelado',
    });
    expect(planStructuringMove(funds, 'estruturacao', 'comite')).toEqual({
      kind: 'leave',
      status: 'cancelado',
    });
  });

  it('as outras mudanças não mexem no fundo, e o funil de investidores não tem estruturação', () => {
    expect(planStructuringMove(funds, 'originacao', 'comite')).toBeNull();
    expect(planStructuringMove(funds, 'termos_proposta', 'reprovada')).toBeNull();
    expect(planStructuringMove(funds, 'estruturacao', 'estruturacao')).toBeNull();
    expect(planStructuringMove(investors, 'proposta', 'ganha')).toBeNull();
  });
});

describe('requisitos e critérios de etapa (bloqueiam; 7/12/2026)', () => {
  const none = {
    documentTypes: [],
    verdict: null,
    approvals: [],
    checked: [],
  };
  const viability = {
    ...none,
    documentTypes: ['estudo_viabilidade'],
    verdict: 'viavel_com_ressalvas',
  };

  it('sair da Análise e Viabilidade pede o estudo anexado e a viabilidade registrada', () => {
    const c = stageCriteria(funds, 'analise_viabilidade', 'comite', none);
    expect(c.map((i) => i.id)).toEqual([
      'analise_viabilidade:estudo',
      'analise_viabilidade:parecer',
    ]);
    expect(missingCriteria(c)).toBe(
      'Para mover, falta: estudo de viabilidade anexado; viabilidade registrada, com o parecer.',
    );
    expect(
      missingCriteria(stageCriteria(funds, 'analise_viabilidade', 'comite', viability)),
    ).toBeNull();
  });

  it('o parecer negativo não impede o Comitê: a decisão é dele', () => {
    const negative = { ...viability, verdict: 'inviavel' };
    expect(
      missingCriteria(stageCriteria(funds, 'analise_viabilidade', 'comite', negative)),
    ).toBeNull();
  });

  it('a Análise e Viabilidade não tem checklist nem aprovação', () => {
    const r = stageRequirements(funds, 'analise_viabilidade', none);
    expect(r?.checklist).toEqual([]);
    expect(r?.approvals).toEqual([]);
    expect(isChecklistItemOf('analise_viabilidade', 'premissas')).toBe(false);
  });

  it('as aprovações bloqueiam a saída da etapa; informação opcional e checklist não', () => {
    const c = stageCriteria(funds, 'comite', 'termos_proposta', viability);
    expect(c).toEqual([
      { id: 'comite:comite', label: 'Decisão do Comitê de Produtos', met: false },
    ]);
    const approved = { ...viability, approvals: ['comite:comite'] };
    expect(missingCriteria(stageCriteria(funds, 'comite', 'termos_proposta', approved))).toBeNull();
    // Originação não tem nada que bloqueie: o que falta nela é só informação e tarefa.
    expect(stageCriteria(funds, 'originacao', 'analise_viabilidade', none)).toEqual([]);
  });

  it('a Estruturação só sai com o jurídico, o compliance e o risco', () => {
    const c = stageCriteria(funds, 'estruturacao', 'conclusao', none);
    expect(c.map((i) => i.id)).toEqual([
      'estruturacao:juridico',
      'estruturacao:compliance',
      'estruturacao:risco',
    ]);
  });

  it('pular etapas pede os requisitos de todas as puladas', () => {
    const c = stageCriteria(funds, 'originacao', 'estruturacao', none);
    expect(c.map((i) => i.id)).toEqual([
      'analise_viabilidade:estudo',
      'analise_viabilidade:parecer',
      'comite:comite',
      'termos_proposta:proposta',
      'termos_proposta:proposta_interna',
      'termos_proposta:aceite_cliente',
    ]);
  });

  it('voltar, reprovar e o funil de investidores não têm critério', () => {
    expect(stageCriteria(funds, 'comite', 'originacao', none)).toEqual([]);
    expect(stageCriteria(funds, 'comite', 'reprovada', none)).toEqual([]);
    expect(stageCriteria(investors, 'proposta', 'ganha', none)).toEqual([]);
  });

  it('mostra, por etapa, o que está cumprido, aprovado e marcado', () => {
    const r = stageRequirements(funds, 'termos_proposta', {
      ...none,
      documentTypes: ['term_sheet'],
      approvals: ['termos_proposta:aceite_cliente'],
    });
    expect(r?.info.map((i) => [i.id, i.met])).toEqual([['proposta', true]]);
    expect(r?.approvals.map((a) => [a.id, a.met])).toEqual([
      ['proposta_interna', false],
      ['aceite_cliente', true],
    ]);
    const done = stageRequirements(funds, 'conclusao', { ...none, checked: ['conclusao:inicio'] });
    expect(done?.checklist.map((c) => [c.id, c.met])).toEqual([['inicio', true]]);
    expect(stageRequirements(investors, 'proposta', none)).toBeNull();
  });

  it('Originação, Comitê e Termos e Proposta não têm checklist (8/12/2026)', () => {
    for (const stage of ['originacao', 'comite', 'termos_proposta']) {
      expect(stageRequirements(funds, stage, none)?.checklist).toEqual([]);
    }
    // O Comitê só pede a decisão, e a Originação não pede nada.
    expect(stageRequirements(funds, 'comite', none)?.approvals.map((a) => a.id)).toEqual([
      'comite',
    ]);
    expect(stageRequirements(funds, 'originacao', none)).toMatchObject({
      info: [],
      approvals: [],
      checklist: [],
    });
  });

  it('reconhece a aprovação e o item do checklist de cada etapa', () => {
    expect(isApprovalOf('estruturacao', 'risco')).toBe(true);
    expect(isApprovalOf('comite', 'risco')).toBe(false);
    expect(isChecklistItemOf('conclusao', 'inicio')).toBe(true);
    expect(isChecklistItemOf('estruturacao', 'inicio')).toBe(false);
    expect(isChecklistItemOf('originacao', 'reuniao')).toBe(false);
  });

  it('o nome da aprovação vem da etapa', () => {
    expect(approvalLabel('comite', 'comite')).toBe('Decisão do Comitê de Produtos');
    expect(approvalLabel('comite', 'risco')).toBeNull();
  });

  it('a próxima etapa é a aberta seguinte; a de perda nunca é a próxima', () => {
    expect(nextStage(funds, 'comite')).toBe('termos_proposta');
    expect(nextStage(funds, 'estruturacao')).toBe('conclusao');
    expect(nextStage(funds, 'conclusao')).toBeNull();
    expect(nextStage(funds, 'reprovada')).toBeNull();
  });

  it('a aprovação da etapa avança a oportunidade quando todas as da etapa estão dadas', () => {
    const decided = { ...viability, approvals: ['comite:comite'] };
    expect(planAdvanceAfterApproval(funds, 'comite', 'comite', decided)).toEqual({
      advance: true,
      to: 'termos_proposta',
    });
    // Termos e Proposta tem duas aprovações: só avança com as duas (e a proposta anexada).
    const half = {
      ...viability,
      documentTypes: ['proposta'],
      approvals: ['termos_proposta:proposta_interna'],
    };
    expect(planAdvanceAfterApproval(funds, 'termos_proposta', 'termos_proposta', half)).toEqual({
      advance: false,
      reason: null,
    });
    const both = { ...half, approvals: [...half.approvals, 'termos_proposta:aceite_cliente'] };
    expect(planAdvanceAfterApproval(funds, 'termos_proposta', 'termos_proposta', both)).toEqual({
      advance: true,
      to: 'estruturacao',
    });
  });

  it('não avança se o resto da etapa não foi cumprido, e diz o que falta', () => {
    const noProposal = {
      ...viability,
      approvals: ['termos_proposta:proposta_interna', 'termos_proposta:aceite_cliente'],
    };
    expect(
      planAdvanceAfterApproval(funds, 'termos_proposta', 'termos_proposta', noProposal),
    ).toEqual({
      advance: false,
      reason: 'Para mover, falta: proposta ou term sheet anexado.',
    });
  });

  it('a aprovação de uma etapa em que a oportunidade já não está não a move', () => {
    const decided = { ...viability, approvals: ['comite:comite'] };
    expect(planAdvanceAfterApproval(funds, 'estruturacao', 'comite', decided)).toEqual({
      advance: false,
      reason: null,
    });
    expect(planAdvanceAfterApproval(investors, 'proposta', 'proposta', decided)).toEqual({
      advance: false,
      reason: null,
    });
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
