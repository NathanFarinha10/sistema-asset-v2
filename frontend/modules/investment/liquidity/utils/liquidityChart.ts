import type { CurvePoint } from '../schemas/liquidity.schemas';

import { stepLabel } from './liquidity';

/**
 * A geometria da curva de desmonte (pura): escalas e caminho em degraus. É desenho, não conta
 * de negócio: os pontos e os percentuais sobre os ativos vêm prontos da API.
 */

export interface Frame {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** O eixo Y é sempre de 0 a 100% dos ativos. */
export const Y_TICKS = [0, 25, 50, 75, 100];

/** Os degraus de prazo padrão, quando a API não manda a lista. */
export const DEFAULT_X_TICKS = [0, 1, 5, 30, 90, 360];

/**
 * O eixo X é a raiz quadrada do dia: os primeiros dias (D0, D+1, D+5) ficam legíveis sem
 * esconder os 360 dias do horizonte.
 */
export const X_SCALE_NOTE =
  'O eixo dos dias usa escala de raiz quadrada, para os primeiros dias ficarem legíveis.';

/** Posição do dia no eixo, de 0 a 1, pela raiz quadrada; fora de 0 a horizonte, prende nas pontas. */
export function xFraction(day: number, horizon: number): number {
  if (horizon <= 0) return 0;
  return Math.sqrt(Math.min(Math.max(day / horizon, 0), 1));
}

/** Prende o percentual em 0–100: o eixo não passa disso. */
export function clampPct(value: number): number {
  return Math.min(Math.max(value, 0), 100);
}

/** Pontos em ordem crescente de dia; a API manda ordenado, o desenho não confia nisso. */
export function sortPoints(points: CurvePoint[]): CurvePoint[] {
  return [...points].sort((a, b) => a.dia - b.dia);
}

export interface ChartGeometry {
  /** Os pontos na ordem crescente de dia, a mesma de `xs` e `ys`. */
  points: CurvePoint[];
  xs: number[];
  ys: number[];
  x: (day: number) => number;
  y: (pctOfAssets: number) => number;
  /** Caminho em degraus: o caixa de um ponto vale até o dia do próximo. */
  path: string;
  xTicks: { x: number; label: string }[];
  yTicks: { y: number; label: string }[];
}

export function chartGeometry(
  rawPoints: CurvePoint[],
  horizon: number,
  frame: Frame,
  tickDays: number[] = DEFAULT_X_TICKS
): ChartGeometry {
  const points = sortPoints(rawPoints);
  const innerW = frame.width - frame.left - frame.right;
  const innerH = frame.height - frame.top - frame.bottom;
  const x = (day: number) => frame.left + xFraction(day, horizon) * innerW;
  const y = (pct: number) => frame.top + (1 - clampPct(pct) / 100) * innerH;

  const xs = points.map((point) => x(point.dia));
  const ys = points.map((point) => y(point.pct_ativos));

  const parts: string[] = [];
  points.forEach((_, index) => {
    const px = (xs[index] ?? 0).toFixed(1);
    const py = (ys[index] ?? 0).toFixed(1);
    parts.push(index === 0 ? `M${px},${py}` : `H${px} V${py}`);
  });
  const lastX = xs[xs.length - 1];
  if (lastX !== undefined && lastX < x(horizon)) parts.push(`H${x(horizon).toFixed(1)}`);

  const days = (tickDays.length > 0 ? tickDays : DEFAULT_X_TICKS).filter(
    (day) => day >= 0 && day <= horizon
  );
  const uniqueDays = [...new Set(days)].sort((a, b) => a - b);

  return {
    points,
    xs,
    ys,
    x,
    y,
    path: parts.join(' '),
    xTicks: uniqueDays.map((day) => ({ x: x(day), label: stepLabel(day) })),
    yTicks: Y_TICKS.map((tick) => ({ y: y(tick), label: `${tick}%` })),
  };
}

/**
 * O índice do ponto que vale numa posição horizontal: o último cujo degrau já começou.
 * Antes do primeiro ponto, o primeiro; sem pontos, -1.
 */
export function activeIndex(xs: number[], target: number): number {
  if (xs.length === 0) return -1;
  let found = 0;
  xs.forEach((value, index) => {
    if (value <= target) found = index;
  });
  return found;
}
