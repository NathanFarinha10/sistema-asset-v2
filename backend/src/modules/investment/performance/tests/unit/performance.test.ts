import { describe, expect, it } from 'vitest';

import {
  benchmarkLabel,
  benchmarkReturn,
  cleanSeries,
  comparableSpan,
  compareToBenchmark,
  compareWindow,
  coverage,
  coversStart,
  gaps,
  monthlyTable,
  stats,
  windowBoundary,
  windowReturn,
  type BenchmarkSpec,
  type Point,
} from '../../utils/performance';

const p = (date: string, quota: number): Point => ({ date, quota });

/** DAMA FII, com as cotas-base do gabarito do pacote (data de referência 24/09/2026). */
const dama = [
  p('2025-06-24', 7.422469),
  p('2025-09-24', 7.560614),
  p('2025-12-30', 7.99),
  p('2025-12-31', 7.997175),
  p('2026-08-31', 6.905402),
  p('2026-09-01', 6.9),
  p('2026-09-23', 6.899833),
  p('2026-09-24', 6.872026),
];

describe('janela: uma definição só', () => {
  it('a fronteira é o fim do período anterior', () => {
    expect(windowBoundary('mes', '2026-09-24')).toBe('2026-08-31');
    expect(windowBoundary('ano', '2026-09-24')).toBe('2025-12-31');
    expect(windowBoundary('12m', '2026-09-24')).toBe('2025-09-24');
    expect(windowBoundary('24m', '2026-09-24')).toBe('2024-09-24');
    expect(windowBoundary('36m', '2026-09-24')).toBe('2023-09-24');
    expect(windowBoundary('dia', '2026-09-24')).toBeNull();
    expect(windowBoundary('inicio', '2026-09-24')).toBeNull();
  });

  it('a cota inicial é a última em ou antes da fronteira (gabarito do DAMA)', () => {
    // No mês: base 31/08, e não 01/09, que já é dia do mês.
    expect(windowReturn(dama, 'mes', '2026-09-24')).toMatchObject({
      base: '2026-08-31',
      end: '2026-09-24',
      partial: false,
    });
    expect(windowReturn(dama, 'mes', '2026-09-24')?.return).toBeCloseTo(-0.004833, 5);
    expect(windowReturn(dama, 'ano', '2026-09-24')).toMatchObject({ base: '2025-12-31' });
    expect(windowReturn(dama, 'ano', '2026-09-24')?.return).toBeCloseTo(-0.140693, 5);
    expect(windowReturn(dama, '12m', '2026-09-24')).toMatchObject({ base: '2025-09-24' });
    expect(windowReturn(dama, '12m', '2026-09-24')?.return).toBeCloseTo(-0.091076, 5);
  });

  it('sem cota antes da fronteira, a janela é parcial e conta da primeira cota', () => {
    const w = windowReturn(dama, '24m', '2026-09-24');
    expect(w).toMatchObject({ base: '2025-06-24', partial: true });
    expect(w?.return).toBeCloseTo(-0.074159, 5);
  });

  it('o dia conta da cota anterior; o início, da primeira', () => {
    expect(windowReturn(dama, 'dia', '2026-09-24')).toMatchObject({ base: '2026-09-23' });
    expect(windowReturn(dama, 'dia', '2026-09-24')?.return).toBeCloseTo(-0.00403, 5);
    expect(windowReturn(dama, 'inicio', '2026-09-24')).toMatchObject({
      base: '2025-06-24',
      partial: false,
    });
  });

  it('a janela termina na última cota em ou antes da data pedida', () => {
    // A data de referência é por classe: num dia sem carteira, vale a anterior.
    expect(windowReturn(dama, 'mes', '2026-09-30')).toMatchObject({ end: '2026-09-24' });
    expect(windowReturn(dama, 'ano', '2026-01-15')).toMatchObject({
      end: '2025-12-31',
      base: '2025-06-24',
      partial: true,
    });
  });

  it('sem cota até a data, ou com um ponto só, não há retorno', () => {
    expect(windowReturn(dama, 'mes', '2025-01-01')).toBeNull();
    expect(windowReturn([p('2026-09-24', 1)], 'inicio', '2026-09-24')).toBeNull();
    expect(windowReturn([p('2026-09-24', 1)], 'dia', '2026-09-24')).toBeNull();
  });
});

describe('estatísticas', () => {
  const series = [
    p('2026-01-02', 100),
    p('2026-01-05', 110),
    p('2026-01-06', 99),
    p('2026-01-07', 99),
    p('2026-01-08', 115.5),
  ];

  it('retorno simples, acumulado e drawdown do pico corrente', () => {
    const s = stats(series);
    expect(s.points.map((x) => x.daily)).toEqual([
      null,
      expect.closeTo(0.1, 12),
      expect.closeTo(-0.1, 12),
      0,
      expect.closeTo(1 / 6, 12),
    ]);
    expect(s.periodReturn).toBeCloseTo(0.155, 12);
    expect(s.maxDrawdown).toBeCloseTo(-0.1, 12);
    expect(s).toMatchObject({
      drawdownPeak: '2026-01-05',
      drawdownTrough: '2026-01-06',
      drawdownRecovery: '2026-01-08',
      observations: 4,
      positiveDays: 2,
      negativeDays: 1,
    });
  });

  it('o melhor e o pior dia, e o zero que não conta em nenhum lado', () => {
    const s = stats(series);
    expect(s.best[0]).toMatchObject({ date: '2026-01-08' });
    expect(s.worst[0]).toMatchObject({ date: '2026-01-06' });
  });

  it('a volatilidade é o desvio-padrão amostral × √252', () => {
    const s = stats(series);
    const r = [0.1, -0.1, 0, 1 / 6];
    const mean = r.reduce((a, b) => a + b, 0) / 4;
    const variance = r.reduce((a, b) => a + (b - mean) ** 2, 0) / 3;
    expect(s.volatility).toBeCloseTo(Math.sqrt(variance) * Math.sqrt(252), 12);
  });

  it('o anualizado conta dias úteis do calendário, não as linhas da série', () => {
    // Duas cotas com um ano entre elas: 10% no ano, e não 10% elevado a 252.
    const s = stats([p('2025-01-02', 100), p('2026-01-02', 110)]);
    expect(s.observations).toBe(1);
    expect(s.businessDays).toBeGreaterThan(245);
    expect(s.annualized).toBeCloseTo(Math.pow(1.1, 252 / s.businessDays) - 1, 12);
    expect(s.annualized).toBeLessThan(0.11);
  });

  it('com menos de um mês de série não anualiza', () => {
    expect(stats(series).annualized).toBeNull();
  });

  it('série vazia devolve zeros, e cota nula ou negativa sai da série', () => {
    expect(stats([])).toMatchObject({ observations: 0, periodReturn: 0, first: null });
    expect(
      cleanSeries([
        { date: '2026-01-03', quotaValue: 2 },
        { date: '2026-01-02', quotaValue: null },
        { date: '2026-01-01', quotaValue: 1 },
        { date: '2026-01-04', quotaValue: 0 },
      ]),
    ).toEqual([p('2026-01-01', 1), p('2026-01-03', 2)]);
  });
});

describe('lacunas', () => {
  it('mais de 30 dias corridos sem cota aparece, com o que viraria o retorno de um dia', () => {
    // FII BTowers: cota negativa de 11/2014 a 06/2017; a emenda daria +471% num dia.
    const found = gaps([p('2014-11-21', 0.7974), p('2017-06-05', 4.5591), p('2017-06-06', 4.56)]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ lastBefore: '2014-11-21', firstAfter: '2017-06-05' });
    expect(found[0].quotaChange).toBeCloseTo(4.717, 2);
  });
});

/** O CDI como taxa diária em % a.d.: 1% em cada dia, para a conta ficar à vista. */
const cdi = [
  { date: '2026-01-05', value: 1 },
  { date: '2026-01-06', value: 1 },
  { date: '2026-01-07', value: 1 },
];
const index: BenchmarkSpec = {
  kind: 'indice',
  indexCode: 'CDI',
  seriesKind: 'taxa_diaria',
  percent: null,
  spread: null,
};

describe('retorno do benchmark', () => {
  it('índice puro: encadeia as taxas das datas depois da base até o fim', () => {
    expect(benchmarkReturn(index, cdi, '2026-01-05', '2026-01-07')).toBeCloseTo(0.0201, 12);
    // Janela de um ponto só rende zero.
    expect(benchmarkReturn(index, cdi, '2026-01-06', '2026-01-06')).toBe(0);
  });

  it('percentual: aplica o percentual sobre a taxa de cada dia', () => {
    const spec = { ...index, kind: 'percentual' as const, percent: 110 };
    expect(benchmarkReturn(spec, cdi, '2026-01-05', '2026-01-07')).toBeCloseTo(
      1.011 * 1.011 - 1,
      12,
    );
    expect(benchmarkLabel(spec, 'CDI')).toBe('110% do CDI');
  });

  it('índice mais spread: o spread capitaliza por dia útil, em base 252', () => {
    const ipca = [
      { date: '2026-01-01', value: 0.5 },
      { date: '2026-02-01', value: 0.4 },
    ];
    const spec: BenchmarkSpec = {
      kind: 'spread',
      indexCode: 'IPCA',
      seriesKind: 'inflacao_mensal',
      percent: null,
      spread: 6,
    };
    // De 31/12/2025 a 31/01/2026: o IPCA de janeiro inteiro e 21 dias úteis de spread.
    const r = benchmarkReturn(spec, ipca, '2025-12-31', '2026-01-31');
    expect(r).toBeCloseTo(1.005 * Math.pow(1.06, 21 / 252) - 1, 10);
    expect(benchmarkLabel(spec, 'IPCA')).toBe('IPCA + 6% a.a.');
  });

  it('a cobertura da inflação vai até o fim do último mês publicado', () => {
    expect(coverage('inflacao_mensal', [{ date: '2026-09-01', value: 0.4 }])).toEqual({
      first: '2026-09-01',
      last: '2026-09-30',
    });
    expect(coverage('taxa_diaria', cdi)).toEqual({ first: '2026-01-05', last: '2026-01-07' });
    expect(coverage('taxa_diaria', [])).toEqual({ first: null, last: null });
  });
});

describe('comparação contra o benchmark', () => {
  it('excesso em pontos percentuais e % do benchmark', () => {
    expect(compareToBenchmark(0.05, 0.04)).toMatchObject({
      excess: expect.closeTo(1, 9),
      percentOfBenchmark: expect.closeTo(125, 9),
    });
    expect(compareToBenchmark(0.02, 0.04)).toMatchObject({
      excess: expect.closeTo(-2, 9),
      percentOfBenchmark: expect.closeTo(50, 9),
    });
  });

  it('benchmark negativo ou zerado não vira "% do benchmark": perder viraria bater a meta', () => {
    expect(compareToBenchmark(-0.01, -0.02)).toMatchObject({
      percentOfBenchmark: null,
      excess: expect.closeTo(1, 9),
    });
    expect(compareToBenchmark(0.03, 0)).toMatchObject({
      percentOfBenchmark: null,
      excess: expect.closeTo(3, 9),
    });
  });

  it('retorno negativo não vira "% do CDI": a razão seria correta e ilegível', () => {
    // −0,26% contra CDI de 0,96% daria "−27% do CDI".
    const c = compareToBenchmark(-0.0026, 0.0096);
    expect(c.percentOfBenchmark).toBeNull();
    expect(c.excess).toBeCloseTo(-1.22, 3);
  });

  it('sem série do benchmark, sobra só o retorno da ponta', () => {
    expect(compareToBenchmark(0.07, null)).toEqual({
      return: 0.07,
      benchmark: null,
      excess: null,
      percentOfBenchmark: null,
    });
  });
});

/** A série do CDI no sistema anterior: 07/07/2021 a 24/09/2026. */
const CDI = { first: '2021-07-07', last: '2026-09-24' };

describe('trecho comparável com o benchmark', () => {
  it('janela dentro da série não é recortada', () => {
    expect(comparableSpan(['2025-06-24', '2025-12-30', '2026-09-24'], CDI)).toEqual({
      from: '2025-06-24',
      to: '2026-09-24',
      cutStart: false,
      cutEnd: false,
    });
  });

  it('fundo que começa antes da série é comparado a partir dela', () => {
    // FII BTowers: memória desde 06/2017.
    const span = comparableSpan(
      ['2017-06-05', '2020-12-30', '2021-07-02', '2021-07-08', '2026-09-24'],
      CDI,
    );
    // Sexta antes da primeira cotação: coberta pela folga.
    expect(span).toMatchObject({ from: '2021-07-02', cutStart: true, cutEnd: false });
  });

  it('o CDI que chega atrasado recorta o fim, e a tela diz', () => {
    expect(
      comparableSpan(['2026-09-01', '2026-09-24', '2026-09-25', '2026-09-28'], CDI),
    ).toMatchObject({ to: '2026-09-24', cutEnd: true });
  });

  it('sem série ou sem trecho em comum não há comparação', () => {
    expect(comparableSpan(['2026-01-02', '2026-02-02'], { first: null, last: null })).toBeNull();
    expect(comparableSpan(['2018-01-02', '2019-01-02'], CDI)).toBeNull();
  });

  it('a base coberta tolera o fim de semana antes da primeira cotação', () => {
    expect(coversStart('2021-07-02', CDI.first)).toBe(true);
    expect(coversStart('2021-06-25', CDI.first)).toBe(false);
    expect(coversStart('2021-07-02', null)).toBe(false);
  });

  it('o fundo é medido no mesmo trecho do benchmark', () => {
    // A cota vai de 100 a 120 antes da série do índice e de 120 a 150 dentro dela.
    const fund = [p('2026-01-02', 100), p('2026-01-05', 120), p('2026-01-07', 150)];
    const c = compareWindow(fund, '2026-01-02', '2026-01-07', index, [
      { date: '2026-01-06', value: 1 },
      { date: '2026-01-07', value: 1 },
    ]);
    // A base de 02/01 fica a menos de 5 dias da primeira cotação: coberta.
    expect(c).toMatchObject({ from: '2026-01-02', to: '2026-01-07', cutStart: false });
    const late = compareWindow(fund, '2025-12-01', '2026-01-07', index, [
      { date: '2026-01-07', value: 1 },
    ]);
    expect(late).toMatchObject({ from: '2026-01-02' });
    const cut = compareWindow([p('2025-06-02', 80), ...fund], '2025-06-02', '2026-01-07', index, [
      { date: '2026-01-06', value: 1 },
      { date: '2026-01-07', value: 1 },
    ]);
    expect(cut).toMatchObject({ from: '2026-01-02', cutStart: true });
    expect(cut?.return).toBeCloseTo(0.5, 12);
    expect(cut?.benchmark).toBeCloseTo(0.0201, 12);
  });
});

describe('tabela mensal', () => {
  it('cada mês conta da última cota do mês anterior; o primeiro é parcial', () => {
    const rows = monthlyTable([
      p('2025-06-24', 100),
      p('2025-06-30', 102),
      p('2025-07-15', 101),
      p('2025-07-31', 104.04),
      p('2025-08-29', 104.04),
    ]);
    expect(rows.map((r) => [r.month, r.from, r.to, r.firstPartial])).toEqual([
      ['2025-06', '2025-06-24', '2025-06-30', true],
      ['2025-07', '2025-06-30', '2025-07-31', false],
      ['2025-08', '2025-07-31', '2025-08-29', false],
    ]);
    expect(rows[0].return).toBeCloseTo(0.02, 12);
    expect(rows[1].return).toBeCloseTo(0.02, 12);
    expect(rows[2].return).toBe(0);
  });

  it('o último mês que não chegou ao último dia útil está incompleto', () => {
    const rows = monthlyTable([p('2026-08-31', 100), p('2026-09-24', 99)]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ month: '2026-09', incomplete: true });
    // Agosto de 2025 fechou em 29/08, uma sexta: está completo.
    expect(monthlyTable([p('2025-07-31', 100), p('2025-08-29', 101)])[0].incomplete).toBe(false);
  });

  it('o mês com uma carteira só, sem cota antes, não tem retorno', () => {
    expect(monthlyTable([p('2026-09-24', 100)])).toEqual([]);
  });
});
