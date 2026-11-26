import { describe, expect, it } from 'vitest';

import { indexReturn, type Quote } from '@shared/domain/marketIndex';

import {
  lastBusinessDayOf,
  monthlyFromDaily,
  monthlyInflation,
  yearsFromMonthly,
} from '../../utils/monthly';

// Calendário de teste: só sábado e domingo são dias não úteis.
const weekday = (iso: string) => {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return day !== 0 && day !== 6;
};

const businessDaysOf = (month: string, value: number, until?: string): Quote[] => {
  const out: Quote[] = [];
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0));
  for (let d = new Date(`${month}-01T00:00:00Z`); d <= last; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    if (weekday(iso) && (!until || iso <= until)) out.push({ date: iso, value });
  }
  return out;
};

describe('inflação mensal', () => {
  it('cada ponto é a variação do mês dele, em ordem', () => {
    const quotes: Quote[] = [
      { date: '2026-02-01', value: 0.3 },
      { date: '2026-01-01', value: 0.5 },
    ];
    expect(monthlyInflation(quotes)).toEqual([
      { month: '2026-01', value: 0.5, partial: false, lastDate: null },
      { month: '2026-02', value: 0.3, partial: false, lastDate: null },
    ]);
  });
});

describe('CDI mensal', () => {
  it('o mês é o produto de (1 + taxa) dos dias do mês, como o retorno do índice', () => {
    const quotes = [...businessDaysOf('2026-09', 0.05), ...businessDaysOf('2026-10', 0.04)];
    const months = monthlyFromDaily(quotes, weekday);
    expect(months.map((m) => m.month)).toEqual(['2026-09', '2026-10']);
    const expected = indexReturn('taxa_diaria', quotes, '2026-08-31', '2026-09-30') * 100;
    expect(months[0]?.value).toBeCloseTo(expected, 10);
  });

  it('só o último mês pode ser parcial, e traz o último dia com taxa', () => {
    const quotes = [
      ...businessDaysOf('2026-10', 0.04),
      ...businessDaysOf('2026-11', 0.04, '2026-11-12'),
    ];
    const months = monthlyFromDaily(quotes, weekday);
    expect(months[0]).toMatchObject({ month: '2026-10', partial: false });
    expect(months[1]).toMatchObject({ month: '2026-11', partial: true, lastDate: '2026-11-12' });
  });

  it('o mês fechado até o último dia útil não é parcial', () => {
    const months = monthlyFromDaily(businessDaysOf('2026-11', 0.04), weekday);
    expect(months[0]?.partial).toBe(false);
  });

  it('o último dia útil pula o fim de semana', () => {
    // 30/11/2025 é domingo.
    expect(lastBusinessDayOf('2025-11', weekday)).toBe('2025-11-28');
    expect(lastBusinessDayOf('2026-11', weekday)).toBe('2026-11-30');
  });
});

describe('acumulado do ano', () => {
  it('compõe os meses do ano que existem e marca o ano com mês parcial', () => {
    const years = yearsFromMonthly([
      { month: '2025-11', value: 1, partial: false, lastDate: null },
      { month: '2025-12', value: 2, partial: false, lastDate: null },
      { month: '2026-01', value: 1, partial: false, lastDate: null },
      { month: '2026-02', value: 1, partial: true, lastDate: '2026-02-10' },
    ]);
    expect(years).toHaveLength(2);
    expect(years[0]).toMatchObject({ year: 2025, months: 2, partial: false });
    expect(years[0]?.value).toBeCloseTo((1.01 * 1.02 - 1) * 100, 10);
    expect(years[1]).toMatchObject({ year: 2026, months: 2, partial: true });
    expect(years[1]?.value).toBeCloseTo((1.01 * 1.01 - 1) * 100, 10);
    expect(yearsFromMonthly([])).toEqual([]);
  });
});
