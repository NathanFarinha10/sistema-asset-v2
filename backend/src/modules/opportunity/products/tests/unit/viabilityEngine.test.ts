import { describe, expect, it } from 'vitest';

import {
  defaultAssumptions,
  horizonTotals,
  runProjection,
  type ProductAssumptions,
} from '../../utils/viabilityEngine';

/**
 * O gabarito é a simulação real "FIDC High Brave" (sistema anterior, 20/07/2026), com as
 * premissas como estão gravadas; os números vêm do pacote oportunidades (seção 5) e dos 11
 * testes de caracterização que ele trouxe. Os casos "defeito" travam a 1.0.0 e mostram o que a
 * 1.1.0 corrige.
 */

const TODAY = '2026-11-16';

const brave = (): ProductAssumptions => ({
  ...defaultAssumptions('FIDC', TODAY),
  horizonMonths: 48,
  startDate: '2026-08-01',
  classes: [
    {
      id: 'senior',
      kind: 'senior',
      name: 'Sênior',
      spread: 2.25,
      benchmark: 'CDI',
      inflowMonths: 0,
      monthlyInflow: 0,
      initialCapital: 18_000_000,
    },
    {
      id: 'mez',
      kind: 'mezanino',
      name: 'Mezanino',
      spread: 3.25,
      benchmark: 'CDI',
      inflowMonths: 0,
      monthlyInflow: 0,
      initialCapital: 6_000_000,
    },
    {
      id: 'sub',
      kind: 'subordinada',
      name: 'Subordinada',
      spread: 0,
      benchmark: 'CDI',
      inflowMonths: 0,
      monthlyInflow: 0,
      initialCapital: 6_000_000,
    },
  ],
  cdiAnnual: 14.25,
  ipcaAnnual: 4.64,
  assets: [
    {
      id: 'a1',
      name: 'Carteira Atual',
      spread: 16.34,
      weight: 24.1,
      lossRate: 2,
      yieldType: 'ipca_plus',
    },
    { id: 'a2', name: 'Pipeline', spread: 16, weight: 75.9, lossRate: 2, yieldType: 'ipca_plus' },
  ],
  allocationPct: 95,
  cashYieldPctCdi: 95,
  appreciationAnnual: 0,
  adminFeeAnnual: 0.18,
  managementFeeAnnual: 0.5,
  custodyFeeAnnual: 0.1,
  performanceFeePct: 0,
  performanceBenchmark: 'none',
  auditCostMonthly: 3_000,
  otherCostMonthly: 2_900,
  structuringCost: 0,
  distributeMonthly: false,
  payoutRatioPct: 95,
});

const near = (value: number, expected: number, tolerance: number) =>
  expect(Math.abs(value - expected)).toBeLessThanOrEqual(tolerance);

describe.each(['1.0.0', '1.1.0'] as const)(
  'FIDC High Brave (48 meses), metodologia %s',
  (version) => {
    const r = runProjection(brave(), version);

    it('PL final, captado e TIR do fundo', () => {
      near(r.summary.finalNetAssets, 56_279_314.53, 0.05);
      expect(r.summary.totalInflow).toBe(30_000_000);
      expect(r.summary.totalDistributed).toBe(0);
      near(r.summary.fundIrrAnnual, 0.174249, 1e-6);
      near(r.summary.annualReturn, 0.170326, 1e-6);
      near(r.summary.cumulativeReturn, 0.876, 1e-4);
    });

    it('a sênior e a mezanino recebem a meta; a subordinada fica com o resto', () => {
      const [sen, mez, sub] = r.summary.classes;
      near(sen.annualReturn, 0.165, 1e-9);
      near(mez.annualReturn, 0.175, 1e-9);
      near(sub.annualReturn, 0.181337, 1e-6);
      near(sen.finalQuota, 184.21, 0.01);
      near(mez.finalQuota, 190.61, 0.01);
      near(sub.finalQuota, 194.76, 0.01);
      near(sen.irrAnnual, 0.1688, 1e-4);
    });

    it('DRE do horizonte', () => {
      const t = horizonTotals(r);
      near(t.assetIncome, 29_919_770.84, 0.05);
      near(t.cashIncome, 1_058_948.62, 0.05);
      near(t.losses, -3_124_158.4, 0.05);
      near(t.totalExpense, 1_575_246.53, 0.05);
      near(t.netResult, 26_279_314.53, 0.05);
    });

    it('subordinação = (mezanino + subordinada) ÷ PL; CDI acumulado', () => {
      near(r.summary.finalSubordinationPct, 41.084793, 1e-5);
      near(r.summary.benchmarkCumulative, 0.7038, 1e-4);
    });

    it('taxa mensal é a equivalente composta da anual: a sênior a 16,5% chega a 116,5', () => {
      near(r.months[11].classes[0].quota, 116.5, 1e-6);
    });
  },
);

describe('regras e defeitos da 1.0.0 (como no sistema anterior)', () => {
  it('resultado negativo: sênior e mezanino ficam com zero e a subordinada absorve', () => {
    const a = { ...brave(), horizonMonths: 12 };
    a.assets = [{ id: 'x', name: 'Ruim', spread: 0, weight: 1, lossRate: 5, yieldType: 'fixed' }];
    const [sen, mez, sub] = runProjection(a, '1.0.0').summary.classes;
    expect(sub.annualReturn).toBeLessThan(0);
    near(sen.cumulativeReturn, 0, 1e-12);
    near(mez.cumulativeReturn, 0, 1e-12);
  });

  it('defeito: perda maior que a subordinada deixa o PL dela negativo, e a sênior nunca perde', () => {
    const a = brave();
    a.assets = [{ id: 'x', name: 'Ruim', spread: 0, weight: 1, lossRate: 30, yieldType: 'fixed' }];
    const r = runProjection(a, '1.0.0');
    const last = r.months[r.months.length - 1];
    expect(last.classes.find((c) => c.kind === 'subordinada')!.netAssets).toBeLessThan(0);
    near(last.classes.find((c) => c.kind === 'senior')!.quota, 100, 1e-9);
  });

  it('defeito: FII não tem perda de crédito, mesmo com perda informada', () => {
    const a = defaultAssumptions('FII', TODAY);
    a.assets = [
      { id: 'x', name: 'CRI', spread: 8, weight: 1, lossRate: 50, yieldType: 'ipca_plus' },
    ];
    expect(horizonTotals(runProjection(a, '1.0.0')).losses).toBe(0);
  });

  it('distribuição mensal tira da cota o percentual do resultado de cada classe', () => {
    const a = { ...defaultAssumptions('FII', TODAY), horizonMonths: 12 };
    const m1 = runProjection(a, '1.0.0').months[0];
    near(m1.distributions, m1.classes[0].result * 0.95, 1e-6);
  });

  it("defeito: o 'benchmark' do fundo é sempre o CDI, mesmo para FII de meta IPCA", () => {
    const a = { ...defaultAssumptions('FII', TODAY), horizonMonths: 12 };
    const s = runProjection(a, '1.0.0').summary;
    expect(s.benchmark).toBe('CDI');
    near(s.benchmarkCumulative, a.cdiAnnual / 100, 1e-9);
  });

  it("defeito: a performance é mensal sobre a margem antes das despesas, sem marca d'água", () => {
    const a = { ...defaultAssumptions('FII', TODAY), horizonMonths: 2 };
    const m = runProjection(a, '1.0.0').months[0];
    const plBefore = a.classes[0].initialCapital;
    const hurdle = plBefore * (Math.pow(1 + a.ipcaAnnual / 100, 1 / 12) - 1);
    near(m.performanceExpense, (m.financialMargin - hurdle) * 0.2, 1e-6);
  });
});

describe('correções da 1.1.0', () => {
  it('a perda além da subordinada passa para a mezanino e a sênior; nenhum PL fica negativo', () => {
    const a = brave();
    a.assets = [{ id: 'x', name: 'Ruim', spread: 0, weight: 1, lossRate: 30, yieldType: 'fixed' }];
    const r = runProjection(a, '1.1.0');
    const last = r.months[r.months.length - 1];
    const by = (kind: string) => last.classes.find((c) => c.kind === kind)!;
    expect(by('subordinada').netAssets).toBeGreaterThanOrEqual(-1e-6);
    expect(by('mezanino').netAssets).toBeGreaterThanOrEqual(-1e-6);
    expect(by('senior').quota).toBeLessThan(100);
  });

  it('a perda de crédito vale também no FII', () => {
    const a = defaultAssumptions('FII', TODAY);
    a.assets = [
      { id: 'x', name: 'CRI', spread: 8, weight: 1, lossRate: 5, yieldType: 'ipca_plus' },
    ];
    expect(horizonTotals(runProjection(a, '1.1.0')).losses).toBeLessThan(0);
  });

  it('o índice do FII de meta IPCA é o IPCA', () => {
    const a = { ...defaultAssumptions('FII', TODAY), horizonMonths: 12 };
    const s = runProjection(a, '1.1.0').summary;
    expect(s.benchmark).toBe('IPCA');
    near(s.benchmarkCumulative, a.ipcaAnnual / 100, 1e-9);
  });

  it("a performance desconta as demais despesas e respeita a marca d'água", () => {
    // Uma estruturação grande no mês 1 deixa o excesso negativo; o mês 2 só cobra depois de
    // compensar esse déficit.
    const a = { ...defaultAssumptions('FII', TODAY), horizonMonths: 3, structuringCost: 2_000_000 };
    const rate = Math.pow(1 + a.ipcaAnnual / 100, 1 / 12) - 1;
    const months = runProjection(a, '1.1.0').months;
    const plBefore = [a.classes[0].initialCapital, months[0].netAssets, months[1].netAssets];
    const base = months.map(
      (m, i) => m.financialMargin - (m.totalExpense - m.performanceExpense) - plBefore[i] * rate,
    );
    expect(base[0]).toBeLessThan(0);
    expect(months[0].performanceExpense).toBe(0);
    const accumulated = base[0] + base[1];
    near(months[1].performanceExpense, Math.max(0, accumulated) * 0.2, 1e-6);
    // A 1.0.0 cobraria no mês 2, sem olhar o déficit nem as despesas.
    expect(runProjection(a, '1.0.0').months[1].performanceExpense).toBeGreaterThan(
      months[1].performanceExpense,
    );
  });
});
