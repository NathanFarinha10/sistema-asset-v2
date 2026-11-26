import { describe, expect, it } from 'vitest';

import { isValidArea } from '@shared/domain/areas';

import { STAGE_AREAS, type Result, type Stage, type StageRecord } from '../../types/trading.types';
import {
  nextStage,
  operationSituation,
  pretradeResult,
  requiredStages,
  requiresCommittee,
  segregationProblem,
  stageProblem,
  stageTask,
  statusAfter,
  taskOutcome,
} from '../../utils/pipeline';

// Portados de `esteira.test.ts` do sistema anterior (pacote esteira-e-comite). Os 12 testes de
// `classificarMovimentos` não vieram: o controle passa a ser a boleta ligada à operação, não a
// movimentação deduzida da carteira ("Não trazer" do pacote).

let seq = 0;
const record = (
  stage: Stage,
  result: Result = 'positivo',
  over: Partial<StageRecord> = {},
): StageRecord => {
  seq += 1;
  return {
    id: `r${seq}`,
    stage,
    result,
    note: null,
    approvedOn: null,
    committeeItemId: null,
    recordedBy: 'u-gestor',
    recordedAt: `2026-11-0${Math.min(9, (seq % 9) + 1)}T10:00:00.000Z`,
    ...over,
  };
};

describe('etapas exigidas', () => {
  it('compra de crédito privado passa pela análise; venda e compra de FII não', () => {
    expect(requiredStages('compra', true)).toContain('analise');
    expect(requiredStages('compra', false)).not.toContain('analise');
    expect(requiredStages('venda', true)).not.toContain('analise');
    expect(requiredStages('venda', false)).toEqual([
      'solicitacao',
      'pretrade',
      'aprovacao',
      'ordem',
      'conferencia',
    ]);
  });

  it('alçada: acima do % do PL vai ao comitê; no limite fica com o gestor; sem PL vai', () => {
    expect(requiresCommittee(6_000_000, 100_000_000, 5)).toEqual({ required: true, pct: 6 });
    expect(requiresCommittee(5_000_000, 100_000_000, 5).required).toBe(false);
    expect(requiresCommittee(1, null, 5)).toEqual({ required: true, pct: null });
    expect(requiresCommittee(1, 0, 5).required).toBe(true);
  });

  it('a operação de teste do pacote: R$ 2,5 mi sobre R$ 50.172.516,98 é 4,98% e fica na alçada', () => {
    const r = requiresCommittee(2_500_000, 50_172_516.98, 5);
    expect(r.required).toBe(false);
    expect(r.pct).toBeCloseTo(4.98, 2);
  });
});

describe('situação da operação', () => {
  const op = { side: 'compra' as const, privateCredit: true };

  it('a etapa atual é a primeira exigida ainda não feita', () => {
    expect(operationSituation(op, [record('solicitacao')]).currentStage).toBe('analise');
  });

  it('resultado negativo não conta como feita', () => {
    const s = operationSituation({ ...op, privateCredit: false }, [
      record('solicitacao'),
      record('pretrade', 'negativo'),
    ]);
    expect(s.currentStage).toBe('pretrade');
  });

  it('vale o registro mais recente da etapa', () => {
    const s = operationSituation({ ...op, privateCredit: false }, [
      record('solicitacao'),
      record('pretrade', 'negativo', { recordedAt: '2026-11-01T10:00:00Z' }),
      record('pretrade', 'positivo', { recordedAt: '2026-11-02T10:00:00Z' }),
    ]);
    expect(s.currentStage).toBe('aprovacao');
  });

  it('ressalva de uma etapa fica registrada na operação', () => {
    const s = operationSituation({ ...op, privateCredit: false }, [
      record('solicitacao'),
      record('pretrade', 'ressalvas', { note: 'emissor acima de 20%' }),
    ]);
    expect(s.caveats).toEqual(['Pré-trade: enquadrada com alertas — emissor acima de 20%']);
  });

  it('pelo comitê, a data da aprovação é a da reunião', () => {
    const s = operationSituation({ ...op, privateCredit: false }, [
      record('solicitacao'),
      record('pretrade'),
      record('aprovacao', 'positivo', {
        recordedAt: '2026-11-20T10:00:00Z',
        committeeItemId: 'x',
        approvedOn: '2026-11-15',
      }),
    ]);
    expect(s.approvedOn).toBe('2026-11-15');
  });
});

describe('segregação de funções (bloqueio)', () => {
  const op = { side: 'venda' as const, privateCredit: false };
  const situation = operationSituation(op, [
    record('solicitacao', 'positivo', { recordedBy: 'ana' }),
    record('pretrade', 'positivo', { recordedBy: 'rita' }),
    record('aprovacao', 'positivo', { recordedBy: 'gil' }),
    record('ordem', 'positivo', { recordedBy: 'tom' }),
  ]);

  it('quem solicitou não aprova sem o comitê; pelo comitê, pode registrar', () => {
    expect(segregationProblem(situation, 'aprovacao', 'ana', false)).toMatch(/sem o comitê/);
    expect(segregationProblem(situation, 'aprovacao', 'ana', true)).toBeNull();
  });

  it('quem aprovou não registra a ordem', () => {
    expect(segregationProblem(situation, 'ordem', 'gil', false)).toMatch(/aprovou/);
    expect(segregationProblem(situation, 'ordem', 'tom', false)).toBeNull();
  });

  it('quem registrou a ordem não confere', () => {
    expect(segregationProblem(situation, 'conferencia', 'tom', false)).toMatch(/ordem/);
    expect(segregationProblem(situation, 'conferencia', 'ops', false)).toBeNull();
  });

  it('sem pessoa conhecida não há o que comparar', () => {
    expect(segregationProblem(situation, 'conferencia', null, false)).toBeNull();
  });
});

describe('ordem da esteira', () => {
  const op = { side: 'venda' as const, privateCredit: false };

  it('não se aprova sem o pré-trade', () => {
    const s = operationSituation(op, [record('solicitacao')]);
    expect(stageProblem(s, 'em_andamento', 'aprovacao')).toMatch(/Pré-trade/);
    expect(stageProblem(s, 'em_andamento', 'pretrade')).toBeNull();
  });

  it('etapa que a operação não exige é recusada', () => {
    const s = operationSituation(op, [record('solicitacao')]);
    expect(stageProblem(s, 'em_andamento', 'analise')).toMatch(/não passa/);
  });

  it('refazer o pré-trade depois da aprovação não pode', () => {
    const s = operationSituation(op, [
      record('solicitacao'),
      record('pretrade'),
      record('aprovacao'),
    ]);
    expect(stageProblem(s, 'em_andamento', 'pretrade')).toMatch(/posterior/);
  });

  it('operação encerrada não recebe etapa', () => {
    const s = operationSituation(op, [record('solicitacao')]);
    expect(stageProblem(s, 'reprovada', 'pretrade')).toBeTruthy();
  });

  it('status depois de cada desfecho', () => {
    expect(statusAfter('aprovacao', 'negativo', 'em_andamento')).toBe('reprovada');
    expect(statusAfter('analise', 'negativo', 'em_andamento')).toBe('reprovada');
    expect(statusAfter('ordem', 'negativo', 'em_andamento')).toBe('cancelada');
    expect(statusAfter('conferencia', 'ressalvas', 'em_andamento')).toBe('concluida');
    expect(statusAfter('pretrade', 'negativo', 'em_andamento')).toBe('em_andamento');
  });

  it('pré-trade: bloqueante desenquadra, alerta é ressalva', () => {
    expect(pretradeResult({ blocking: 1, warnings: 0, newBreaches: 0 })).toBe('negativo');
    expect(pretradeResult({ blocking: 0, warnings: 2, newBreaches: 0 })).toBe('ressalvas');
    expect(pretradeResult({ blocking: 0, warnings: 0, newBreaches: 0 })).toBe('positivo');
  });
});

describe('esteira na fila de atividades', () => {
  it('a próxima fila segue as etapas exigidas', () => {
    expect(nextStage('compra', true, 'solicitacao')).toBe('analise');
    expect(nextStage('compra', false, 'solicitacao')).toBe('pretrade');
    expect(nextStage('venda', false, 'aprovacao')).toBe('ordem');
    expect(nextStage('venda', false, 'conferencia')).toBeNull();
  });

  it('cada etapa vai para a fila da sua área, com prazo em dias úteis', () => {
    const op = { side: 'venda' as const, assetLabel: 'RECD11', fundName: 'DAMA', amount: 100_000 };
    // Quarta, 04/11/2026: um dia útil depois é quinta; cinco dias úteis, a quarta seguinte.
    const pre = stageTask(op, 'pretrade', '2026-11-04', false);
    // Divisão de 26/11/2026: o pré-trade é do Backoffice (o risco deixou de ser área).
    expect(pre.area).toBe('backoffice');
    expect(pre.dueDate).toBe('2026-11-05');
    expect(pre.title).toBe('Esteira · Pré-trade · Venda RECD11 — DAMA');
    expect(stageTask(op, 'analise', '2026-11-04', false).area).toBe('analise');
    expect(stageTask(op, 'aprovacao', '2026-11-04', false).area).toBe('gestao');
    // A ordem é da Gestão; a mesa do ativo vira etiqueta da atividade, e não fila.
    expect(stageTask(op, 'ordem', '2026-11-04', false).area).toBe('gestao');
    expect(stageTask(op, 'conferencia', '2026-11-04', false).area).toBe('backoffice');
    expect(stageTask(op, 'conferencia', '2026-11-04', false).dueDate).toBe('2026-11-11');
  });

  it('toda etapa que abre atividade cai numa das quatro áreas de equipe', () => {
    for (const stage of Object.keys(STAGE_AREAS)) {
      expect(isValidArea(STAGE_AREAS[stage as keyof typeof STAGE_AREAS])).toBe(true);
    }
  });

  it('o prazo de sexta pula o fim de semana (no sistema anterior caía no sábado)', () => {
    const op = { side: 'compra' as const, assetLabel: 'CRI X', fundName: 'F', amount: 1 };
    expect(stageTask(op, 'pretrade', '2026-11-06', false).dueDate).toBe('2026-11-09');
  });

  it('aprovação que vai ao comitê sai com prioridade alta e avisa da ata', () => {
    const op = { side: 'compra' as const, assetLabel: 'CRI X', fundName: 'F', amount: 9_000_000 };
    const task = stageTask(op, 'aprovacao', '2026-11-04', true);
    expect(task.priority).toBe('HIGH');
    expect(task.description).toMatch(/ata do comitê/);
    expect(stageTask(op, 'aprovacao', '2026-11-04', false).priority).toBe('MEDIUM');
  });

  it('etapa feita conclui a atividade dela e abre a da próxima', () => {
    expect(taskOutcome('venda', false, 'pretrade', 'ressalvas', 'em_andamento')).toEqual({
      closeOwn: true,
      cancelOpen: false,
      open: 'aprovacao',
    });
    expect(taskOutcome('compra', true, 'analise', 'positivo', 'em_andamento')).toEqual({
      closeOwn: true,
      cancelOpen: false,
      open: 'pretrade',
    });
  });

  it('pré-trade desenquadrado deixa a atividade aberta para refazer', () => {
    expect(taskOutcome('venda', false, 'pretrade', 'negativo', 'em_andamento')).toEqual({
      closeOwn: false,
      cancelOpen: false,
      open: null,
    });
  });

  it('reprovada ou cancelada: conclui a da etapa e tira o resto da fila', () => {
    expect(taskOutcome('compra', true, 'aprovacao', 'negativo', 'reprovada')).toEqual({
      closeOwn: true,
      cancelOpen: true,
      open: null,
    });
  });

  it('conferência fecha a esteira: nada novo na fila', () => {
    expect(taskOutcome('venda', false, 'conferencia', 'positivo', 'concluida')).toEqual({
      closeOwn: true,
      cancelOpen: false,
      open: null,
    });
  });
});
