import { describe, expect, it } from 'vitest';

import type { CurvePoint } from '../../schemas/liquidity.schemas';
import {
  activeIndex,
  chartGeometry,
  clampPct,
  sortPoints,
  xFraction,
  type Frame,
} from '../../utils/liquidityChart';

const FRAME: Frame = { width: 400, height: 200, left: 40, right: 10, top: 10, bottom: 30 };

const point = (dia: number, pct: number): CurvePoint => ({
  dia,
  caixa: pct * 1000,
  pct_ativos: pct,
});

describe('xFraction', () => {
  it('usa a raiz quadrada do dia sobre o horizonte', () => {
    expect(xFraction(0, 360)).toBe(0);
    expect(xFraction(90, 360)).toBeCloseTo(0.5, 10);
    expect(xFraction(360, 360)).toBe(1);
  });

  it('prende dias fora do horizonte nas pontas', () => {
    expect(xFraction(-5, 360)).toBe(0);
    expect(xFraction(500, 360)).toBe(1);
  });

  it('horizonte zero não quebra', () => {
    expect(xFraction(10, 0)).toBe(0);
  });
});

describe('clampPct', () => {
  it('prende o percentual em 0 a 100', () => {
    expect(clampPct(-3)).toBe(0);
    expect(clampPct(42)).toBe(42);
    expect(clampPct(140)).toBe(100);
  });
});

describe('sortPoints', () => {
  it('ordena por dia sem alterar a lista original', () => {
    const original = [point(30, 40), point(0, 10)];
    expect(sortPoints(original).map((p) => p.dia)).toEqual([0, 30]);
    expect(original.map((p) => p.dia)).toEqual([30, 0]);
  });
});

describe('chartGeometry', () => {
  const geometry = chartGeometry([point(0, 20), point(90, 60), point(360, 100)], 360, FRAME);

  it('posiciona o D0 na borda esquerda e o horizonte na direita', () => {
    expect(geometry.xs[0]).toBe(40);
    expect(geometry.xs[2]).toBe(390);
  });

  it('o eixo Y vai de 0 (embaixo) a 100% (em cima)', () => {
    expect(geometry.y(0)).toBe(170);
    expect(geometry.y(100)).toBe(10);
    expect(geometry.y(250)).toBe(10);
  });

  it('desenha em degraus: o caixa vale até o dia do próximo ponto', () => {
    expect(geometry.path).toBe('M40.0,138.0 H215.0 V74.0 H390.0 V10.0');
  });

  it('estende o último degrau até o horizonte', () => {
    const open = chartGeometry([point(0, 20), point(30, 50)], 360, FRAME);
    expect(open.path.endsWith('H390.0')).toBe(true);
  });

  it('rotula os tiques com D0 e D+n', () => {
    expect(geometry.xTicks.map((tick) => tick.label)).toEqual([
      'D0',
      'D+1',
      'D+5',
      'D+30',
      'D+90',
      'D+360',
    ]);
    expect(geometry.yTicks.map((tick) => tick.label)).toEqual(['0%', '25%', '50%', '75%', '100%']);
  });

  it('só mostra tiques dentro do horizonte e sem repetir', () => {
    const short = chartGeometry([point(0, 10)], 90, FRAME, [0, 30, 30, 90, 360]);
    expect(short.xTicks.map((tick) => tick.label)).toEqual(['D0', 'D+30', 'D+90']);
  });

  it('sem pontos não desenha nada', () => {
    const empty = chartGeometry([], 360, FRAME);
    expect(empty.path).toBe('');
    expect(empty.xs).toEqual([]);
  });
});

describe('activeIndex', () => {
  const xs = [40, 100, 215];

  it('devolve o último ponto cujo degrau já começou', () => {
    expect(activeIndex(xs, 100)).toBe(1);
    expect(activeIndex(xs, 150)).toBe(1);
    expect(activeIndex(xs, 300)).toBe(2);
  });

  it('antes do primeiro ponto, o primeiro', () => {
    expect(activeIndex(xs, 10)).toBe(0);
  });

  it('sem pontos, -1', () => {
    expect(activeIndex([], 50)).toBe(-1);
  });
});
