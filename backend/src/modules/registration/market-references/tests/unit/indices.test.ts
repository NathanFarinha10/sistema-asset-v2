import { describe, expect, it } from 'vitest';

import {
  annualizeDaily,
  comparableWindow,
  indexReturn,
  isStale,
  summarize,
  type Quote,
} from '../../utils/indices';

// `indexReturn` não tinha teste no sistema anterior (pacote dashboard-geral, seção 2): estes
// travam a regra 14 (taxa diária, inflação pro rata die, nível) e a 15 (janela comparável).

describe('retorno de um índice', () => {
  it('nível: razão entre as cotações em ou antes de cada data', () => {
    const usd: Quote[] = [
      { date: '2026-11-03', value: 5 },
      { date: '2026-11-05', value: 5.5 },
    ];
    expect(indexReturn('indice_nivel', usd, '2026-11-04', '2026-11-06')).toBeCloseTo(0.1, 10);
    expect(indexReturn('indice_nivel', usd, '2026-11-01', '2026-11-06')).toBe(0);
  });

  it('taxa diária: produto de (1 + taxa) das datas depois do início até o fim', () => {
    const cdi: Quote[] = [
      { date: '2026-11-03', value: 0.05 },
      { date: '2026-11-04', value: 0.05 },
      { date: '2026-11-05', value: 0.05 },
    ];
    expect(indexReturn('taxa_diaria', cdi, '2026-11-03', '2026-11-05')).toBeCloseTo(
      1.0005 ** 2 - 1,
      12,
    );
  });

  it('inflação: o mês corrente entra pro rata die, sem degrau no dia 1º', () => {
    const ipca: Quote[] = [
      { date: '2026-08-01', value: 0.3 },
      { date: '2026-09-01', value: 0.6 },
    ];
    // De 31/08 a 15/09: metade de setembro (15 de 30 dias).
    expect(indexReturn('inflacao_mensal', ipca, '2026-08-31', '2026-09-15')).toBeCloseTo(
      1.006 ** 0.5 - 1,
      12,
    );
    // Agosto inteiro mais setembro inteiro.
    expect(indexReturn('inflacao_mensal', ipca, '2026-07-31', '2026-09-30')).toBeCloseTo(
      1.003 * 1.006 - 1,
      12,
    );
  });

  it('o benchmark só se compara onde a série existe (o CDI do sistema começava em 2021)', () => {
    const cdi: Quote[] = [{ date: '2021-07-07', value: 0.02 }];
    expect(comparableWindow(cdi, '2017-01-02', '2026-09-30')).toEqual({
      from: '2021-07-07',
      to: '2026-09-30',
    });
    expect(comparableWindow(cdi, '2017-01-02', '2020-12-31')).toBeNull();
  });
});

describe('medidas da série', () => {
  it('a taxa diária vira % a.a. em base 252', () => {
    expect(annualizeDaily(0.050788)).toBeCloseTo(13.65, 2);
  });

  it('diária atrasa com mais de 2 dias úteis; mensal, quando falta o mês esperado', () => {
    expect(isStale('taxa_diaria', '2026-11-06', '2026-11-09')).toBe(false);
    expect(isStale('taxa_diaria', '2026-10-08', '2026-11-09')).toBe(true);
    // Em 09/11 (antes do dia 15), o esperado é setembro.
    expect(isStale('inflacao_mensal', '2026-09-01', '2026-11-09')).toBe(false);
    expect(isStale('inflacao_mensal', '2026-08-01', '2026-11-09')).toBe(true);
    // Depois do dia 15, o esperado é outubro.
    expect(isStale('inflacao_mensal', '2026-09-01', '2026-11-20')).toBe(true);
    expect(isStale('taxa_diaria', null, '2026-11-09')).toBe(true);
  });

  it('inflação: acumulado de 12 meses fechados e do ano', () => {
    const ipca: Quote[] = Array.from({ length: 13 }, (_, i) => {
      const d = new Date(Date.UTC(2025, 8 + i, 1));
      return { date: d.toISOString().slice(0, 10), value: 0.5 };
    });
    const s = summarize('inflacao_mensal', ipca, '2026-11-09');
    expect(s.last?.date).toBe('2026-09-01');
    expect(s.twelveMonths).toBeCloseTo(1.005 ** 12 - 1, 10);
    expect(s.yearToDate).toBeCloseTo(1.005 ** 9 - 1, 10);
  });

  it('nível: variação contra o ponto anterior; diária: o último ponto anualizado', () => {
    const usd = summarize(
      'indice_nivel',
      [
        { date: '2026-11-05', value: 5 },
        { date: '2026-11-06', value: 5.1 },
      ],
      '2026-11-09',
    );
    expect(usd.change).toBeCloseTo(0.02, 10);
    const cdi = summarize('taxa_diaria', [{ date: '2026-11-06', value: 0.050788 }], '2026-11-09');
    expect(cdi.annualized).toBeCloseTo(13.65, 2);
  });

  it('taxa em nível (Selic meta) varia em pontos percentuais, não em %', () => {
    const meta = summarize(
      'indice_nivel',
      [
        { date: '2025-11-09', value: 15 },
        { date: '2026-11-08', value: 14 },
        { date: '2026-11-09', value: 13.75 },
      ],
      '2026-11-09',
      true,
    );
    expect(meta.inPoints).toBe(true);
    expect(meta.change).toBeCloseTo(-0.25, 10);
    expect(meta.twelveMonths).toBeCloseTo(-1.25, 10);
  });

  it('sem ponto até a data, nada', () => {
    expect(summarize('indice_nivel', [], '2026-11-09').last).toBeNull();
  });
});
