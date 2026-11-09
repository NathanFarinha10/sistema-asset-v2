import type { Curve } from '../schemas/market.schemas';

/**
 * A geometria do gráfico da curva (pura): escalas, ticks e o caminho de cada linha. É desenho,
 * não conta de negócio: as taxas vêm prontas da API.
 */

export const CURVE_SERIES = [
  { key: 'prefixada', label: 'Prefixada' },
  { key: 'real', label: 'Real (IPCA +)' },
] as const;
export type CurveKey = (typeof CURVE_SERIES)[number]['key'];

export interface Frame {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const niceStep = (span: number) => {
  const raw = span / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
};

export function curveGeometry(curves: (Curve | null)[], horizonYears: number, frame: Frame) {
  const values = curves.flatMap((c) =>
    (c?.vertices ?? [])
      .filter((v) => v.anos <= horizonYears)
      .flatMap((v) => [v.prefixada, v.real].filter((x): x is number => x !== null))
  );
  const rawMin = values.length ? Math.min(...values) : 0;
  const rawMax = values.length ? Math.max(...values) : 1;
  const step = niceStep(Math.max(rawMax - rawMin, 0.5));
  const yMin = Math.floor(rawMin / step) * step;
  const yMax = Math.ceil(rawMax / step) * step;
  const innerW = frame.width - frame.left - frame.right;
  const innerH = frame.height - frame.top - frame.bottom;
  const x = (years: number) => frame.left + (years / horizonYears) * innerW;
  const y = (rate: number) => frame.top + (1 - (rate - yMin) / (yMax - yMin || 1)) * innerH;

  const path = (curve: Curve | null, key: CurveKey) => {
    const pts = (curve?.vertices ?? []).filter((v) => v.anos <= horizonYears && v[key] !== null);
    return pts
      .map(
        (v, i) => `${i === 0 ? 'M' : 'L'}${x(v.anos).toFixed(1)},${y(v[key] as number).toFixed(1)}`
      )
      .join(' ');
  };

  const yTicks: number[] = [];
  for (let t = yMin; t <= yMax + 1e-9; t += step) yTicks.push(Math.round(t * 1000) / 1000);
  const xStep = horizonYears <= 10 ? 1 : 5;
  const xTicks: number[] = [];
  for (let t = 0; t <= horizonYears; t += xStep) xTicks.push(t);

  return { x, y, path, yTicks, xTicks, yMin, yMax };
}

/** O vértice mais perto de um prazo (para o tooltip), dentro do horizonte. */
export function nearestVertex(curve: Curve | null, years: number, horizonYears: number) {
  const pts = (curve?.vertices ?? []).filter((v) => v.anos <= horizonYears);
  let best = pts[0] ?? null;
  for (const v of pts) if (best && Math.abs(v.anos - years) < Math.abs(best.anos - years)) best = v;
  return best;
}
