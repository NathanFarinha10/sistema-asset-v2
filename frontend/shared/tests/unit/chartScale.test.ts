import { describe, expect, it } from 'vitest';

import {
  barGeometry,
  dayNumber,
  multiSeriesGeometry,
  nearestWithin,
  niceScale,
  sampleSeries,
  seriesGeometry,
  stackedGeometry,
  valueAtDay,
} from '@/shared/utils/chartScale';

const FRAME = { width: 200, height: 100, left: 0, right: 0, top: 0, bottom: 0 };

describe('geometria de várias séries no mesmo eixo', () => {
  const a = [
    { data: '2026-01-01', value: 10 },
    { data: '2026-01-11', value: 20 },
  ];
  const b = [
    { data: '2026-01-06', value: 15 },
    { data: '2026-01-21', value: 30 },
  ];

  it('o eixo X cobre o primeiro e o último dia de todas, e o Y os valores de todas', () => {
    const g = multiSeriesGeometry([{ points: a }, { points: b }], FRAME);
    expect(g.x('2026-01-01')).toBe(0);
    expect(g.x('2026-01-21')).toBe(200);
    expect(g.yScale.min).toBeLessThanOrEqual(10);
    expect(g.yScale.max).toBeGreaterThanOrEqual(30);
    expect(g.paths[0]?.startsWith('M0.0,')).toBe(true);
    expect(g.dots[1]).toHaveLength(2);
  });

  it('a linha em degraus segue na horizontal e sobe na data da mudança', () => {
    const g = multiSeriesGeometry(
      [{ points: [...a, { data: '2026-01-21', value: 20 }], step: true }],
      FRAME
    );
    expect(g.paths[0]).toMatch(/^M0\.0,[\d.]+ H100\.0 V[\d.]+ H200\.0 V[\d.]+$/);
  });

  it('sem pontos, não há eixo nem tiques', () => {
    const g = multiSeriesGeometry([{ points: [] }], FRAME);
    expect(g.xTicks).toEqual([]);
    expect(g.paths).toEqual(['']);
  });
});

describe('valor de uma série numa data', () => {
  const monthly = [
    { data: '2026-08-01', value: 4.1 },
    { data: '2026-09-01', value: 4.3 },
  ];

  it('é o último ponto em ou antes da data, e nulo antes do primeiro', () => {
    expect(valueAtDay(monthly, dayNumber('2026-08-20'))?.value).toBe(4.1);
    expect(valueAtDay(monthly, dayNumber('2026-07-31'))).toBeNull();
  });

  it('depois do último ponto só vale dentro da tolerância', () => {
    expect(valueAtDay(monthly, dayNumber('2026-12-01'))).toBeNull();
    expect(valueAtDay(monthly, dayNumber('2026-09-25'), 45)?.value).toBe(4.3);
  });

  it('o ponto mais perto, só se estiver perto o bastante', () => {
    const focus = [{ data: '2026-12-01', value: 5.1 }];
    expect(nearestWithin(focus, dayNumber('2026-11-20'), 45)?.value).toBe(5.1);
    expect(nearestWithin(focus, dayNumber('2026-06-01'), 45)).toBeNull();
    expect(nearestWithin([], 100, 45)).toBeNull();
  });
});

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

describe('área empilhada', () => {
  const points = [
    { data: '2026-01-31', values: [10, 5] },
    { data: '2026-02-28', values: [20, 10] },
  ];
  const g = stackedGeometry(points, FRAME);

  it('a escala vai do zero ao maior total', () => {
    expect(g.yScale.min).toBe(0);
    expect(g.yScale.max).toBeGreaterThanOrEqual(30);
  });

  it('há uma camada por série, e a de cima fecha no total', () => {
    expect(g.layers).toHaveLength(2);
    // O topo da última camada, no segundo ponto, é o total (30).
    expect(g.layers[1]).toContain(`${g.y(30).toFixed(1)}`);
    expect(g.xs[0]).toBe(0);
    expect(g.xs[1]).toBe(200);
  });

  it('valor negativo não desce da base e a série vazia não desenha', () => {
    const negative = stackedGeometry([{ data: '2026-01-31', values: [-5, 4] }], FRAME);
    expect(negative.yScale.max).toBeGreaterThanOrEqual(4);
    expect(stackedGeometry([], FRAME).layers).toEqual([]);
  });
});

describe('barras de dois sentidos', () => {
  const g = barGeometry([{ values: [30, -10] }, { values: [0, -20] }, { values: [15, 0] }], FRAME);

  it('o zero fica dentro da escala, com os dois lados cobertos', () => {
    expect(g.yScale.min).toBeLessThanOrEqual(-20);
    expect(g.yScale.max).toBeGreaterThanOrEqual(30);
    expect(g.zeroY).toBeGreaterThan(0);
    expect(g.zeroY).toBeLessThan(100);
  });

  it('o positivo sobe do zero e o negativo desce, e o grupo sem valor não tem trecho', () => {
    const [first, second] = g.groups;
    const up = first.find((s) => s.series === 0);
    const down = first.find((s) => s.series === 1);
    expect(up?.bottom).toBeCloseTo(g.zeroY);
    expect(up?.top).toBeLessThan(g.zeroY);
    expect(down?.top).toBeCloseTo(g.zeroY);
    expect(down?.bottom).toBeGreaterThan(g.zeroY);
    expect(second).toHaveLength(1);
  });

  it('a barra cabe no espaço do grupo', () => {
    expect(g.centers).toHaveLength(3);
    expect(g.barWidth).toBeLessThanOrEqual(200 / 3);
  });
});
