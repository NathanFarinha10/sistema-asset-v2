import { describe, expect, it } from 'vitest';

import { niceScale, sampleSeries, seriesGeometry } from '@/shared/utils/chartScale';

const FRAME = { width: 200, height: 100, left: 0, right: 0, top: 0, bottom: 0 };

describe('geometria de uma série no tempo', () => {
  const points = [
    { data: '2026-01-01', value: 10 },
    { data: '2026-01-11', value: 20 },
  ];

  it('com área, a escala começa no zero e a área fecha na base', () => {
    const g = seriesGeometry(points, FRAME, { fromZero: true });
    expect(g.yScale.min).toBe(0);
    expect(g.xs).toEqual([0, 200]);
    expect(g.area.endsWith('Z')).toBe(true);
    expect(g.area).toContain(`L200.0,${g.y(0).toFixed(1)}`);
  });

  it('sem área, a escala cobre só o intervalo dos valores', () => {
    expect(seriesGeometry(points, FRAME).yScale.min).toBe(10);
  });

  it('tiques do eixo X em datas, do primeiro ao último dia', () => {
    const ticks = seriesGeometry(points, FRAME, { xTickCount: 3 }).xTicks;
    expect(ticks.map((t) => t.label)).toEqual(['01/01/2026', '06/01/2026', '11/01/2026']);
  });

  it('série vazia não quebra', () => {
    const g = seriesGeometry([], FRAME, { fromZero: true });
    expect(g.line).toBe('');
    expect(g.area).toBe('');
    expect(g.xTicks).toEqual([]);
  });
});

describe('escala e amostragem', () => {
  it('tiques redondos', () => {
    expect(niceScale(0, 26_000_000).ticks).toEqual([0, 10_000_000, 20_000_000, 30_000_000]);
  });

  it('amostra mantendo o primeiro e o último', () => {
    const many = Array.from({ length: 1000 }, (_, i) => ({ data: String(i) }));
    const drawn = sampleSeries(many, 10);
    expect(drawn).toHaveLength(10);
    expect(drawn[0]).toBe(many[0]);
    expect(drawn[9]).toBe(many[999]);
  });
});
