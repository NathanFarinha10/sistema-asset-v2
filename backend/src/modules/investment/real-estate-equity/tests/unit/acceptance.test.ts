import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import projectionFixtures from '../fixtures/projections.json';
import santuaFlow from '../fixtures/santuaFlow.json';
import { projectionFromFlow, type FlowRow } from '../../utils/cashFlow';
import { runCapitalControl } from '../../utils/capitalControl';
import { constructionCurve } from '../../utils/constructionCurve';
import { discountFlow, dcfSensitivity } from '../../utils/dcf';
import {
  computeProjection,
  consolidateProjection,
  type ProjectionRow,
} from '../../utils/projection';

/**
 * Os números de aceitação do pacote real-estate-equity (seção 5), conferidos nos dados reais do
 * sistema anterior: projeção mensal de Santuá, Senda, Uniq, Jd da Luz e Santuá 2 (fixture extraída
 * de `exportacao/projecoes.csv`) e o fluxo por rubrica de Santuá (`exportacao/fluxos.csv`). Os
 * valores esperados vêm de `exportacao/aceitacao.json`, gerado em 24/11/2026.
 *
 * As TIRs do pacote vêm arredondadas (quatro casas, três no controle de capital), por isso a
 * tolerância. Os valores em reais fecham ao centavo.
 */

const fixtures = z
  .record(z.string(), z.array(z.tuple([z.string(), z.number().nullable(), z.number().nullable()])))
  .parse(projectionFixtures);

const rowsOf = (name: string): ProjectionRow[] =>
  fixtures[name].map(([month, before, after]) => ({
    month,
    beforeFinancing: before,
    afterFinancing: after,
  }));

const cents = (value: number, expected: number) => expect(value).toBeCloseTo(expected, 1);
const irr = (value: number | null, expected: number, tolerance = 0.00006) => {
  expect(value).not.toBeNull();
  expect(Math.abs((value as number) - expected)).toBeLessThanOrEqual(tolerance);
};

describe('caso 11 · Santuá pela planilha', () => {
  const { summary } = computeProjection(rowsOf('Santuá'));

  it('resultado, custo do financiamento e capital poupado', () => {
    cents(summary.totalAfter, 4_955_377.56);
    cents(summary.totalBefore, 10_683_234.68);
    cents(summary.financingCost, 5_727_857.12);
    cents(summary.capitalSavedByFinancing, 24_044_267.23);
  });

  it('capital exigido, mês do pico e payback', () => {
    cents(summary.peakExposureAfter, 26_076_972);
    cents(summary.peakExposureBefore, 50_121_239.23);
    expect(summary.peakExposureMonthAfter).toBe('2027-07');
    expect(summary.breakevenMonthAfter).toBe('2029-06');
  });

  it('TIR e horizonte', () => {
    irr(summary.irrAfter, 0.0863);
    irr(summary.irrBefore, 0.1254);
    expect(summary.start).toBe('2021-12');
    expect(summary.end).toBe('2032-11');
    expect(summary.months).toBe(129);
  });
});

describe('casos 14 e 15 · Uniq e Santuá 2', () => {
  it('Uniq: resultado, capital exigido, TIR e payback', () => {
    const { summary } = computeProjection(rowsOf('Uniq'));
    cents(summary.totalAfter, 5_194_921.75);
    cents(summary.peakExposureAfter, 7_614_985.22);
    expect(summary.peakExposureMonthAfter).toBe('2026-01');
    irr(summary.irrAfter, 0.1851);
    expect(summary.breakevenMonthAfter).toBe('2026-11');
  });

  it('Santuá 2: resultado, capital exigido, TIR e payback', () => {
    const { summary } = computeProjection(rowsOf('RP015 - Santuá 2'));
    cents(summary.totalAfter, 16_340_560.9);
    cents(summary.peakExposureAfter, 16_842_252.78);
    expect(summary.peakExposureMonthAfter).toBe('2029-10');
    irr(summary.irrAfter, 0.3939);
    expect(summary.breakevenMonthAfter).toBe('2030-06');
  });
});

describe('casos 8 e 9 · Palme Book (Santuá, Senda, Uniq e Jd da Luz a 100%)', () => {
  const names = ['Santuá', 'Senda', 'Uniq', 'Jd da Luz'];
  const book = consolidateProjection(
    names.map((name) => ({ projectId: name, stakePct: 100, rows: rowsOf(name) })),
  );
  const { summary } = book;

  it('o consolidado com financiamento', () => {
    cents(summary.totalAfter, 33_663_762.96);
    cents(summary.peakExposureAfter, 52_634_322.92);
    expect(summary.peakExposureMonthAfter).toBe('2028-03');
    expect(summary.breakevenMonthAfter).toBe('2029-11');
    irr(summary.irrAfter, 0.1551);
  });

  it('o consolidado sem financiamento', () => {
    cents(summary.totalBefore, 71_914_720.09);
    cents(summary.peakExposureBefore, 102_195_067.72);
    expect(summary.peakExposureMonthBefore).toBe('2029-01');
    expect(summary.breakevenMonthBefore).toBe('2029-08');
    irr(summary.irrBefore, 0.1685);
  });

  it('o custo do financiamento e o capital que ele poupou', () => {
    cents(summary.financingCost, 38_250_957.13);
    cents(summary.capitalSavedByFinancing, 49_560_744.8);
    expect(summary.months).toBe(150);
    expect(summary.start).toBe('2021-09');
    expect(summary.end).toBe('2034-02');
  });

  it('o consolidado NÃO é a soma dos projetos: o pico da curva somada vale menos que a soma dos picos', () => {
    const peakSums = names.reduce(
      (acc, name) => {
        const own = computeProjection(rowsOf(name)).summary;
        return {
          after: acc.after + own.peakExposureAfter,
          before: acc.before + own.peakExposureBefore,
        };
      },
      { after: 0, before: 0 },
    );
    cents(peakSums.after, 79_562_217.11);
    cents(peakSums.before, 217_244_087.54);
    expect(summary.peakExposureAfter).toBeLessThan(peakSums.after);
    expect(summary.peakExposureBefore).toBeLessThan(peakSums.before);
  });

  it('o resultado do book é a soma dos resultados (a conta é a mesma)', () => {
    const sum = names.reduce(
      (acc, name) => acc + computeProjection(rowsOf(name)).summary.totalAfter,
      0,
    );
    cents(summary.totalAfter, sum);
  });
});

describe('caso 12 · DCF de Santuá a 15% a.a., data-base 24/11/2026', () => {
  const flow = rowsOf('Santuá').map((r) => ({ month: r.month, flow: r.afterFinancing ?? 0 }));
  const result = discountFlow(flow, '2026-11-24', 15);

  it('valor presente, nominal e janela', () => {
    cents(result.presentValue, 18_432_517.62);
    cents(result.nominal, 24_431_362.08);
    expect(result.months).toHaveLength(73);
    expect(result.firstMonth).toBe('2026-11');
    expect(result.lastMonth).toBe('2032-11');
  });

  it('sensibilidade de ±2 pontos', () => {
    const expected = new Map([
      [13, 19_099_251.14],
      [14, 18_761_618.7],
      [15, 18_432_517.62],
      [16, 18_111_647.33],
      [17, 17_798_720.59],
    ]);
    for (const line of dcfSensitivity(flow, '2026-11-24', 15)) {
      cents(line.presentValue, expected.get(line.ratePct) as number);
    }
  });
});

describe('caso 13 · controle de capital de Santuá', () => {
  const result = runCapitalControl(
    rowsOf('Santuá').map((r) => ({ month: r.month, net: r.afterFinancing ?? 0 })),
  );

  it('chamado, devolvido, líquido e pico', () => {
    expect(result.applicable).toBe(true);
    cents(result.totalCalled, 26_076_972);
    cents(result.totalReturned, 31_032_349.56);
    cents(result.netInvested, -4_955_377.56);
    cents(result.peakExposure, 26_076_972);
    expect(result.peakExposureMonth).toBe('2027-07');
  });

  it('marcos e TIR, que com a TIR única bate com a do pacote', () => {
    expect(result.firstCallMonth).toBe('2021-12');
    expect(result.firstReturnMonth).toBe('2027-08');
    expect(result.paybackMonth).toBe('2029-06');
    // O pacote traz 0,083 (três casas); a TIR do projeto, 0,0863, é de outro fluxo.
    irr(result.irr, 0.083, 0.0006);
  });
});

describe('caso 16 e 18 · curva de obra e fluxo por rubrica de Santuá', () => {
  const rows = santuaFlow as FlowRow[];

  it('a curva financeira está em 52,52% em 11/2026', () => {
    const curve = constructionCurve(rows, '2026-11');
    expect(curve.today?.pct).toBeCloseTo(52.52, 1);
  });

  it('as rubricas reproduzem a projeção da planilha mês a mês (diferença máxima de R$ 0,03)', () => {
    const derived = new Map(projectionFromFlow(rows).map((p) => [p.month, p]));
    let compared = 0;
    for (const [month, before, after] of fixtures.Santuá) {
      const row = derived.get(month);
      expect(row, `mês ${month} ausente`).toBeDefined();
      if (before !== null) {
        expect(Math.abs((row?.beforeFinancing as number) - before)).toBeLessThanOrEqual(0.03);
      }
      if (after !== null) {
        expect(Math.abs((row?.afterFinancing as number) - after)).toBeLessThanOrEqual(0.03);
      }
      compared += 1;
    }
    expect(compared).toBe(129);
  });
});
