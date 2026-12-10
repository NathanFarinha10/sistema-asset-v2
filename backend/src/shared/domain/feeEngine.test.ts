import { describe, expect, it } from 'vitest';

import { dailyFee, monthFees, type DayNetAssets } from './feeEngine';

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

  it('na base 252 cada dia útil apropria um dia', () => {
    const result = monthFees(days, '2026-02', config);
    expect(result.days.map((d) => d.accrualDays)).toEqual([1, 1]);
    expect(result.accrualDays).toBe(2);
  });

  it('mês sem carteira devolve zero sem quebrar', () => {
    const result = monthFees(days, '2026-05', config);
    expect(result.days).toHaveLength(0);
    expect(result.total).toBe(0);
    expect(result.effectiveAnnualPct).toBe(0);
  });
});

describe('taxas em dias corridos (bases 360 e 365)', () => {
  // Outubro/2026: começa numa quinta e termina num sábado. PL constante de R$ 3.650.000.
  const businessDays = [
    '2026-09-30',
    '2026-10-01',
    '2026-10-02',
    '2026-10-05',
    '2026-10-06',
    '2026-10-07',
    '2026-10-08',
    '2026-10-09',
    '2026-10-13',
    '2026-10-14',
    '2026-10-15',
    '2026-10-16',
    '2026-10-19',
    '2026-10-20',
    '2026-10-21',
    '2026-10-22',
    '2026-10-23',
    '2026-10-26',
    '2026-10-27',
    '2026-10-28',
    '2026-10-29',
    '2026-10-30',
  ];
  const flat = businessDays.map((date) => ({ date, netAssets: 3_650_000 }));
  const config = { administrationPct: 1, managementPct: null, base: 365 as const };

  it('a segunda leva sábado, domingo e ela mesma; o feriado entra no dia seguinte', () => {
    const result = monthFees(flat, '2026-10', config);
    const byDate = Object.fromEntries(result.days.map((d) => [d.date, d.accrualDays]));
    expect(byDate['2026-10-05']).toBe(3);
    expect(byDate['2026-10-13']).toBe(4);
    expect(byDate['2026-10-06']).toBe(1);
  });

  it('o fim de semana que fecha o mês fica no último dia útil do mês', () => {
    const result = monthFees(flat, '2026-10', config);
    expect(result.days.at(-1)).toMatchObject({ date: '2026-10-30', accrualDays: 2 });
    expect(result.accrualDays).toBe(31);
    expect(result.administrationTotal).toBeCloseTo((3_650_000 * 0.01 * 31) / 365, 8);
  });

  it('cada dia corrido usa o último PL anterior a ele', () => {
    const changing = flat.map((d) =>
      d.date === '2026-10-02' ? { ...d, netAssets: 7_300_000 } : d,
    );
    const monday = monthFees(changing, '2026-10', config).days.find((d) => d.date === '2026-10-05');
    expect(monday).toMatchObject({ baseDate: '2026-10-02', baseNetAssets: 7_300_000 });
    expect(monday?.administration).toBeCloseTo((7_300_000 * 0.01 * 3) / 365, 8);
  });

  it('o custo efetivo anualizado volta à taxa do regulamento', () => {
    expect(monthFees(flat, '2026-10', config).effectiveAnnualPct).toBeCloseTo(1, 8);
  });

  it('mês com a carteira cortada no início não apropria os dias sem PL no último dia', () => {
    // FII HGI ATIV, julho/2026: PL só até o dia 3. Antes, o dia 3 levava 29 dias corridos.
    const partial = ['2026-06-30', '2026-07-01', '2026-07-02', '2026-07-03'].map((date) => ({
      date,
      netAssets: 3_650_000,
    }));
    const result = monthFees(partial, '2026-07', config);
    expect(result.days.map((d) => d.accrualDays)).toEqual([1, 1, 1]);
    expect(result.accrualDays).toBe(3);
    expect(result.administrationTotal).toBeCloseTo((3_650_000 * 0.01 * 3) / 365, 8);
    expect(result.effectiveAnnualPct).toBeCloseTo(1, 8);
  });

  it('o intervalo de até 4 dias no fim do mês ainda é apropriado', () => {
    // Agosto/2026 termina numa segunda (31); o último PL é a sexta 28: sábado, domingo e segunda.
    const closing = ['2026-07-31', '2026-08-03', '2026-08-04', '2026-08-28'].map((date) => ({
      date,
      netAssets: 3_650_000,
    }));
    const result = monthFees(closing, '2026-08', config);
    expect(result.days.at(-1)).toMatchObject({ date: '2026-08-28', accrualDays: 27 });
    expect(result.accrualDays).toBe(31);
  });
});
