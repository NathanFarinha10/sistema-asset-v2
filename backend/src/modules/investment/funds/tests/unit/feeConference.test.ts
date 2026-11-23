import { describe, expect, it } from 'vitest';

import { monthFees } from '@shared/domain/feeEngine';

import { conferFees, impliedAnnualPct } from '../../utils/feeConference';

/** Dias úteis de agosto/2026 (de 03 a 31), todos com o mesmo PL. */
const businessDays = (month: string, last: number): string[] => {
  const out: string[] = [];
  for (let d = 1; d <= last; d += 1) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (weekday !== 0 && weekday !== 6) out.push(date);
  }
  return out;
};

describe('taxa implícita da provisão', () => {
  const closing = { date: '2026-07-31', netAssets: 100_000_000 };
  const days = [
    closing,
    ...businessDays('2026-08', 31).map((date) => ({ date, netAssets: 100_000_000 })),
  ];
  const fees = monthFees(days, '2026-08', { administrationPct: 1, managementPct: null, base: 252 });

  it('volta à taxa cadastrada quando a provisão é a apropriação do mês', () => {
    // A taxa de 1% a.a. apropriada até o dia 31 é exatamente o que a provisão deveria ter.
    const provision = fees.administrationTotal;
    expect(impliedAnnualPct(provision, fees.days, '2026-08-31', 252)).toBeCloseTo(1, 9);
  });

  it('só conta os dias até a data do último XML', () => {
    const upTo = '2026-08-14';
    const accruedUntil = fees.days.filter((d) => d.date <= upTo).at(-1)!.administrationAccrued;
    expect(impliedAnnualPct(accruedUntil, fees.days, upTo, 252)).toBeCloseTo(1, 9);
  });

  it('sem PL de base não vira número', () => {
    expect(impliedAnnualPct(1000, [], '2026-08-31', 252)).toBeNull();
  });

  it('a conferência põe a diferença contra a taxa cadastrada', () => {
    // Caso do Xeque-Mate no pacote: cadastro de 2,05%, provisão de 0,995% implícito.
    const provision = fees.administrationTotal * 0.995;
    const [row] = conferFees(
      [{ code: '34', value: provision }],
      fees.days,
      '2026-08-31',
      252,
      2.05,
    );
    expect(row.impliedPct).toBeCloseTo(0.995, 9);
    expect(row.differencePct).toBeCloseTo(0.995 - 2.05, 9);
  });

  it('sem taxa cadastrada, mostra a implícita e não inventa diferença', () => {
    const [row] = conferFees(
      [{ code: '8', value: fees.administrationTotal }],
      fees.days,
      '2026-08-31',
      252,
      null,
    );
    expect(row.impliedPct).toBeCloseTo(1, 9);
    expect(row.differencePct).toBeNull();
  });
});
