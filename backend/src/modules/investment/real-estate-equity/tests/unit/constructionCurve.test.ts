import { describe, expect, it } from 'vitest';

import { emptyFlowRow, type FlowRow } from '../../utils/cashFlow';
import {
  consolidateConstruction,
  constructionCurve,
  projectTimeline,
} from '../../utils/constructionCurve';

const row = (month: string, over: Partial<FlowRow> = {}): FlowRow => ({
  ...emptyFlowRow(month),
  ...over,
});

describe('curva de obra', () => {
  // O desenho do Santuá, encolhido: obra de 2025-01 a 2025-03 e pós-obra (assistência técnica)
  // anos depois, que na planilha se arrasta até 2032.
  const withPost = [
    row('2024-12', { event: 'Lançamento' }),
    row('2025-01', {
      event: 'Início Obra',
      construction: -100,
      constructionFee: -10,
      constructionCost: -110,
    }),
    row('2025-02', { construction: -300, constructionFee: -10, constructionCost: -310 }),
    row('2025-03', {
      event: 'Fim Obra',
      construction: -100,
      constructionFee: -10,
      constructionCost: -110,
    }),
    row('2025-04', { event: 'Entrega' }),
    row('2027-06', { postConstruction: -25, constructionCost: -25 }),
    row('2030-01', { postConstruction: -25, constructionCost: -25 }),
  ];

  it('a curva é a linha de obra, e fecha 100% quando a obra acaba', () => {
    // Pelo custo cheio a curva só chegaria a 100% em 2030, anos depois de as chaves saírem.
    const curve = constructionCurve(withPost, '2030-06');
    expect(curve.basis).toBe('construction');
    expect(curve.total).toBe(500);
    expect(curve.points.find((p) => p.month === '2025-03')?.pct).toBeCloseTo(100);
    expect(curve.end).toBe('2025-03');
  });

  it('pós-obra é reportado à parte, com a data até onde vai', () => {
    const curve = constructionCurve(withPost, '2025-02');
    expect(curve.postConstructionTotal).toBe(50);
    expect(curve.postConstructionEnd).toBe('2030-01');
    expect(curve.constructionFeeTotal).toBe(30);
  });

  it('sem as parcelas lançadas, a base é o custo cheio', () => {
    // Cinco projetos legados só têm o custo de obra: ali não há como separar.
    const legacy = [
      row('2025-01', { constructionCost: -200 }),
      row('2025-02', { constructionCost: -300 }),
    ];
    const curve = constructionCurve(legacy, '2025-02');
    expect(curve.basis).toBe('construction_cost');
    expect(curve.total).toBe(500);
    expect(curve.points[0].pct).toBeCloseTo(40);
  });

  it('estorno não faz a obra andar para trás', () => {
    const curve = constructionCurve(
      [row('2025-01', { construction: -300 }), row('2025-02', { construction: 100 })],
      '2025-02',
    );
    expect(curve.total).toBe(400);
    expect(curve.points[1].pct).toBeGreaterThan(curve.points[0].pct);
  });

  it('início, fim, duração e pico saem dos meses com obra', () => {
    const curve = constructionCurve(withPost, '2025-02');
    expect(curve.start).toBe('2025-01');
    expect(curve.end).toBe('2025-03');
    expect(curve.durationMonths).toBe(3); // três meses de obra, contando as duas pontas
    expect(curve.peak).toEqual({ month: '2025-02', value: 300 });
  });

  it('hoje é o último mês decorrido, e diz a fase', () => {
    expect(constructionCurve(withPost, '2025-02').today?.pct).toBeCloseTo(80);
    expect(constructionCurve(withPost, '2024-12').today?.phase).toBe('pre');
    expect(constructionCurve(withPost, '2025-02').today?.phase).toBe('construction');
    expect(constructionCurve(withPost, '2026-01').today?.phase).toBe('post');
    // Antes da planilha não há ponto.
    expect(constructionCurve(withPost, '2020-01').today).toBeNull();
  });

  it('marco repetido entra uma vez só, na primeira aparição', () => {
    // Cidade Verde repete "Obra" em 24 meses seguidos.
    const repeated = [
      row('2025-01', { event: 'Obra', construction: -100 }),
      row('2025-02', { event: 'Obra', construction: -100 }),
      row('2025-03', { event: 'obra', construction: -100 }),
      row('2025-06', { event: 'Habite-se' }),
    ];
    const curve = constructionCurve(repeated, '2025-06');
    expect(curve.milestones).toHaveLength(2);
    expect(curve.milestones.map((m) => m.month)).toEqual(['2025-01', '2025-06']);
    expect(curve.milestones[1].kind).toBe('delivery'); // habite-se é entrega
  });

  it('o marco é classificado sem depender de acento ou caixa', () => {
    const variants = [
      row('2025-01', { event: 'Início obra' }),
      row('2025-02', { event: 'INICIO DAS OBRAS' }),
      row('2025-03', { event: 'Fim Obra' }),
      row('2025-04', { event: 'Lançamento' }),
      row('2025-05', { event: 'Liberação FCT' }),
    ];
    expect(constructionCurve(variants, '2025-05').milestones.map((m) => m.kind)).toEqual([
      'construction_start',
      'construction_start',
      'construction_end',
      'launch',
      'other',
    ]);
  });

  it('projeto sem obra lançada não quebra nem inventa curva', () => {
    const curve = constructionCurve([row('2025-01')], '2025-01');
    expect(curve.total).toBe(0);
    expect(curve.start).toBeNull();
    expect(curve.durationMonths).toBe(0);
    expect(curve.peak).toBeNull();
    expect(curve.points[0].pct).toBe(0);
  });
});

describe('curva de obra consolidada do book', () => {
  const projectA = [row('2025-01', { construction: -100 }), row('2025-02', { construction: -300 })];
  const projectB = [row('2025-02', { construction: -200 }), row('2025-03', { construction: -200 })];
  const series = [
    { curve: constructionCurve(projectA, '2025-02'), stakePct: 100, name: 'A' },
    { curve: constructionCurve(projectB, '2025-02'), stakePct: 50, name: 'B' },
  ];

  it('a obra entra na fatia alocada, como o VGV e o capital', () => {
    expect(consolidateConstruction(series, '2025-02').total).toBe(400 + 200); // A inteiro e metade de B
  });

  it('os meses se sobrepõem no calendário, não em fila', () => {
    const consolidated = consolidateConstruction(series, '2025-02');
    expect(consolidated.points.map((p) => p.month)).toEqual(['2025-01', '2025-02', '2025-03']);
    expect(consolidated.points[1].monthly).toBe(400); // 300 de A + metade dos 200 de B
    expect(consolidated.peak?.month).toBe('2025-02');
  });

  it('o executado do book é sobre o total do book', () => {
    expect(consolidateConstruction(series, '2025-02').todayPct).toBeCloseTo((500 / 600) * 100);
  });

  it('projeto com curva pelo custo cheio é nomeado, para a tela avisar', () => {
    const legacy = [row('2025-01', { constructionCost: -100 })];
    const consolidated = consolidateConstruction(
      [...series, { curve: constructionCurve(legacy, '2025-02'), stakePct: 100, name: 'Legado' }],
      '2025-02',
    );
    expect(consolidated.fullCostProjects).toEqual(['Legado']);
  });

  it('book vazio não quebra', () => {
    const consolidated = consolidateConstruction([], '2025-02');
    expect(consolidated.total).toBe(0);
    expect(consolidated.start).toBeNull();
    expect(consolidated.todayPct).toBeNull();
  });
});

describe('linha do tempo do projeto', () => {
  const base = { projectId: 'a', name: 'Projeto A', stakePct: 100, status: 'obras' };
  const flow = [
    row('2024-10', { event: 'Lançamento', land: -500 }),
    row('2025-01', { event: 'Início Obra', construction: -300, financingDrawdown: 200 }),
    row('2025-02', { construction: -300, financingDrawdown: 300 }),
    row('2025-06', { event: 'Entrega', financingRepayment: -200 }),
    row('2025-08', { financingRepayment: -300, unitRevenue: 1200 }),
    row('2026-01'), // mês vazio no fim da planilha
  ];

  it('o financiamento vai da primeira liberação à última amortização', () => {
    const t = projectTimeline(base, flow, '2025-03');
    expect(t.financingStart).toBe('2025-01');
    expect(t.financingEnd).toBe('2025-08');
    expect(t.financingMonths).toBe(8);
    expect(t.financingDrawn).toBe(500);
    expect(t.financingRepaid).toBe(500);
  });

  it('o desligamento é a quitação, não a última liberação', () => {
    expect(projectTimeline(base, flow, '2025-03').payoffMonth).toBe('2025-08');
  });

  it('sem amortização lançada não há desligamento a mostrar', () => {
    // O banco parou de liberar, mas a planilha não diz quando a dívida acabou.
    const withoutRepayment = flow.filter((r) => !r.financingRepayment);
    const t = projectTimeline(base, withoutRepayment, '2025-03');
    expect(t.payoffMonth).toBeNull();
    expect(t.financingEnd).toBe('2025-02'); // a janela termina na última liberação conhecida
  });

  it('a janela do projeto ignora o mês vazio do fim da planilha', () => {
    const t = projectTimeline(base, flow, '2025-03');
    expect(t.start).toBe('2024-10');
    expect(t.end).toBe('2025-08');
  });

  it('marcos e obra vêm da mesma leitura da curva', () => {
    const t = projectTimeline(base, flow, '2025-03');
    expect(t.launch).toBe('2024-10');
    expect(t.delivery).toBe('2025-06');
    expect(t.constructionStart).toBe('2025-01');
    expect(t.constructionEnd).toBe('2025-02');
    expect(t.constructionTotal).toBe(600);
    expect(t.constructionPctToday).toBe(100);
  });

  it('o crédito se divide na última liberação e na primeira amortização', () => {
    const t = projectTimeline(base, flow, '2025-03');
    expect(t.drawdownEnd).toBe('2025-02');
    expect(t.repaymentStart).toBe('2025-06');
  });

  it('o previsto é a obra acumulada de cada mês da janela de obra', () => {
    const t = projectTimeline(base, flow, '2025-03');
    expect(t.plannedCurve).toEqual([
      { month: '2025-01', pct: 50 },
      { month: '2025-02', pct: 100 },
    ]);
  });

  it('o realizado é a última medição de cada mês até o mês de referência, e o desvio é em pontos', () => {
    const measured = [
      { date: '2025-01-10', constructionPct: 30 },
      { date: '2025-01-28', constructionPct: 40 },
      { date: '2025-02-10', constructionPct: 85 },
      { date: '2025-02-15', constructionPct: null },
      { date: '2025-06-01', constructionPct: 99 }, // depois da referência: não conta
    ];
    const t = projectTimeline(base, flow, '2025-03', measured);
    expect(t.measuredCurve).toEqual([
      { month: '2025-01', pct: 40 },
      { month: '2025-02', pct: 85 },
    ]);
    expect(t.constructionPctMeasured).toBe(85);
    // Previsto em 2025-02: 100%. Realizado: 85%. A obra está 15 pontos atrás.
    expect(t.constructionDeviation).toBe(-15);
  });

  it('sem medição não há realizado nem desvio, e a tela só mostra o previsto', () => {
    const t = projectTimeline(base, flow, '2025-03');
    expect(t.measuredCurve).toEqual([]);
    expect(t.constructionPctMeasured).toBeNull();
    expect(t.constructionDeviation).toBeNull();
  });
});
