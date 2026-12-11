import { describe, expect, it } from 'vitest';

import { suggestAutoValues, type PortfolioFigures } from '../../utils/autoValues';

const figures = (over: Partial<PortfolioFigures>): PortfolioFigures => ({
  date: '2026-05-29',
  netAssets: 41189388.33,
  totalAssets: 41277977.36,
  receivables: 13789.57,
  payables: 102378.6,
  cash: 277977.36,
  ...over,
});

describe('suggestAutoValues', () => {
  it('tira o caixa da carteira e leva o a receber e o a pagar', () => {
    const out = suggestAutoValues({ current: figures({}), previous: null, netCapital: 0 });
    expect(out.pl_final).toBe(41189388.33);
    expect(out.ativos).toBeCloseTo(41000000, 2);
    expect(out.disponibilidades).toBe(277977.36);
    expect(out.a_receber).toBe(13789.57);
    expect(out.a_pagar).toBe(102378.6);
    expect(out.cf_saldo_final).toBe(277977.36);
  });

  it('sem a carteira anterior, não há PL inicial, caixa inicial nem resultado', () => {
    const out = suggestAutoValues({ current: figures({}), previous: null, netCapital: 500 });
    expect(out.pl_inicial).toBeUndefined();
    expect(out.cf_saldo_inicial).toBeUndefined();
    expect(out.resultado_economico).toBeUndefined();
    expect(out.captacao_liquida).toBe(500);
  });

  it('o resultado econômico é a variação do PL menos a captação líquida', () => {
    const out = suggestAutoValues({
      current: figures({ netAssets: 1100 }),
      previous: figures({ date: '2026-04-30', netAssets: 1000, cash: 40 }),
      netCapital: 60,
    });
    expect(out.pl_inicial).toBe(1000);
    expect(out.resultado_economico).toBe(40);
    expect(out.cf_saldo_inicial).toBe(40);
  });

  it('sem carteira no mês, só a captação é sugerida', () => {
    expect(suggestAutoValues({ current: null, previous: null, netCapital: -20 })).toEqual({
      captacao_liquida: -20,
    });
  });

  it('a receber e a pagar ausentes no arquivo contam zero', () => {
    const out = suggestAutoValues({
      current: figures({ receivables: null, payables: null }),
      previous: null,
      netCapital: 0,
    });
    expect(out.a_receber).toBe(0);
    expect(out.a_pagar).toBe(0);
  });
});
