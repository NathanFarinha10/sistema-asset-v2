import { describe, expect, it } from 'vitest';

import type { QuotaEvent } from '@shared/domain/quotaEvents';

import { evolutionPoints, payoutSummary } from '../../utils/fundEvolution';

const point = (
  date: string,
  quotaValue: number,
  quotaCount: number | null,
  source = 'xml_anbima',
) => ({
  date,
  quotaValue,
  quotaCount,
  netAssets: quotaCount === null ? null : quotaValue * quotaCount,
  source,
});

const event = (date: string, patch: Partial<QuotaEvent>): QuotaEvent => ({
  date,
  kind: 'amortizacao',
  amount: null,
  perQuota: null,
  factor: null,
  ...patch,
});

describe('evolução do PL e da cota', () => {
  it('corta no dia pedido e ordena por data', () => {
    const points = evolutionPoints(
      [point('2026-09-02', 1.1, 100), point('2026-09-01', 1, 100), point('2026-10-01', 1.2, 100)],
      '2026-09-30',
    );
    expect(points.map((p) => p.date)).toEqual(['2026-09-01', '2026-09-02']);
    expect(points[1]).toEqual({
      date: '2026-09-02',
      netAssets: 110.00000000000001,
      quotaValue: 1.1,
      source: 'xml_anbima',
    });
  });

  it('sem PL na carteira, o ponto fica com zero, e não some', () => {
    expect(evolutionPoints([point('2026-09-01', 1, null)], '2026-09-30')[0].netAssets).toBe(0);
  });
});

describe('pagamentos ao cotista no período', () => {
  const series = [point('2026-09-01', 1, 1000), point('2026-09-03', 0.9, 1000)];

  it('soma o total informado e o que sai do valor por cota × quantidade do dia', () => {
    const summary = payoutSummary(
      [
        event('2026-09-01', { amount: 500 }),
        event('2026-09-03', { kind: 'rendimento', perQuota: 0.1 }),
      ],
      series,
      '2026-09-30',
    );
    expect(summary).toEqual({ count: 2, total: 600, unpriced: 0 });
  });

  it('evento em dia sem carteira usa a quantidade da carteira seguinte', () => {
    expect(
      payoutSummary([event('2026-09-02', { perQuota: 0.5 })], series, '2026-09-30').total,
    ).toBe(500);
  });

  it('grupamento não é pagamento; evento depois do dia não entra', () => {
    const summary = payoutSummary(
      [
        event('2026-09-01', { kind: 'grupamento', factor: 20 }),
        event('2026-10-01', { amount: 99 }),
      ],
      series,
      '2026-09-30',
    );
    expect(summary).toEqual({ count: 0, total: 0, unpriced: 0 });
  });

  it('sem total nem como chegar a ele, conta o evento mas o deixa fora do total', () => {
    expect(payoutSummary([event('2026-09-01', {})], series, '2026-09-30')).toEqual({
      count: 1,
      total: 0,
      unpriced: 1,
    });
  });
});
