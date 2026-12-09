import { describe, expect, it } from 'vitest';

import type {
  Benchmark,
  BenchmarkRow,
  Comparison,
  IndexOption,
  MonthlyRow,
  PerformanceWindow,
  RankingClass,
} from '../../schemas/performance.schemas';
import {
  benchmarkName,
  buildBenchmarkBody,
  buildChartPoints,
  buildMonthlyMatrix,
  classesWithoutBenchmark,
  comparisonReading,
  coverageNotice,
  detailKey,
  hrefWith,
  initialBenchmarkForm,
  isLagging,
  parseDetailKey,
  parseRankingKey,
  parseView,
  parseWindow,
  rankClasses,
  rankingKey,
  referenceNotice,
  seriesTableRows,
  updateQuery,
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

function window(id: PerformanceWindow['janela'], retorno: number): PerformanceWindow {
  return {
    janela: id,
    nome: id,
    fronteira: null,
    base: '2025-01-01',
    cota_base: 1,
    fim: '2025-06-30',
    cota_fim: 1 + retorno,
    retorno,
    parcial: false,
    comparacao: null,
  };
}

function cls(id: string, windows: PerformanceWindow[]): RankingClass {
  return {
    classe_id: id,
    classe: id,
    encerrada: false,
    fundo_id: 'f',
    fundo: 'Fundo',
    data_de_referencia: '2025-06-30',
    primeira_carteira: null,
    carteiras: 10,
    benchmark: CDI,
    janelas: windows,
    eventos_fora_do_ajuste: 0,
    candidatos_a_evento: 0,
  };
}

describe('rankClasses', () => {
  it('ordena do maior para o menor retorno e manda quem não tem a janela para o fim', () => {
    const rows = rankClasses(
      [
        cls('B', [window('ano', 0.05)]),
        cls('SEM', [window('mes', 0.9)]),
        cls('A', [window('ano', 0.12)]),
        cls('C', [window('ano', -0.02)]),
      ],
      'ano'
    );
    expect(rows.map((row) => row.cls.classe_id)).toEqual(['A', 'B', 'C', 'SEM']);
    expect(rows.map((row) => row.position)).toEqual([1, 2, 3, null]);
  });
});

describe('referenceNotice e isLagging', () => {
  it('avisa só com mais de uma data', () => {
    expect(referenceNotice(['2025-06-30'])).toBeNull();
    expect(referenceNotice(['2025-06-30', '2025-06-12'])).toContain('(de 12/06/2025 a 30/06/2025)');
  });
  it('marca a classe mais de 10 dias atrás da mais recente, e não a encerrada', () => {
    const dates = ['2025-06-12', '2025-06-27', '2025-06-30'];
    expect(isLagging('2025-06-12', dates)).toBe(true);
    // Um ou dois dias de diferença são o ritmo normal dos arquivos.
    expect(isLagging('2025-06-27', dates)).toBe(false);
    expect(isLagging('2025-06-30', dates)).toBe(false);
    expect(isLagging('2025-06-12', dates, true)).toBe(false);
    expect(isLagging(null, dates)).toBe(false);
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

describe('query e chaves', () => {
  it('preserva os parâmetros da faixa ao mudar os da tela', () => {
    const search = 'data=2025-06-30&conhecido=2025-07-01&visao=benchmarks';
    expect(updateQuery(search, { visao: null, classe: 'c1' })).toBe(
      'data=2025-06-30&conhecido=2025-07-01&classe=c1'
    );
    expect(hrefWith('/p', 'data=2025-06-30', { classe: null })).toBe('/p?data=2025-06-30');
    expect(hrefWith('/p', '', { classe: null })).toBe('/p');
  });
  it('lê visão e janela com padrão', () => {
    expect(parseView('benchmarks')).toBe('benchmarks');
    expect(parseView('x')).toBe('ranking');
    expect(parseWindow('12m')).toBe('12m');
    expect(parseWindow(null)).toBe('ano');
  });
  it('ida e volta das chaves de recurso', () => {
    expect(parseRankingKey(rankingKey('2025-06-30', 2))).toBe('2025-06-30');
    expect(parseRankingKey(rankingKey(null, 0))).toBeNull();
    expect(parseDetailKey(detailKey('abc', '2025-06-30', 1))).toEqual({
      classId: 'abc',
      asOf: '2025-06-30',
    });
    expect(parseDetailKey(detailKey('abc', null, 1))).toEqual({ classId: 'abc', asOf: null });
  });
});

describe('seriesTableRows e classesWithoutBenchmark', () => {
  it('traz as 60 mais recentes, e até 400 com mostrar tudo', () => {
    const series = Array.from({ length: 500 }, (_, i) => i);
    expect(seriesTableRows(series, false).rows).toHaveLength(60);
    expect(seriesTableRows(series, false).rows[0]).toBe(499);
    expect(seriesTableRows(series, true).rows).toHaveLength(400);
  });
  it('lista as classes sem benchmark vigente', () => {
    const row = (classId: string, until: string | null): BenchmarkRow => ({
      id: classId + String(until),
      classe_id: classId,
      classe: null,
      fundo: null,
      nome: 'CDI',
      tipo: 'indice',
      indice: 'CDI',
      percentual: null,
      spread: null,
      vigente_desde: '2025-01-01',
      vigente_ate: until,
      origem: 'regulamento',
      cadastrado_por: null,
      cadastrado_em: '2025-01-01T00:00:00Z',
    });
    const classes = [
      { classe_id: 'a', classe: 'A', fundo: 'F' },
      { classe_id: 'b', classe: 'B', fundo: 'F' },
    ];
    expect(
      classesWithoutBenchmark(classes, [row('a', null), row('b', '2025-03-01')]).map(
        (item) => item.classe_id
      )
    ).toEqual(['b']);
  });
});
