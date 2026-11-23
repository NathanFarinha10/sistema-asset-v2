import {
  dayNumber,
  isoFromDay,
  nearestIndex,
  niceScale,
  sampleSeries,
  type Frame,
  type Scale,
} from '@/shared/utils/chartScale';
import { formatDate } from '@/shared/utils/format';

/**
 * A geometria do gráfico das cotas (pura): as duas linhas, cota do arquivo e cota ajustada, e os
 * dias de evento. Datas, amostragem e escala vêm de `shared/utils/chartScale`.
 */

export { dayNumber, isoFromDay, nearestIndex, niceScale, sampleSeries };
export type { Frame, Scale };

export const CHART_SERIES = [
  { key: 'cota', label: 'Cota do arquivo' },
  { key: 'cota_ajustada', label: 'Cota ajustada' },
] as const;
export type ChartKey = (typeof CHART_SERIES)[number]['key'];

export interface ChartPoint {
  data: string;
  cota: number;
  cota_ajustada: number;
}

export const MAX_DRAWN_POINTS = 400;

export interface ChartGeometry {
  x: (day: number) => number;
  y: (value: number) => number;
  path: (key: ChartKey) => string;
  /** Posição horizontal de cada ponto, na ordem de `points`. */
  xs: number[];
  yScale: Scale;
  xTicks: { x: number; label: string }[];
  /** Posição horizontal dos dias marcados que caem dentro da série. */
  markers: { x: number; date: string }[];
}

/** Escalas e caminhos do gráfico. O eixo X é o tempo; o Y é único para as duas séries. */
export function chartGeometry(
  points: ChartPoint[],
  frame: Frame,
  markerDates: string[]
): ChartGeometry {
  const days = points.map((point) => dayNumber(point.data));
  const firstDay = days[0] ?? 0;
  const lastDay = days[days.length - 1] ?? firstDay;
  const span = Math.max(lastDay - firstDay, 1);
  const values = points.flatMap((point) => [point.cota, point.cota_ajustada]);
  const yScale = values.length
    ? niceScale(Math.min(...values), Math.max(...values))
    : niceScale(0, 1);
  const innerW = frame.width - frame.left - frame.right;
  const innerH = frame.height - frame.top - frame.bottom;
  const x = (day: number) => frame.left + ((day - firstDay) / span) * innerW;
  const y = (value: number) =>
    frame.top + (1 - (value - yScale.min) / (yScale.max - yScale.min || 1)) * innerH;

  const xs = days.map(x);
  const path = (key: ChartKey) =>
    points
      .map((point, i) => {
        const command = i === 0 ? 'M' : 'L';
        return `${command}${(xs[i] ?? 0).toFixed(1)},${y(point[key]).toFixed(1)}`;
      })
      .join(' ');

  const xTicks =
    points.length === 0
      ? []
      : Array.from({ length: 5 }, (_, i) => {
          const day = firstDay + (span * i) / 4;
          return { x: x(day), label: formatDate(isoFromDay(day)) };
        });
  const markers = markerDates
    .map((date) => ({ date, day: dayNumber(date) }))
    .filter((item) => points.length > 0 && item.day >= firstDay && item.day <= lastDay)
    .map((item) => ({ x: x(item.day), date: item.date }));

  return { x, y, path, xs, yScale, xTicks, markers };
}
