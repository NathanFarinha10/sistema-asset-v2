import { describe, expect, it } from 'vitest';

import { daysBehind, fundTotal, type ClassPosition } from '../../utils/fundSummary';

const at = (date: string, netAssets: number): ClassPosition => ({
  positionId: `p-${date}-${netAssets}`,
  date,
  source: 'xml_anbima',
  reconstruction: false,
  netAssets,
  quotaValue: 1,
  quotaCount: netAssets,
  reconciled: true,
});

describe('PL do fundo a partir das classes', () => {
  it('soma as classes quando todas estão no mesmo dia', () => {
    expect(fundTotal([at('2026-08-25', 100), at('2026-08-25', 50)])).toEqual({
      netAssets: 150,
      date: '2026-08-25',
      gap: null,
    });
  });

  it('classes em dias diferentes não se somam', () => {
    expect(fundTotal([at('2026-08-25', 100), at('2026-09-24', 50)])).toEqual({
      netAssets: null,
      date: null,
      gap: 'datas_diferentes',
    });
  });

  it('classe ainda sem carteira deixa o total em aberto; fundo sem carteira também', () => {
    expect(fundTotal([at('2026-08-25', 100), null]).gap).toBe('classe_sem_carteira');
    expect(fundTotal([]).gap).toBe('sem_carteira');
    expect(fundTotal([null]).gap).toBe('sem_carteira');
  });

  it('dias corridos desde a última carteira', () => {
    expect(daysBehind('2026-09-24', '2026-11-05')).toBe(42);
    expect(daysBehind('2026-11-05', '2026-11-05')).toBe(0);
  });
});
