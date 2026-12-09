import { describe, expect, it } from 'vitest';

import { aumEvolution, fundConcentration, managerGrowth } from '../../utils/aumEvolution';

const points = [
  { fundId: 'F1', classId: 'C1', date: '2026-01-20', netAssets: 100 },
  { fundId: 'F1', classId: 'C1', date: '2026-03-10', netAssets: 130 },
  { fundId: 'F2', classId: 'C2', date: '2026-02-05', netAssets: 50 },
  { fundId: 'F3', classId: 'C3', date: '2026-02-25', netAssets: 20 },
];
const managerOf = (fundId: string) => (fundId === 'F3' ? 'B' : 'A');

describe('evolução do AUM', () => {
  const series = aumEvolution(points, ['2026-01-31', '2026-02-28', '2026-03-31'], managerOf);

  it('é a carteira vigente de cada classe somada em cada data', () => {
    expect(series.map((p) => p.aum)).toEqual([100, 170, 200]);
  });

  it('divide por gestora, e a soma das gestoras é o AUM', () => {
    expect(Object.fromEntries(series[1].byManager)).toEqual({ A: 150, B: 20 });
    expect(Object.fromEntries(series[2].byManager)).toEqual({ A: 180, B: 20 });
  });

  it('antes da primeira carteira não há AUM', () => {
    const [early] = aumEvolution(points, ['2025-12-31'], managerOf);
    expect(early.aum).toBeNull();
    expect(early.byManager.size).toBe(0);
  });
});

describe('crescimento por gestora', () => {
  const [jan, , mar] = aumEvolution(points, ['2026-01-31', '2026-02-28', '2026-03-31'], managerOf);

  it('compara com a data anterior; gestora que ainda não existia fica sem variação', () => {
    const growth = managerGrowth(mar, jan);
    expect(growth.find((g) => g.key === 'A')).toMatchObject({
      current: 180,
      previous: 100,
      pct: 80,
    });
    expect(growth.find((g) => g.key === 'B')).toMatchObject({
      current: 20,
      previous: null,
      pct: null,
    });
  });

  it('sem data anterior, ninguém tem variação', () => {
    expect(managerGrowth(mar, null).every((g) => g.pct === null)).toBe(true);
  });
});

describe('concentração dos fundos', () => {
  it('traz o maior fundo e a soma dos três maiores', () => {
    const c = fundConcentration([
      { fundName: 'B', pct: 20 },
      { fundName: 'A', pct: 50 },
      { fundName: 'C', pct: 10 },
      { fundName: 'D', pct: 20 },
    ]);
    expect(c.largest).toEqual({ name: 'A', pct: 50 });
    expect(c.topThreePct).toBe(90);
    expect(c.funds).toBe(4);
  });

  it('sem fundos, não há maior', () => {
    expect(fundConcentration([])).toEqual({ largest: null, topThreePct: 0, funds: 0 });
  });
});
