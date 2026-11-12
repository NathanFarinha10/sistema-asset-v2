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
} from '../../utils/quotaChart';

const FRAME: Frame = { width: 720, height: 300, left: 64, right: 16, top: 12, bottom: 36 };

/** `count` dias corridos a partir de 2020-01-01, cota subindo 1 por dia. */
function makeSeries(count: number): ChartPoint[] {
  return Array.from({ length: count }, (_, i) => ({
    data: isoFromDay(dayNumber('2020-01-01') + i),
    cota: 100 + i,
    cota_ajustada: 100 + i * 1.5,
  }));
}

describe('dayNumber e isoFromDay', () => {
  it('são inversas e contam dias corridos', () => {
    expect(dayNumber('2020-01-02') - dayNumber('2020-01-01')).toBe(1);
    expect(isoFromDay(dayNumber('2024-02-29'))).toBe('2024-02-29');
  });
  it('data inválida vira 0', () => {
    expect(dayNumber('abc')).toBe(0);
  });
});

describe('sampleSeries', () => {
  it('devolve a série inteira quando cabe no limite', () => {
    const series = makeSeries(50);
    expect(sampleSeries(series, 400, [])).toBe(series);
  });

  it('reduz 2.300 pontos a no máximo o limite, em ordem', () => {
    const series = makeSeries(2300);
    const sampled = sampleSeries(series, 400, []);
    expect(sampled.length).toBeLessThanOrEqual(400);
    expect(sampled.length).toBeGreaterThan(300);
    const days = sampled.map((point) => dayNumber(point.data));
    expect(days).toEqual([...days].sort((a, b) => a - b));
  });

  it('mantém o primeiro, o último e os dias de evento', () => {
    const series = makeSeries(2300);
    const events = [series[137]?.data ?? '', series[1500]?.data ?? '', series[2298]?.data ?? ''];
    const dates = sampleSeries(series, 400, events).map((point) => point.data);
    expect(dates[0]).toBe(series[0]?.data);
    expect(dates[dates.length - 1]).toBe(series[2299]?.data);
    for (const date of events) expect(dates).toContain(date);
  });

  it('não repete pontos', () => {
    const series = makeSeries(1000);
    const dates = sampleSeries(series, 400, [series[10]?.data ?? '']).map((point) => point.data);
    expect(new Set(dates).size).toBe(dates.length);
  });
});

describe('niceScale', () => {
  it('cobre o intervalo com tiques redondos', () => {
    const scale = niceScale(98.2, 153.7);
    expect(scale.min).toBeLessThanOrEqual(98.2);
    expect(scale.max).toBeGreaterThanOrEqual(153.7);
    expect(scale.ticks[0]).toBe(scale.min);
    expect(scale.ticks[scale.ticks.length - 1]).toBe(scale.max);
    expect(scale.decimals).toBe(0);
  });
  it('usa casas decimais quando o passo é menor que 1', () => {
    const scale = niceScale(1.01, 1.09);
    expect(scale.decimals).toBeGreaterThan(0);
    expect(scale.min).toBeLessThanOrEqual(1.01);
    expect(scale.max).toBeGreaterThanOrEqual(1.09);
  });
  it('abre uma folga quando todos os valores são iguais', () => {
    const scale = niceScale(10, 10);
    expect(scale.max).toBeGreaterThan(scale.min);
  });
});

describe('chartGeometry', () => {
  it('põe o primeiro ponto na borda esquerda e o último na direita', () => {
    const g = chartGeometry(makeSeries(100), FRAME, []);
    expect(g.xs[0]).toBeCloseTo(FRAME.left);
    expect(g.xs[99]).toBeCloseTo(FRAME.width - FRAME.right);
  });

  it('usa um eixo Y só: valor maior fica mais acima', () => {
    const g = chartGeometry(makeSeries(100), FRAME, []);
    expect(g.y(150)).toBeLessThan(g.y(110));
    expect(g.y(g.yScale.max)).toBeCloseTo(FRAME.top);
    expect(g.y(g.yScale.min)).toBeCloseTo(FRAME.height - FRAME.bottom);
  });

  it('desenha um caminho por série, começando em M', () => {
    const g = chartGeometry(makeSeries(10), FRAME, []);
    expect(g.path('cota').startsWith('M')).toBe(true);
    expect(g.path('cota_ajustada').split('L')).toHaveLength(10);
  });

  it('marca só os dias de evento que caem dentro da série', () => {
    const series = makeSeries(100);
    const inside = series[40]?.data ?? '';
    const g = chartGeometry(series, FRAME, [inside, '2010-01-01']);
    expect(g.markers).toHaveLength(1);
    expect(g.markers[0]?.date).toBe(inside);
  });

  it('cinco rótulos no eixo X, do primeiro ao último dia', () => {
    const g = chartGeometry(makeSeries(100), FRAME, []);
    expect(g.xTicks).toHaveLength(5);
    expect(g.xTicks[0]?.label).toBe('01/01/2020');
  });

  it('série vazia não quebra', () => {
    const g = chartGeometry([], FRAME, ['2020-01-01']);
    expect(g.path('cota')).toBe('');
    expect(g.xTicks).toEqual([]);
    expect(g.markers).toEqual([]);
  });
});

describe('nearestIndex', () => {
  it('acha o ponto mais perto', () => {
    expect(nearestIndex([10, 20, 30], 26)).toBe(2);
    expect(nearestIndex([10, 20, 30], 14)).toBe(0);
  });
  it('sem pontos devolve -1', () => {
    expect(nearestIndex([], 5)).toBe(-1);
  });
});
