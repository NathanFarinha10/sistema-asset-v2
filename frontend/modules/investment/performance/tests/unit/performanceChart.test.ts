import { describe, expect, it } from 'vitest';

import {
  chartGeometry,
  dayNumber,
  isoFromDay,
  nearestIndex,
  niceScale,
  sampleSeries,
  type ChartPoint,
  type Frame,
} from '../../utils/performanceChart';

const FRAME: Frame = { width: 720, height: 300, left: 64, right: 16, top: 12, bottom: 36 };

function makeSeries(count: number): ChartPoint[] {
  return Array.from({ length: count }, (_, i) => ({
    data: isoFromDay(dayNumber('2020-01-01') + i),
    fundo: i / 1000,
    benchmark: i < 5 ? null : i / 2000,
  }));
}

describe('sampleSeries', () => {
  it('devolve a série inteira quando cabe no limite', () => {
    const series = makeSeries(50);
    expect(sampleSeries(series, 400)).toBe(series);
  });
  it('limita o desenho mantendo o primeiro e o último ponto, em ordem', () => {
    const series = makeSeries(2400);
    const out = sampleSeries(series, 400);
    expect(out.length).toBeLessThanOrEqual(400);
    expect(out[0]).toBe(series[0]);
    expect(out[out.length - 1]).toBe(series[2399]);
    const days = out.map((point) => dayNumber(point.data));
    expect([...days].sort((a, b) => a - b)).toEqual(days);
  });
});

describe('chartGeometry', () => {
  it('quebra a linha do benchmark onde ele é nulo e sempre inclui o zero', () => {
    const g = chartGeometry(makeSeries(10), FRAME);
    expect(g.path('benchmark').startsWith('M')).toBe(true);
    expect(g.path('fundo').split('M')).toHaveLength(2);
    expect(g.yScale.min).toBeLessThanOrEqual(0);
    expect(g.xs).toHaveLength(10);
  });
  it('não desenha benchmark sem pontos com valor', () => {
    const g = chartGeometry(
      [
        { data: '2020-01-01', fundo: 0, benchmark: null },
        { data: '2020-01-02', fundo: 0.01, benchmark: null },
      ],
      FRAME
    );
    expect(g.path('benchmark')).toBe('');
  });
});

describe('nearestIndex e niceScale', () => {
  it('acha o ponto mais próximo', () => {
    expect(nearestIndex([10, 20, 30], 24)).toBe(1);
    expect(nearestIndex([], 5)).toBe(-1);
  });
  it('cobre o intervalo com tiques redondos', () => {
    const scale = niceScale(-1.2, 7.4);
    expect(scale.min).toBeLessThanOrEqual(-1.2);
    expect(scale.max).toBeGreaterThanOrEqual(7.4);
  });
});
