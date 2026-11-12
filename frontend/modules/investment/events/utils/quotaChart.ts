import { formatDate } from '@/shared/utils/format';

/**
 * A geometria do gráfico das cotas (pura): amostragem, escalas e o caminho de cada linha. É
 * desenho, não conta de negócio: as cotas vêm prontas da API.
 */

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

export interface Frame {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const MAX_DRAWN_POINTS = 400;
const DAY_MS = 86_400_000;

/** Dias desde 1970 de uma data ISO (sem fuso). */
export function dayNumber(iso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return 0;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / DAY_MS;
}

/** Data ISO de um número de dias desde 1970. */
export function isoFromDay(day: number): string {
  return new Date(Math.round(day) * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Reduz a série ao que cabe no desenho: mantém o primeiro, o último e os dias marcados, e
 * espaça o resto por igual. Série menor que o limite volta inteira. A ordem não muda.
 */
export function sampleSeries<T extends { data: string }>(
  points: T[],
  max: number,
  keepDates: string[]
): T[] {
  if (points.length <= max) return points;
  const keep = new Set(keepDates);
  const picked = new Set<number>([0, points.length - 1]);
  points.forEach((point, index) => {
    if (keep.has(point.data)) picked.add(index);
  });
  const budget = max - picked.size;
  if (budget > 0) {
    for (let step = 1; step <= budget; step += 1) {
      picked.add(Math.round((step * (points.length - 1)) / (budget + 1)));
    }
  }
  return [...picked]
    .sort((a, b) => a - b)
    .map((index) => points[index])
    .filter((point): point is T => point !== undefined);
}

/** Passo "redondo" (1, 2, 2,5, 5 × 10ⁿ) para cerca de `count` divisões. */
function niceStep(span: number, count: number): number {
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
}

export interface Scale {
  min: number;
  max: number;
  ticks: number[];
  /** Casas decimais que distinguem um tique do outro. */
  decimals: number;
}

/** Escala com limites e tiques redondos que cobrem [min, max]. */
export function niceScale(min: number, max: number, count = 4): Scale {
  const pad = min === max ? Math.max(Math.abs(min) * 0.05, 0.01) : 0;
  const low = min - pad;
  const high = max + pad;
  const step = niceStep(high - low, count);
  const scaleMin = Math.floor(low / step + 1e-9) * step;
  const scaleMax = Math.ceil(high / step - 1e-9) * step;
  const divisions = Math.max(1, Math.round((scaleMax - scaleMin) / step));
  const ticks = Array.from({ length: divisions + 1 }, (_, i) =>
    Number((scaleMin + i * step).toFixed(10))
  );
  const decimals = step >= 1 ? 0 : Math.min(8, Math.ceil(-Math.log10(step) - 1e-9));
  return { min: scaleMin, max: scaleMax, ticks, decimals };
}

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

/** O índice do ponto mais perto de uma posição horizontal; -1 sem pontos. */
export function nearestIndex(xs: number[], target: number): number {
  let best = -1;
  let bestDistance = Infinity;
  xs.forEach((value, index) => {
    const distance = Math.abs(value - target);
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}
