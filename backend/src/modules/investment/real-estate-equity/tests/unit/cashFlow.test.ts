import { describe, expect, it } from 'vitest';

import {
  computeFlowSeries,
  emptyFlowRow,
  flowAfterFinancing,
  flowBeforeFinancing,
  netSales,
  netUnitsSold,
  parcelDivergence,
  projectionFromFlow,
  revenue,
  totalCosts,
  type FlowRow,
} from '../../utils/cashFlow';

const row = (month: string, over: Partial<FlowRow> = {}): FlowRow => ({
  ...emptyFlowRow(month),
  ...over,
});

describe('fórmulas da grade de fluxo', () => {
  // Os números vêm da linha 277 da aba 4.1 (Uniq), agosto de 2026: a mesma linha de onde as
  // fórmulas foram lidas da planilha.
  const uniq = row('2026-08', {
    unitsSold: 1,
    grossSales: 1_471_274,
    unitRevenue: 698_919,
    inventory: 24_276,
    taxes: -58_143,
    constructionFee: -221_146,
    postConstruction: -42_349,
    construction: -2_778_865,
    constructionCost: -3_042_359,
    land: -366_376,
    managementFeeInvested: -50_000,
    managementFeePartner: -150_000,
    managementFee: -200_000,
    development: -99_434,
    marketing: -27_760,
    commercial: -6_811,
    financingDrawdown: 2_746_998,
    financingRepayment: 0,
    financingExpenses: -418_153,
  });

  it('reproduz a linha real da planilha', () => {
    // Tolerância de R$ 2: as entradas foram copiadas já arredondadas ao real.
    expect(Math.abs(revenue(uniq) - 723_195)).toBeLessThanOrEqual(2); // R
    expect(Math.abs(totalCosts(uniq) - -3_800_884)).toBeLessThanOrEqual(2); // AP
    expect(Math.abs(flowBeforeFinancing(uniq) - -3_077_689)).toBeLessThanOrEqual(2); // AR
    expect(Math.abs(flowAfterFinancing(uniq) - -748_844)).toBeLessThanOrEqual(2); // AZ
  });

  it('o total de gastos usa o total de obra, não as parcelas', () => {
    // Projeto legado: parcelas vazias, custo cheio. Somar parcelas zeraria o custo.
    expect(totalCosts(row('2025-01', { constructionCost: -56_012_401 }))).toBe(-56_012_401);
  });

  it('as parcelas não entram na soma (só o total), nem a taxa de gestão detalhada', () => {
    const detailed = row('2025-01', {
      constructionCost: -100,
      constructionFee: -30,
      postConstruction: -20,
      construction: -50,
      managementFee: -10,
      managementFeeInvested: -4,
      managementFeePartner: -6,
    });
    expect(totalCosts(detailed)).toBe(-110);
  });

  it('custo positivo é estorno, não saída', () => {
    // Crédito de imposto no Uniq em 10/2026: valor legítimo, não erro de digitação.
    const credit = row('2026-10', { taxes: 3_047, constructionCost: -1_877_749 });
    expect(totalCosts(credit)).toBe(-1_874_702);
  });

  it('distratos entram com o próprio sinal', () => {
    const r = row('2025-01', {
      unitsSold: 10,
      unitsCancelled: -3,
      grossSales: 1000,
      cancelledSales: -250,
    });
    expect(netUnitsSold(r)).toBe(7);
    expect(netSales(r)).toBe(750);
  });

  it('o saldo mensal soma a liberação, a amortização e as despesas financeiras', () => {
    const r = row('2025-01', {
      unitRevenue: 1000,
      constructionCost: -600,
      financingDrawdown: 200,
      financingRepayment: -50,
      financingExpenses: -30,
    });
    expect(flowBeforeFinancing(r)).toBe(400);
    expect(flowAfterFinancing(r)).toBe(520);
  });

  it('parcela que não soma o total é sinalizada', () => {
    const right = row('2025-01', {
      constructionCost: -100,
      constructionFee: -30,
      postConstruction: -20,
      construction: -50,
    });
    expect(parcelDivergence(right, 'constructionCost')).toBeNull();

    const wrong = row('2025-01', {
      constructionCost: -100,
      constructionFee: -30,
      construction: -50,
    });
    expect(parcelDivergence(wrong, 'constructionCost')).toBeCloseTo(20);

    // Sem parcela lançada não há o que conferir.
    expect(
      parcelDivergence(row('2025-01', { constructionCost: -100 }), 'constructionCost'),
    ).toBeNull();
  });
});

describe('colunas acumuladas da grade', () => {
  const series = [
    row('2025-02', { constructionCost: -400, financingDrawdown: 300 }),
    row('2025-01', { constructionCost: -600, financingDrawdown: 500 }),
    row('2025-03', { unitRevenue: 2000, financingRepayment: -800 }),
  ];

  it('acumula em ordem de calendário, não de entrada', () => {
    const s = computeFlowSeries(series);
    expect(s.map((x) => x.month)).toEqual(['2025-01', '2025-02', '2025-03']);
    expect(s.map((x) => x.cumulativeBefore)).toEqual([-600, -1000, 1000]);
    expect(s.map((x) => x.cumulativeAfter)).toEqual([-100, -200, 1000]);
  });

  it('a evolução de obra é o custo acumulado sobre o custo total', () => {
    const s = computeFlowSeries(series);
    expect(s[0].constructionProgress).toBeCloseTo(0.6); // 600 de 1000
    expect(s[1].constructionProgress).toBeCloseTo(1.0);
    expect(s[2].constructionProgress).toBeCloseTo(1.0); // sem obra no mês, segue cheia
  });

  it('projeto sem custo de obra não divide por zero', () => {
    const s = computeFlowSeries([row('2025-01', { unitRevenue: 100 })]);
    expect(s[0].constructionProgress).toBe(0);
  });

  it('série vazia devolve série vazia', () => {
    expect(computeFlowSeries([])).toEqual([]);
  });
});

describe('a projeção derivada das rubricas', () => {
  it('reproduz antes e após o financiamento mês a mês, em ordem de calendário', () => {
    const projection = projectionFromFlow([
      row('2025-02', { unitRevenue: 500, financingRepayment: -200 }),
      row('2025-01', { constructionCost: -300, financingDrawdown: 100 }),
    ]);
    expect(projection).toEqual([
      { month: '2025-01', beforeFinancing: -300, afterFinancing: -200 },
      { month: '2025-02', beforeFinancing: 500, afterFinancing: 300 },
    ]);
  });
});
