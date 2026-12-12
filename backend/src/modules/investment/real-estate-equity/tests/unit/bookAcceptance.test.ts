import { describe, expect, it } from 'vitest';

import { simulateBook } from '../../utils/book';
import { buildProjectDetail, navBridge } from '../../utils/projectDetail';
import { pacoteReferenceDate, projectNamed } from '../support/pacote';

/**
 * O Palme Book e a página do empreendimento sobre os dados reais do pacote real-estate-equity
 * (casos 8 a 10, 11 a 13 e 16): Santuá, Senda, Uniq e Jd da Luz a 100%, com a obra do book, e a
 * ponte de NAV, o DCF e o controle de capital de Santuá.
 */

const reais = (value: number, target: number) => expect(Math.abs(value - target)).toBeLessThan(10);
const near = (value: number | null, target: number, tolerance: number) => {
  expect(value).not.toBeNull();
  expect(Math.abs((value as number) - target)).toBeLessThanOrEqual(tolerance);
};

const NAMES = ['Santuá', 'Senda', 'Uniq', 'Jd da Luz'];
const book = simulateBook(
  NAMES.map((name) => ({ project: projectNamed(name), stakePct: 100 })),
  pacoteReferenceDate.slice(0, 7),
);

describe('caso 8 · Palme Book, projeto a projeto', () => {
  const expected: Record<string, [number, number, number, number, string, string]> = {
    // capital antes, resultado antes, capital após, resultado após, payback antes, payback após
    Santuá: [50_121_239.23, 10_683_234.68, 26_076_972, 4_955_377.56, '2028-05', '2029-06'],
    Senda: [65_358_004.42, 27_276_668.55, 17_139_258.13, 8_905_401.4, '2029-07', '2029-07'],
    Uniq: [46_929_998.1, 14_076_368.6, 7_614_985.22, 5_194_921.75, '2027-08', '2026-11'],
    'Jd da Luz': [54_834_845.79, 19_878_448.26, 28_731_001.76, 14_608_062.25, '2030-02', '2030-07'],
  };

  it('capital exigido, resultado e payback nos dois cenários', () => {
    for (const item of book.items) {
      const [peakBefore, profitBefore, peakAfter, profitAfter, paybackBefore, paybackAfter] =
        expected[item.name];
      reais(item.scenarios?.before.peakExposure as number, peakBefore);
      reais(item.scenarios?.before.profit as number, profitBefore);
      reais(item.scenarios?.after.peakExposure as number, peakAfter);
      reais(item.scenarios?.after.profit as number, profitAfter);
      expect(item.scenarios?.before.breakevenMonth).toBe(paybackBefore);
      expect(item.scenarios?.after.breakevenMonth).toBe(paybackAfter);
    }
  });

  it('o VGV alocado de cada projeto, e o total', () => {
    const vgv = Object.fromEntries(book.items.map((i) => [i.name, i.allocatedVgv]));
    reais(vgv.Santuá, 92_640_977.64);
    reais(vgv.Senda, 137_218_340.01);
    reais(vgv.Uniq, 80_528_779.7);
    reais(vgv['Jd da Luz'], 124_058_026.59);
    reais(book.totalAllocatedVgv, 434_446_123.94);
  });
});

describe('casos 8 e 9 · Palme Book consolidado', () => {
  it('o consolidado com e sem financiamento', () => {
    reais(book.summary.totalAfter, 33_663_762.96);
    reais(book.summary.peakExposureAfter, 52_634_322.92);
    reais(book.summary.totalBefore, 71_914_720.09);
    reais(book.summary.peakExposureBefore, 102_195_067.72);
    near(book.summary.irrAfter, 0.1551, 0.00006);
    near(book.summary.irrBefore, 0.1685, 0.00006);
    expect(book.summary.peakExposureMonthAfter).toBe('2028-03');
    expect(book.summary.months).toBe(150);
  });

  it('o capital do book é menor que a soma dos capitais dos projetos', () => {
    const sumAfter = book.items.reduce((acc, i) => acc + (i.scenarios?.after.peakExposure ?? 0), 0);
    reais(sumAfter, 79_562_217.11);
    expect(book.summary.peakExposureAfter).toBeLessThan(sumAfter);
  });

  it('a fatia multiplica o fluxo: metade do book é metade do capital e do resultado', () => {
    const half = simulateBook(
      NAMES.map((name) => ({ project: projectNamed(name), stakePct: 50 })),
      pacoteReferenceDate.slice(0, 7),
    );
    reais(half.summary.peakExposureAfter, book.summary.peakExposureAfter / 2);
    reais(half.summary.totalAfter, book.summary.totalAfter / 2);
    near(half.summary.irrAfter, book.summary.irrAfter as number, 1e-9);
    expect(half.totalAllocatedVgv).toBeCloseTo(book.totalAllocatedVgv / 2, 2);
  });
});

describe('fluxo de cada projeto no book', () => {
  it('a soma do fluxo mensal dos projetos é o fluxo mensal do book, mês a mês', () => {
    for (const month of book.monthlyFlow) {
      const sumAfter = book.items.reduce(
        (acc, i) => acc + (i.monthlyFlow.find((p) => p.month === month.month)?.afterFinancing ?? 0),
        0,
      );
      const sumBefore = book.items.reduce(
        (acc, i) =>
          acc + (i.monthlyFlow.find((p) => p.month === month.month)?.beforeFinancing ?? 0),
        0,
      );
      expect(Math.abs(sumAfter - month.afterFinancing)).toBeLessThan(0.01);
      expect(Math.abs(sumBefore - month.beforeFinancing)).toBeLessThan(0.01);
    }
  });

  it('a fatia multiplica o fluxo de cada projeto', () => {
    const half = simulateBook(
      NAMES.map((name) => ({ project: projectNamed(name), stakePct: 50 })),
      pacoteReferenceDate.slice(0, 7),
    );
    const full = book.items[0].monthlyFlow;
    const halved = half.items[0].monthlyFlow;
    expect(halved).toHaveLength(full.length);
    expect(halved[10].afterFinancing).toBeCloseTo(full[10].afterFinancing / 2, 2);
  });
});
describe('caso 10 · obra do Palme Book', () => {
  it('total alocado, janela, pico e executado até 11/2026', () => {
    reais(book.construction.total, 246_517_042.73);
    expect(book.construction.start).toBe('2021-10');
    expect(book.construction.end).toBe('2029-10');
    expect(book.construction.peak?.month).toBe('2026-10');
    reais(book.construction.peak?.value as number, 7_937_233.14);
    expect(book.construction.todayPct).toBeCloseTo(36.43, 1);
    expect(book.construction.fullCostProjects).toEqual([]);
  });

  it('a linha do tempo: marcos e financiamento de Santuá', () => {
    const santua = book.timeline.find((t) => t.name === 'Santuá');
    expect(santua).toMatchObject({
      constructionStart: '2023-07',
      constructionEnd: '2028-06',
      financingStart: '2026-08',
      payoffMonth: '2028-05',
      delivery: '2027-11',
    });
    reais(santua?.financingDrawn as number, 35_350_000);
  });
});

describe('páginas do empreendimento · Santuá', () => {
  const detail = buildProjectDetail(projectNamed('Santuá'), pacoteReferenceDate);

  it('rentabilidade: resultado, capital, TIR e payback depois do financiamento', () => {
    reais(detail.metrics.projectedProfit as number, 4_955_377.56);
    reais(detail.metrics.peakExposure as number, 26_076_972);
    near(detail.metrics.projectedIrr, 0.0863, 0.00006);
    expect(detail.metrics.breakevenMonth).toBe('2029-06');
    expect(detail.metrics.source).toBe('spreadsheet');
  });

  it('NAV: a marcação mais recente vence; a ponte parte de zero', () => {
    expect(detail.metrics.navEstimate).toBe(3_350_000);
    expect(detail.navBridge.isAppraised).toBe(true);
    expect(detail.navBridge.lastValuationDate).toBe('2023-12-01');
    expect(detail.navBridge.periods[0].nav).toBe(3_350_000);
  });

  it('DCF a 15% a.a. (caso 12) e a sensibilidade', () => {
    expect(detail.dcf?.ratePct).toBe(15);
    reais(detail.dcf?.result.presentValue as number, 18_432_517.62);
    expect(detail.dcf?.sensitivity.map((s) => s.ratePct)).toEqual([13, 14, 15, 16, 17]);
  });

  it('controle de capital (caso 13), modelado', () => {
    reais(detail.capitalControl?.totalCalled as number, 26_076_972);
    reais(detail.capitalControl?.totalReturned as number, 31_032_349.56);
    near(detail.capitalControl?.irr ?? null, 0.083, 0.0006);
  });

  it('curva de obra financeira em 52,52% em 11/2026 (caso 16)', () => {
    expect(detail.curve.today?.pct).toBeCloseTo(52.52, 1);
  });

  it('a grade tem os meses com rubrica e a medição física do projeto', () => {
    expect(detail.flowSeries.length).toBeGreaterThan(100);
    expect(detail.measurements.at(-1)?.constructionPct).toBeCloseTo(31.28, 2);
  });
});

describe('ponte de NAV', () => {
  const movements = [
    { date: '2024-01-10', kind: 'contribution' as const, value: 1000 },
    { date: '2024-06-10', kind: 'contribution' as const, value: 500 },
    { date: '2025-02-10', kind: 'distribution' as const, value: 300 },
  ];
  const valuations = [
    {
      date: '2024-06-10',
      method: 'laudo' as const,
      value: 1800,
      basis: 'projeto_100' as const,
      note: null,
    },
    {
      date: '2025-03-01',
      method: 'dcf' as const,
      value: 1700,
      basis: 'projeto_100' as const,
      note: null,
    },
  ];

  it('decompõe a variação entre marcações em aporte, distribuição e valorização', () => {
    const bridge = navBridge(movements, valuations, 1700, 1200);
    expect(bridge.periods).toEqual([
      {
        date: '2024-06-10',
        method: 'laudo',
        nav: 1800,
        contributions: 1500,
        distributions: 0,
        appreciation: 300,
      },
      {
        date: '2025-03-01',
        method: 'dcf',
        nav: 1700,
        contributions: 0,
        distributions: 300,
        appreciation: 200,
      },
    ]);
    expect(bridge.appreciation).toBe(500); // 1700 − 1200 aportados líquidos
  });

  it('um movimento do dia da marcação conta no período que ela fecha', () => {
    const bridge = navBridge(movements, valuations, 1700, 1200);
    expect(bridge.periods[0].contributions).toBe(1500); // inclui os 500 de 2024-06-10
  });

  it('sem marcação, não é avaliado e a ponte é vazia', () => {
    const bridge = navBridge(movements, [], null, 1200);
    expect(bridge.isAppraised).toBe(false);
    expect(bridge.periods).toEqual([]);
    expect(bridge.nav).toBeNull();
  });
});
