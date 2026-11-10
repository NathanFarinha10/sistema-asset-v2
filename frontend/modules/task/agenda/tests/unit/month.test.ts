import { describe, expect, it } from 'vitest';

import { monthLabel, monthRange, monthWeeks, parseMonth, shiftMonth } from '../../utils/month';

describe('mês da Agenda', () => {
  it('lê o mês da URL e cai no mês de hoje quando ele é inválido', () => {
    expect(parseMonth('2026-07', '2026-11-10')).toBe('2026-07');
    expect(parseMonth('2026-13', '2026-11-10')).toBe('2026-11');
    expect(parseMonth(null, '2026-11-10')).toBe('2026-11');
  });

  it('anda entre os meses, virando o ano', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-11', -4)).toBe('2026-07');
  });

  it('o intervalo do mês respeita o mês curto e o bissexto', () => {
    expect(monthRange('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(monthRange('2026-11')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  });

  it('a grade começa na segunda e não mostra dia de outro mês', () => {
    // 01/11/2026 é domingo: a primeira semana só tem o domingo.
    const weeks = monthWeeks('2026-11');
    expect(weeks[0]).toEqual([null, null, null, null, null, null, '2026-11-01']);
    expect(weeks[1][0]).toBe('2026-11-02');
    expect(weeks.at(-1)).toEqual(['2026-11-30', null, null, null, null, null, null]);
    expect(weeks.flat().filter(Boolean)).toHaveLength(30);
  });

  it('o nome do mês', () => {
    expect(monthLabel('2026-03')).toBe('março de 2026');
  });
});
