import { formatDate } from './format';

/**
 * A geometria comum dos gráficos de série no tempo (pura): datas como números, amostragem,
 * escala com tiques redondos e o ponto mais perto do cursor. É desenho, não conta de negócio:
 * os valores vêm prontos da API. Promovido de `investment/events` quando o Panorama do fundo
 * precisou dele pela segunda vez.
 */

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
  keepDates: string[] = []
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

export interface Frame {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface SeriesGeometry {
  y: (value: number) => number;
  /** Posição horizontal de cada ponto, na ordem dos pontos. */
  xs: number[];
  /** A linha; e a área até a base da escala. */
  line: string;
  area: string;
  yScale: Scale;
  xTicks: { x: number; label: string }[];
}

/**
 * Escalas e caminho de uma série no tempo (um valor por data). Com `fromZero`, a escala começa
 * no zero (o PL); sem ele, cobre só o intervalo dos valores (a cota).
 */
export function seriesGeometry(
  points: { data: string; value: number }[],
  frame: Frame,
  options: { fromZero?: boolean; xTickCount?: number } = {}
): SeriesGeometry {
  const days = points.map((point) => dayNumber(point.data));
  const firstDay = days[0] ?? 0;
  const lastDay = days[days.length - 1] ?? firstDay;
  const span = Math.max(lastDay - firstDay, 1);
  const values = points.map((point) => point.value);
  const low = values.length ? Math.min(...values) : 0;
  const high = values.length ? Math.max(...values) : 1;
  const yScale = niceScale(options.fromZero ? Math.min(0, low) : low, high);
  const innerW = frame.width - frame.left - frame.right;
  const innerH = frame.height - frame.top - frame.bottom;
  const x = (day: number) => frame.left + ((day - firstDay) / span) * innerW;
  const y = (value: number) =>
    frame.top + (1 - (value - yScale.min) / (yScale.max - yScale.min || 1)) * innerH;

  const xs = days.map(x);
  const line = points
    .map(
      (point, i) => `${i === 0 ? 'M' : 'L'}${(xs[i] ?? 0).toFixed(1)},${y(point.value).toFixed(1)}`
    )
    .join(' ');
  const base = y(yScale.min).toFixed(1);
  const area =
    points.length === 0
      ? ''
      : `${line} L${(xs[xs.length - 1] ?? 0).toFixed(1)},${base} L${(xs[0] ?? 0).toFixed(1)},${base} Z`;

  const tickCount = options.xTickCount ?? 5;
  const xTicks =
    points.length === 0
      ? []
      : Array.from({ length: tickCount }, (_, i) => {
          const day = firstDay + (span * i) / (tickCount - 1);
          return { x: x(day), label: formatDate(isoFromDay(day)) };
        });

  return { y, xs, line, area, yScale, xTicks };
}
