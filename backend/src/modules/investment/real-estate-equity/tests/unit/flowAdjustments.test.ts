import { beforeEach, describe, expect, it, vi } from 'vitest';

import { emptyFlowRow, flowAfterFinancing, type FlowRow } from '../../utils/cashFlow';
import {
  applyFlowAdjustments,
  FLOW_RUBRIC_IDS,
  FLOW_RUBRICS,
  isFlowRubric,
  rubricIdOf,
  rubricKeyOf,
  type FlowAdjustment,
} from '../../utils/flowAdjustments';

const row = (month: string, patch: Partial<FlowRow> = {}): FlowRow => ({
  ...emptyFlowRow(month),
  ...patch,
});

const adjustment = (patch: Partial<FlowAdjustment> = {}): FlowAdjustment => ({
  month: '2026-03',
  rubric: 'construction',
  value: -80,
  reason: 'Medição de março revista',
  baseValueThen: -100,
  recordedBy: 'u1',
  knownFrom: '2026-12-11T10:00:00.000Z',
  ...patch,
});

describe('ajuste do analista sobre o fluxo (ADR 0013)', () => {
  it('o ajuste vale por cima da célula da base, e as outras células ficam como a planilha trouxe', () => {
    const base = [row('2026-03', { construction: -100, land: -10 })];
    const { rows, applied } = applyFlowAdjustments(base, [adjustment()]);
    expect(rows[0].construction).toBe(-80);
    expect(rows[0].land).toBe(-10);
    expect(applied[0]).toMatchObject({ baseValueNow: -100, baseChanged: false });
  });

  it('não altera as linhas recebidas', () => {
    const base = [row('2026-03', { construction: -100 })];
    applyFlowAdjustments(base, [adjustment()]);
    expect(base[0].construction).toBe(-100);
  });

  it('célula que a planilha não lança vira linha nova, na ordem do calendário', () => {
    const base = [row('2026-02', { construction: -5 }), row('2026-04', { construction: -7 })];
    const { rows, applied } = applyFlowAdjustments(base, [
      adjustment({ month: '2026-03', rubric: 'marketing', value: -3, baseValueThen: null }),
    ]);
    expect(rows.map((r) => r.month)).toEqual(['2026-02', '2026-03', '2026-04']);
    expect(rows[1].marketing).toBe(-3);
    expect(applied[0]).toMatchObject({ baseValueNow: null, baseChanged: false });
  });

  it('se a planilha mudou a célula depois do ajuste, o ajuste continua valendo e avisa', () => {
    const base = [row('2026-03', { construction: -120 })];
    const { rows, applied } = applyFlowAdjustments(base, [adjustment({ baseValueThen: -100 })]);
    expect(rows[0].construction).toBe(-80);
    expect(applied[0]).toMatchObject({ baseValueNow: -120, baseChanged: true });
  });

  it('diferença de centavo de arredondamento não é mudança da planilha', () => {
    const base = [row('2026-03', { construction: -100.001 })];
    const { applied } = applyFlowAdjustments(base, [adjustment({ baseValueThen: -100 })]);
    expect(applied[0].baseChanged).toBe(false);
  });

  it('o fluxo recalculado usa o valor ajustado', () => {
    const base = [
      row('2026-03', { unitRevenue: 1_000, construction: -400, constructionCost: -400 }),
    ];
    const before = flowAfterFinancing(base[0]);
    const { rows } = applyFlowAdjustments(base, [
      adjustment({ rubric: 'constructionCost', value: -300, baseValueThen: -400 }),
    ]);
    expect(before).toBe(600);
    expect(flowAfterFinancing(rows[0])).toBe(700);
  });

  it('sem ajuste, devolve a base como está', () => {
    const base = [row('2026-03', { construction: -100 })];
    const { rows, applied } = applyFlowAdjustments(base, []);
    expect(rows).toEqual(base);
    expect(applied).toEqual([]);
  });

  it('os ajustes saem em ordem de mês e de rubrica', () => {
    const { applied } = applyFlowAdjustments(
      [],
      [
        adjustment({ month: '2026-05', rubric: 'land' }),
        adjustment({ month: '2026-03', rubric: 'taxes' }),
        adjustment({ month: '2026-03', rubric: 'marketing' }),
      ],
    );
    expect(applied.map((a) => `${a.month}|${a.rubric}`)).toEqual([
      '2026-03|marketing',
      '2026-03|taxes',
      '2026-05|land',
    ]);
  });
});

describe('rubricas do ajuste', () => {
  it('toda rubrica folha tem o nome do contrato e volta para a mesma chave', () => {
    expect(FLOW_RUBRIC_IDS).toHaveLength(FLOW_RUBRICS.length);
    for (const key of FLOW_RUBRICS) expect(rubricKeyOf(rubricIdOf(key))).toBe(key);
  });

  it('só as rubricas folha se ajustam: mês e marco não', () => {
    expect(isFlowRubric('construction')).toBe(true);
    expect(isFlowRubric('month')).toBe(false);
    expect(isFlowRubric('event')).toBe(false);
  });
});

/* ------------------------------------------ o serviço ------------------------------------------ */

const repository = vi.hoisted(() => ({
  readBaseFlowValue: vi.fn(),
  setFlowAdjustment: vi.fn(),
  releaseFlowAdjustment: vi.fn(),
}));
vi.mock('../../repositories/equityDataRepository', () => repository);

describe('serviço de ajuste', () => {
  beforeEach(() => vi.resetAllMocks());

  it('grava o ajuste com o valor da base de agora, o motivo e o autor', async () => {
    const { equityAdjustmentService } = await import('../../services/equityAdjustmentService');
    repository.readBaseFlowValue.mockResolvedValue({ hasFlow: true, value: -100 });
    const now = new Date('2026-12-11T12:00:00Z');
    await equityAdjustmentService.adjust(
      {
        instrumentId: 'i1',
        month: '2026-03',
        rubric: 'construction',
        value: -80,
        reason: 'Revisão',
      },
      'u1',
      now,
    );
    expect(repository.setFlowAdjustment).toHaveBeenCalledWith({
      instrumentId: 'i1',
      month: '2026-03',
      rubric: 'construction',
      value: -80,
      reason: 'Revisão',
      baseValue: -100,
      recordedBy: 'u1',
      now,
    });
  });

  it('recusa o empreendimento sem fluxo', async () => {
    const { equityAdjustmentService } = await import('../../services/equityAdjustmentService');
    repository.readBaseFlowValue.mockResolvedValue({ hasFlow: false, value: null });
    await expect(
      equityAdjustmentService.adjust(
        { instrumentId: 'i1', month: '2026-03', rubric: 'land', value: 1, reason: 'Revisão' },
        null,
      ),
    ).rejects.toMatchObject({ code: 'EMPREENDIMENTO_NAO_ENCONTRADO' });
    expect(repository.setFlowAdjustment).not.toHaveBeenCalled();
  });

  it('soltar um ajuste que não existe é erro esperado', async () => {
    const { equityAdjustmentService } = await import('../../services/equityAdjustmentService');
    repository.releaseFlowAdjustment.mockResolvedValue(0);
    await expect(
      equityAdjustmentService.release({ instrumentId: 'i1', month: '2026-03', rubric: 'land' }),
    ).rejects.toMatchObject({ code: 'AJUSTE_NAO_ENCONTRADO' });
  });
});
