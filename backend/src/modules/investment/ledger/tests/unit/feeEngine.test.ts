import { describe, expect, it } from 'vitest';

import { dailyFee, monthFees, type DayNetAssets } from '../../utils/feeEngine';

/** Os 8 testes de `taxas-fundo` do sistema anterior (pacote livro-e-cota-gerencial). */
describe('taxas de administração e gestão', () => {
  it('a taxa do dia é linear sobre a base', () => {
    expect(dailyFee(1_000_000, 1, 252)).toBeCloseTo((1_000_000 * 0.01) / 252, 10);
  });

  it('taxa não cadastrada não cobra nada', () => {
    expect(dailyFee(1_000_000, null, 252)).toBe(0);
  });

  it('PL zerado ou negativo não gera taxa', () => {
    expect(dailyFee(0, 1, 252)).toBe(0);
    expect(dailyFee(-500, 1, 252)).toBe(0);
  });

  const days: DayNetAssets[] = [
    { date: '2026-01-30', netAssets: 1_000_000 },
    { date: '2026-02-02', netAssets: 1_010_000 },
    { date: '2026-02-03', netAssets: 1_020_000 },
  ];
  const config = { administrationPct: 1, managementPct: 0.5, base: 252 as const };

  it('cada dia se apropria sobre o PL do dia anterior, inclusive o do mês passado', () => {
    const result = monthFees(days, '2026-02', config);
    expect(result.days).toHaveLength(2);
    expect(result.days[0]).toMatchObject({ baseDate: '2026-01-30', baseNetAssets: 1_000_000 });
    expect(result.days[1].baseNetAssets).toBe(1_010_000);
  });

  it('adm e gestão somam e acumulam', () => {
    const result = monthFees(days, '2026-02', config);
    expect(result.administrationTotal).toBeCloseTo(((1_000_000 + 1_010_000) * 0.01) / 252, 8);
    expect(result.managementTotal).toBeCloseTo(((1_000_000 + 1_010_000) * 0.005) / 252, 8);
    expect(result.days[1].totalAccrued).toBeCloseTo(result.total, 8);
  });

  it('o custo efetivo anualizado volta à taxa do regulamento', () => {
    expect(monthFees(days, '2026-02', config).effectiveAnnualPct).toBeCloseTo(1.5, 6);
  });

  it('dia sem PL anterior é reportado, não pulado em silêncio', () => {
    const result = monthFees([{ date: '2026-02-02', netAssets: 1_000_000 }], '2026-02', config);
    expect(result.daysWithoutBase).toEqual(['2026-02-02']);
    expect(result.total).toBe(0);
  });

  it('mês sem carteira devolve zero sem quebrar', () => {
    const result = monthFees(days, '2026-05', config);
    expect(result.days).toHaveLength(0);
    expect(result.total).toBe(0);
    expect(result.effectiveAnnualPct).toBe(0);
  });
});
