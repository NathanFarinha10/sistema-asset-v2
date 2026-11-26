import { describe, expect, it } from 'vitest';

import { indexReturn, type Quote } from '@shared/domain/marketIndex';

import type { FocusLine } from '../../utils/focus';
import {
  changePoints,
  expectedInflation12m,
  expectedRealRate,
  expectedRealRateSeries,
  focusYearEnd,
  realizedRealRate,
  realRate,
  rollingDaily12m,
  rollingMonthly12m,
  windowStart,
  type FocusSurveyRow,
} from '../../utils/history';

const month = (ym: string, value: number): Quote => ({ date: `${ym}-01`, value });
const p = (data: string, valor: number) => ({ data, valor });

describe('Selic meta em degraus', () => {
  it('guarda o primeiro, cada mudança e o último ponto', () => {
    const quotes: Quote[] = [
      { date: '2026-01-02', value: 15 },
      { date: '2026-01-05', value: 15 },
      { date: '2026-02-02', value: 14.75 },
      { date: '2026-02-03', value: 14.75 },
      { date: '2026-02-04', value: 14.75 },
    ];
    expect(changePoints(quotes)).toEqual([
      { data: '2026-01-02', valor: 15 },
      { data: '2026-02-02', valor: 14.75 },
      { data: '2026-02-04', valor: 14.75 },
    ]);
    expect(changePoints([])).toEqual([]);
  });
});

describe('CDI acumulado em 12 meses', () => {
  // Dias úteis fictícios (um por dia corrido): a conta é a do `indexReturn`.
  const days = (from: string, count: number, value: number): Quote[] => {
    const out: Quote[] = [];
    const d = new Date(`${from}T00:00:00Z`);
    for (let i = 0; i < count; i += 1) {
      out.push({ date: d.toISOString().slice(0, 10), value });
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
  };

  it('bate com o retorno de índice da mesma janela', () => {
    const quotes = days('2021-01-04', 800, 0.04);
    const points = rollingDaily12m(quotes, '2022-06-01');
    const sample = points.find((p) => p.data === '2022-12-15');
    expect(sample).toBeDefined();
    const expected = indexReturn('taxa_diaria', quotes, '2021-12-15', '2022-12-15') * 100;
    expect(sample?.valor).toBeCloseTo(expected, 8);
  });

  it('só entra a data com os 12 meses cobertos pela série', () => {
    const quotes = days('2021-01-04', 800, 0.04);
    const points = rollingDaily12m(quotes, '2021-01-04');
    // A série começa em 04/01/2021: o primeiro acumulado fechado é o de 04/01/2022.
    expect(points[0]?.data).toBe('2022-01-04');
    expect(rollingDaily12m(days('2026-01-02', 100, 0.04), '2026-01-02')).toEqual([]);
  });

  it('respeita o início pedido e a série vazia', () => {
    const quotes = days('2021-01-04', 800, 0.04);
    expect(rollingDaily12m(quotes, '2022-12-01')[0]?.data).toBe('2022-12-01');
    expect(rollingDaily12m([], '2022-01-01')).toEqual([]);
  });
});

describe('inflação acumulada em 12 meses', () => {
  const year = (start: number, values: number[]) =>
    values.map((v, i) =>
      month(`${start + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, v),
    );

  it('compõe os 12 meses fechados até o mês', () => {
    const quotes = year(2025, [0.5, 0.4, 0.3, 0.4, 0.5, 0.3, 0.2, 0.3, 0.4, 0.5, 0.3, 0.4, 0.6]);
    const points = rollingMonthly12m(quotes, '2025-01-01');
    expect(points).toHaveLength(2);
    expect(points[0]).toMatchObject({ data: '2025-12-01' });
    const first12 = quotes.slice(0, 12).reduce((f, q) => f * (1 + q.value / 100), 1);
    expect(points[0]?.valor).toBeCloseTo((first12 - 1) * 100, 10);
    const last12 = quotes.slice(1, 13).reduce((f, q) => f * (1 + q.value / 100), 1);
    expect(points[1]?.valor).toBeCloseTo((last12 - 1) * 100, 10);
  });

  it('mês faltando na janela não gera ponto com menos de 12 meses', () => {
    const quotes = year(2025, [0.5, 0.4, 0.3, 0.4, 0.5, 0.3, 0.2, 0.3, 0.4, 0.5, 0.3, 0.4, 0.6]);
    const holey = quotes.filter((q) => q.date !== '2025-06-01');
    expect(rollingMonthly12m(holey, '2025-01-01')).toEqual([]);
  });
});

describe('projeções do Focus como pontos de fim de ano', () => {
  const line: FocusLine = {
    indicator: 'Selic',
    surveyDate: '2026-11-13',
    previousSurveyDate: '2026-11-06',
    years: [
      { year: 2026, median: 13.75, previous: 13.75 },
      { year: 2027, median: 12.75, previous: 12.5 },
      { year: 2028, median: 11, previous: 11 },
    ],
  };

  it('vai até o ano pedido e alinha a data pelo tipo da série', () => {
    expect(focusYearEnd(line, 2027, false)).toEqual([
      { data: '2026-12-31', valor: 13.75 },
      { data: '2027-12-31', valor: 12.75 },
    ]);
    expect(focusYearEnd(line, 2026, true)).toEqual([{ data: '2026-12-01', valor: 13.75 }]);
    expect(focusYearEnd(undefined, 2027, true)).toEqual([]);
  });
});

describe('juro real esperado', () => {
  it('o IPCA dos 12 meses à frente mistura o ano corrente e o seguinte pelo que falta do ano', () => {
    expect(expectedInflation12m('2026-01-01', 4, 5)).toBeCloseTo(4, 10);
    // Pouco antes do fim do ano, quase tudo é o ano seguinte.
    expect(expectedInflation12m('2026-12-31', 4, 5)).toBeCloseTo(5, 1);
    const mid = expectedInflation12m('2026-07-02', 4, 5);
    expect(mid).toBeGreaterThan(4.4);
    expect(mid).toBeLessThan(4.6);
    // Composição: (1,04)^(1 − f) × (1,05)^f − 1, f = 182 ÷ 365.
    const f = 182 / 365;
    expect(mid).toBeCloseTo((1.04 ** (1 - f) * 1.05 ** f - 1) * 100, 10);
  });

  it('o juro real é (1 + nominal) ÷ (1 + inflação) − 1, e não a subtração', () => {
    expect(realRate(13.75, 5.11)).toBeCloseTo(8.22, 2);
    expect(realRate(10, 10)).toBeCloseTo(0, 10);
    expect(realRate(4, 5)).toBeLessThan(0);
  });

  it('sem a Selic meta ou sem um dos dois anos do Focus, não há juro real', () => {
    expect(expectedRealRate('2026-11-13', null, 5, 4)).toBeNull();
    expect(expectedRealRate('2026-11-13', 13.75, null, 4)).toBeNull();
    expect(expectedRealRate('2026-11-13', 13.75, 5, null)).toBeNull();
    const rate = expectedRealRate('2026-11-13', 13.75, 5.11, 5);
    expect(rate?.real).toBeCloseTo(realRate(13.75, rate?.inflation ?? 0), 10);
  });

  it('a série usa a Selic meta vigente no dia da pesquisa e pula a pesquisa incompleta', () => {
    const selic: Quote[] = [
      { date: '2026-01-02', value: 15 },
      { date: '2026-03-20', value: 14.5 },
    ];
    const surveys: FocusSurveyRow[] = [
      // Antes da primeira Selic meta guardada: sem ponto.
      { surveyDate: '2025-12-29', referenceYear: 2025, median: 4.5 },
      { surveyDate: '2025-12-29', referenceYear: 2026, median: 4 },
      { surveyDate: '2026-02-02', referenceYear: 2026, median: 4 },
      { surveyDate: '2026-02-02', referenceYear: 2027, median: 4 },
      { surveyDate: '2026-03-27', referenceYear: 2026, median: 4.2 },
      { surveyDate: '2026-03-27', referenceYear: 2027, median: 4 },
      // Sem o ano seguinte: sem ponto.
      { surveyDate: '2026-04-03', referenceYear: 2026, median: 4.2 },
    ];
    const series = expectedRealRateSeries(selic, surveys, '2025-12-01');
    expect(series.map((p) => p.data)).toEqual(['2026-02-02', '2026-03-27']);
    expect(series[0]?.valor).toBeCloseTo(realRate(15, 4), 10);
    expect(series[1]?.valor).toBeCloseTo(
      realRate(14.5, expectedInflation12m('2026-03-27', 4.2, 4)),
      10,
    );
    expect(expectedRealRateSeries(selic, surveys, '2026-03-01').map((p) => p.data)).toEqual([
      '2026-03-27',
    ]);
  });
});

describe('juro real realizado', () => {
  it('cruza o CDI de 12 meses do último dia do mês com o IPCA de 12 meses do mesmo mês', () => {
    const cdi = [p('2026-08-28', 14), p('2026-08-31', 14.1), p('2026-09-30', 14.3)];
    const ipca = [p('2026-08-01', 5), p('2026-09-01', 4.8), p('2026-10-01', 4.6)];
    const series = realizedRealRate(cdi, ipca);
    // Outubro não tem CDI: sem ponto.
    expect(series.map((x) => x.data)).toEqual(['2026-08-31', '2026-09-30']);
    expect(series[0]?.valor).toBeCloseTo(realRate(14.1, 5), 10);
    expect(series[1]?.valor).toBeCloseTo(realRate(14.3, 4.8), 10);
  });
});

describe('início da janela', () => {
  it('volta N meses a partir do mês da data; 0 é a série inteira', () => {
    expect(windowStart('2026-11-26', 12)).toBe('2025-11-01');
    expect(windowStart('2026-11-26', 36)).toBe('2023-11-01');
    expect(windowStart('2026-11-26', 0)).toBe('0000-01-01');
  });
});
