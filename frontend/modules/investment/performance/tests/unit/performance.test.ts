import { describe, expect, it } from 'vitest';

import type {
  Benchmark,
  Comparison,
  IndexOption,
  MonthlyRow,
} from '../../schemas/performance.schemas';
import {
  benchmarkName,
  buildBenchmarkBody,
  buildChartPoints,
  buildMonthlyMatrix,
  comparisonReading,
  coverageNotice,
  detailKey,
  initialBenchmarkForm,
  parseDetailKey,
  seriesTableRows,
} from '../../utils/performance';

const CDI: Benchmark = {
  id: null,
  nome: 'CDI',
  tipo: 'indice',
  indice: 'CDI',
  provisorio: true,
  vigente_desde: null,
  origem: null,
};

function comparison(partial: Partial<NonNullable<Comparison>>): Comparison {
  return {
    de: '2025-01-02',
    ate: '2025-06-30',
    recortada_inicio: false,
    recortada_fim: false,
    retorno_no_trecho: 0.1,
    benchmark: 0.08,
    excesso_pp: 2,
    pct_do_benchmark: 125,
    ...partial,
  };
}

describe('comparisonReading', () => {
  it('usa o percentual do benchmark quando existe', () => {
    expect(comparisonReading(CDI, comparison({}))).toBe('125% do CDI');
  });
  it('usa a distância em pontos percentuais quando não há percentual', () => {
    expect(comparisonReading(CDI, comparison({ pct_do_benchmark: null, excesso_pp: 3 }))).toBe(
      '+3,00 pp sobre o CDI'
    );
    expect(comparisonReading(CDI, comparison({ pct_do_benchmark: null, excesso_pp: -1.22 }))).toBe(
      '1,22 pp abaixo do CDI'
    );
  });
  it('diz que não há série sem comparação ou sem benchmark', () => {
    expect(comparisonReading(CDI, null)).toBe('sem série do benchmark no período');
    expect(comparisonReading(null, comparison({}))).toBe('sem série do benchmark no período');
    expect(comparisonReading(CDI, comparison({ benchmark: null }))).toBe(
      'sem série do benchmark no período'
    );
  });
});

describe('coverageNotice', () => {
  it('só avisa quando a comparação foi recortada', () => {
    const cover = { de: '2025-02-01', ate: null };
    expect(coverageNotice(CDI, comparison({}), cover)).toBeNull();
    const text = coverageNotice(CDI, comparison({ recortada_inicio: true }), cover);
    expect(text).toContain('Comparado de 02/01/2025 a 30/06/2025.');
    expect(text).toContain('A série do CDI começa em 01/02/2025.');
  });
});

describe('buildChartPoints', () => {
  const points = [
    { data: '2025-01-01', acumulado: 0.1, benchmark_acumulado: null },
    { data: '2025-01-02', acumulado: 0.21, benchmark_acumulado: 0 },
    { data: '2025-01-03', acumulado: 0.331, benchmark_acumulado: 0.01 },
  ];
  it('rebaseia a classe no primeiro ponto com benchmark', () => {
    const out = buildChartPoints(points, 'trecho');
    expect(out).toHaveLength(2);
    expect(out[0]?.fundo).toBeCloseTo(0, 10);
    expect(out[1]?.fundo).toBeCloseTo(0.1, 10);
    expect(out[1]?.benchmark).toBe(0.01);
  });
  it('na série inteira deixa tudo como veio', () => {
    const out = buildChartPoints(points, 'inteira');
    expect(out).toHaveLength(3);
    expect(out[0]).toEqual({ data: '2025-01-01', fundo: 0.1, benchmark: null });
  });
});

describe('buildMonthlyMatrix', () => {
  const months: MonthlyRow[] = [
    {
      mes: '2024-12',
      de: '',
      ate: '',
      retorno: 0.1,
      benchmark: 0.01,
      primeiro_mes_parcial: true,
      mes_incompleto: false,
    },
    {
      mes: '2025-01',
      de: '',
      ate: '',
      retorno: 0.1,
      benchmark: null,
      primeiro_mes_parcial: false,
      mes_incompleto: false,
    },
    {
      mes: '2025-02',
      de: '',
      ate: '',
      retorno: -0.05,
      benchmark: null,
      primeiro_mes_parcial: false,
      mes_incompleto: true,
    },
  ];
  it('põe o ano mais recente primeiro e calcula o produto dos meses', () => {
    const rows = buildMonthlyMatrix(months);
    expect(rows.map((row) => row.year)).toEqual(['2025', '2024']);
    expect(rows[0]?.yearReturn).toBeCloseTo(1.1 * 0.95 - 1, 10);
    expect(rows[0]?.cells[0]?.retorno).toBe(0.1);
    expect(rows[0]?.cells[1]?.incomplete).toBe(true);
    expect(rows[0]?.cells[2]).toBeNull();
    expect(rows[1]?.cells[11]?.firstPartial).toBe(true);
    expect(rows[1]?.yearReturn).toBeCloseTo(0.1, 10);
  });
});

describe('benchmarkName', () => {
  it('monta o nome pelo tipo', () => {
    expect(benchmarkName({ type: 'indice', index: 'CDI', percentage: null, spread: null })).toBe(
      'CDI'
    );
    expect(benchmarkName({ type: 'percentual', index: 'CDI', percentage: 110, spread: null })).toBe(
      '110% do CDI'
    );
    expect(benchmarkName({ type: 'spread', index: 'IPCA', percentage: null, spread: 6 })).toBe(
      'IPCA + 6% a.a.'
    );
  });
  it('devolve nulo quando falta dado', () => {
    expect(benchmarkName({ type: '', index: 'CDI', percentage: null, spread: null })).toBeNull();
    expect(
      benchmarkName({ type: 'percentual', index: 'CDI', percentage: null, spread: null })
    ).toBeNull();
  });
});

describe('buildBenchmarkBody', () => {
  const indices: IndexOption[] = [
    { codigo: 'CDI', nome: 'CDI', tipo: 'taxa_diaria' },
    { codigo: 'IPCA', nome: 'IPCA', tipo: 'inflacao_mensal' },
  ];
  const base = {
    ...initialBenchmarkForm('c1'),
    since: '2025-01-02',
    source: 'Regulamento, art. 3',
  };
  it('monta o corpo de um percentual', () => {
    const built = buildBenchmarkBody(
      { ...base, type: 'percentual', index: 'CDI', percentage: '110' },
      indices,
      '2025-06-30'
    );
    expect(built).toEqual({
      ok: true,
      body: {
        classe_id: 'c1',
        tipo: 'percentual',
        indice: 'CDI',
        percentual: 110,
        vigente_desde: '2025-01-02',
        origem: 'Regulamento, art. 3',
      },
    });
  });
  it('monta o corpo de um spread com vírgula decimal', () => {
    const built = buildBenchmarkBody(
      { ...base, type: 'spread', index: 'IPCA', spread: '6,5' },
      indices,
      '2025-06-30'
    );
    expect(built.ok && built.body.spread).toBe(6.5);
  });
  it('recusa percentual sobre índice que não é taxa diária', () => {
    const built = buildBenchmarkBody(
      { ...base, type: 'percentual', index: 'IPCA', percentage: '100' },
      indices,
      '2025-06-30'
    );
    expect(built.ok).toBe(false);
  });
  it('recusa início no futuro e origem curta', () => {
    const form = { ...base, type: 'indice' as const, index: 'CDI' };
    expect(buildBenchmarkBody({ ...form, since: '2026-01-01' }, indices, '2025-06-30').ok).toBe(
      false
    );
    expect(buildBenchmarkBody({ ...form, source: 'ata' }, indices, '2025-06-30').ok).toBe(false);
  });
});

describe('chave do recurso', () => {
  it('ida e volta da chave do recurso', () => {
    expect(parseDetailKey(detailKey('abc', '2025-06-30', 1))).toEqual({
      classId: 'abc',
      asOf: '2025-06-30',
    });
    expect(parseDetailKey(detailKey('abc', null, 1))).toEqual({ classId: 'abc', asOf: null });
  });
});

describe('seriesTableRows', () => {
  it('traz as 60 mais recentes, e até 400 com mostrar tudo', () => {
    const series = Array.from({ length: 500 }, (_, i) => i);
    expect(seriesTableRows(series, false).rows).toHaveLength(60);
    expect(seriesTableRows(series, false).rows[0]).toBe(499);
    expect(seriesTableRows(series, true).rows).toHaveLength(400);
  });
});
