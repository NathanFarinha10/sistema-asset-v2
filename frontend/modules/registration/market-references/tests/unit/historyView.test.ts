import { describe, expect, it } from 'vitest';

import type { MarketHistory } from '../../schemas/market.schemas';
import {
  fxSeries,
  inflationSeries,
  parseHistoryMonths,
  ratesSeries,
  realRateSeries,
} from '../../utils/historyView';

const p = (data: string, valor: number) => ({ data, valor });

const history: MarketHistory = {
  data: '2026-11-26',
  meses: 12,
  pesquisa_focus: '2026-11-13',
  juros: {
    selic_meta: [p('2025-11-26', 15), p('2026-11-26', 13.75)],
    cdi_12m: [p('2026-11-06', 14.1)],
    selic_focus: [p('2026-12-31', 13.75), p('2027-12-31', 12.75)],
  },
  inflacao: {
    ipca_12m: [p('2026-09-01', 4.7), p('2026-10-01', 4.63)],
    igpm_12m: [p('2026-10-01', 3.9)],
    incc_12m: [p('2026-10-01', 6.1)],
    ipca_focus: [p('2026-12-01', 5.11)],
    igpm_focus: [],
  },
  juro_real: {
    esperado: [p('2026-11-06', 8.1), p('2026-11-13', 8.2)],
    realizado: [p('2026-10-30', 9.2)],
  },
  cambio: {
    dolar: [p('2026-11-25', 5.65), p('2026-11-26', 5.6518)],
    euro: [p('2026-11-26', 6.23)],
    dolar_focus: [p('2026-12-31', 5.4), p('2027-12-31', 5.45)],
  },
};

describe('período dos gráficos de mercado', () => {
  it('só vale um dos períodos oferecidos; o resto cai nos 12 meses', () => {
    expect(parseHistoryMonths('36')).toBe(36);
    expect(parseHistoryMonths('0')).toBe(0);
    expect(parseHistoryMonths('7')).toBe(12);
    expect(parseHistoryMonths('abc')).toBe(12);
    expect(parseHistoryMonths(null)).toBe(12);
  });
});

describe('séries de juros', () => {
  it('traz a Selic em degraus, o CDI e a projeção tracejada, com valor no lugar de valor', () => {
    const series = ratesSeries(history);
    expect(series.map((s) => s.key)).toEqual(['selic', 'cdi', 'selic-focus']);
    expect(series[0]).toMatchObject({ step: true, tone: 'primary' });
    expect(series[2]).toMatchObject({ projection: true });
    expect(series[0]?.points[1]).toEqual({ data: '2026-11-26', value: 13.75 });
  });

  it('série sem ponto no período não entra', () => {
    const series = ratesSeries({ ...history, juros: { ...history.juros, cdi_12m: [] } });
    expect(series.map((s) => s.key)).toEqual(['selic', 'selic-focus']);
  });
});

describe('séries de câmbio e de juro real', () => {
  it('o dólar sempre entra, com o Focus tracejado; o euro, só quando escolhido', () => {
    expect(fxSeries(history, []).map((s) => s.key)).toEqual(['usd', 'usd-focus']);
    expect(fxSeries(history, ['euro']).map((s) => s.key)).toEqual(['usd', 'usd-focus', 'eur']);
    expect(fxSeries(history, [])[1]).toMatchObject({ projection: true });
  });

  it('o juro real realizado é mensal e vale até o mês seguinte na dica', () => {
    const [expected, realized] = realRateSeries(history);
    expect(expected).toMatchObject({ key: 'real-esperado', tone: 'primary' });
    expect(expected?.reachDays).toBeUndefined();
    expect(realized).toMatchObject({ key: 'real-realizado', tone: 'gold', reachDays: 31 });
  });

  it('a série sem ponto no período não entra', () => {
    const empty = {
      ...history,
      juro_real: { esperado: [], realizado: history.juro_real.realizado },
    };
    expect(realRateSeries(empty).map((s) => s.key)).toEqual(['real-realizado']);
  });
});

describe('séries de inflação', () => {
  it('o IPCA sempre entra, com a projeção', () => {
    expect(inflationSeries(history, []).map((s) => s.key)).toEqual(['ipca', 'ipca-focus']);
  });

  it('IGP-M e INCC entram quando escolhidos, e a projeção vazia some', () => {
    const keys = inflationSeries(history, ['igpm', 'incc']).map((s) => s.key);
    expect(keys).toEqual(['ipca', 'ipca-focus', 'igpm', 'incc']);
  });
});
