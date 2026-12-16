import { formatDate } from '@/shared/utils/format';

/**
 * A geometria do gráfico de retorno acumulado (pura): amostragem, escalas e caminhos. É
 * desenho, não conta de negócio: os acumulados vêm prontos da API.
 */

export const CHART_SERIES = [
  { key: 'fundo', label: 'Subclasse' },
  { key: 'benchmark', label: 'Benchmark' },
] as const;
export type ChartKey = (typeof CHART_SERIES)[number]['key'];

export interface ChartPoint {
  data: string;
  /** Retorno acumulado da subclasse, em fração. */
  fundo: number;
  /** Retorno acumulado do benchmark, em fração; nulo fora do trecho em que a série existe. */
  benchmark: number | null;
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
 * Reduz a série ao que cabe no desenho: mantém o primeiro e o último ponto e espaça o resto
 * por igual. Série menor que o limite volta inteira. A ordem não muda.
 */
export function sampleSeries<T>(points: T[], max: number): T[] {
  if (points.length <= max) return points;
  const picked = new Set<number>([0, points.length - 1]);
  const budget = max - picked.size;
  for (let step = 1; step <= budget; step += 1) {
    picked.add(Math.round((step * (points.length - 1)) / (budget + 1)));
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
  /** Posição vertical de um retorno em fração (0,05 = 5%). */
  y: (fraction: number) => number;
  path: (key: ChartKey) => string;
  /** Posição horizontal de cada ponto, na ordem de `points`. */
  xs: number[];
  /** Escala em pontos percentuais (5 = 5%). */
  yScale: Scale;
  xTicks: { x: number; label: string }[];
}

/** Escalas e caminhos do gráfico. O eixo X é o tempo; o Y é único e sempre inclui o zero. */
export function chartGeometry(points: ChartPoint[], frame: Frame): ChartGeometry {
  const days = points.map((point) => dayNumber(point.data));
  const firstDay = days[0] ?? 0;
  const lastDay = days[days.length - 1] ?? firstDay;
  const span = Math.max(lastDay - firstDay, 1);
  const values = points.flatMap((point) =>
    point.benchmark === null ? [point.fundo * 100] : [point.fundo * 100, point.benchmark * 100]
  );
  const yScale = niceScale(Math.min(0, ...values), Math.max(0, ...values));
  const innerW = frame.width - frame.left - frame.right;
  const innerH = frame.height - frame.top - frame.bottom;
  const x = (day: number) => frame.left + ((day - firstDay) / span) * innerW;
  const y = (fraction: number) =>
    frame.top + (1 - (fraction * 100 - yScale.min) / (yScale.max - yScale.min || 1)) * innerH;

  const xs = days.map(x);
  const path = (key: ChartKey) => {
    const parts: string[] = [];
    let drawing = false;
    points.forEach((point, i) => {
      const value = point[key];
      if (value === null) {
        drawing = false;
        return;
      }
      parts.push(`${drawing ? 'L' : 'M'}${(xs[i] ?? 0).toFixed(1)},${y(value).toFixed(1)}`);
      drawing = true;
    });
    return parts.join(' ');
  };

  const xTicks =
    points.length === 0
      ? []
      : Array.from({ length: 5 }, (_, i) => {
          const day = firstDay + (span * i) / 4;
          return { x: x(day), label: formatDate(isoFromDay(day)) };
        });

  return { y, path, xs, yScale, xTicks };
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
