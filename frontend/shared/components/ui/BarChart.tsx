'use client';

import { useMemo, useState } from 'react';

import { barGeometry, type Frame } from '@/shared/utils/chartScale';

import { CHART_COLORS, toneAt } from './chartTones';
import { useChartFrame } from './useChartFrame';

export interface BarSeries {
  key: string;
  /** O nome na legenda e na dica. */
  label: string;
}

export interface BarGroup {
  /** O rótulo do eixo X (o mês). */
  label: string;
  /** O valor de cada série (pela chave): positivo sobe do zero, negativo desce. */
  values: Record<string, number>;
}

export interface BarChartProps {
  series: BarSeries[];
  groups: BarGroup[];
  /** O que o gráfico mostra, para o leitor de tela. */
  label: string;
  formatTick: (value: number, decimals: number) => string;
  formatValue: (value: number) => string;
  /** Mostrar o saldo (a soma das séries) na dica; a captação líquida é entradas menos saídas. */
  netLabel?: string;
}

const BASE_FRAME: Frame = { width: 640, height: 260, left: 64, right: 16, top: 12, bottom: 32 };

/**
 * Barras por período, empilhadas e de dois sentidos: o positivo sobe do zero e o negativo desce
 * (entradas e saídas de captação). Legenda no alto, grade discreta e dica com cada série e o
 * saldo. Os valores vêm prontos da API.
 */
export function BarChart({
  series,
  groups,
  label,
  formatTick,
  formatValue,
  netLabel,
}: BarChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const { ref, frame } = useChartFrame(BASE_FRAME);
  const g = useMemo(
    () =>
      barGeometry(
        groups.map((group) => ({ values: series.map((s) => group.values[s.key] ?? 0) })),
        frame
      ),
    [groups, series, frame]
  );
  const at = hover === null ? null : (groups[hover] ?? null);

  if (groups.length === 0) {
    return <p className="text-body-md text-ink-mute">Sem pontos guardados neste período.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-secondary"
        aria-label="Legenda"
      >
        {series.map((s, index) => (
          <li key={s.key} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: CHART_COLORS[toneAt(index)] }}
            />
            {s.label}
          </li>
        ))}
      </ul>
      <div ref={ref} className="relative w-full">
        <svg
          width={frame.width}
          height={frame.height}
          viewBox={`0 0 ${frame.width} ${frame.height}`}
          className="block max-w-full"
          role="img"
          aria-label={label}
        >
          {g.yScale.ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={frame.left}
                x2={frame.width - frame.right}
                y1={g.y(tick)}
                y2={g.y(tick)}
                stroke={tick === 0 ? 'var(--color-ink-mute)' : 'var(--color-hairline)'}
                strokeWidth={1}
                strokeDasharray={tick === 0 ? undefined : '3 4'}
              />
              <text
                x={frame.left - 8}
                y={g.y(tick) + 4}
                textAnchor="end"
                className="tnum fill-ink-mute text-caption"
              >
                {formatTick(tick, g.yScale.decimals)}
              </text>
            </g>
          ))}
          {groups.map((group, index) => (
            <text
              key={`${group.label}-${index}`}
              x={g.centers[index]}
              y={frame.height - 8}
              textAnchor="middle"
              className="tnum fill-ink-mute text-caption"
            >
              {group.label}
            </text>
          ))}
          {g.groups.map((segments, index) => (
            <g key={groups[index]?.label ?? index}>
              {hover === index ? (
                <rect
                  x={
                    (g.centers[index] ?? 0) -
                    (frame.width - frame.left - frame.right) / groups.length / 2
                  }
                  y={frame.top}
                  width={(frame.width - frame.left - frame.right) / groups.length}
                  height={frame.height - frame.top - frame.bottom}
                  fill="var(--color-primary-subdued)"
                  fillOpacity={0.5}
                />
              ) : null}
              {segments.map((segment) => (
                <rect
                  key={segment.series}
                  x={(g.centers[index] ?? 0) - g.barWidth / 2}
                  y={segment.top}
                  width={g.barWidth}
                  height={Math.max(0, segment.bottom - segment.top)}
                  fill={CHART_COLORS[toneAt(segment.series)]}
                />
              ))}
              <rect
                x={
                  (g.centers[index] ?? 0) -
                  (frame.width - frame.left - frame.right) / groups.length / 2
                }
                y={frame.top}
                width={(frame.width - frame.left - frame.right) / groups.length}
                height={frame.height - frame.top - frame.bottom}
                fill="transparent"
                onPointerEnter={() => setHover(index)}
                onPointerLeave={() => setHover(null)}
              />
            </g>
          ))}
        </svg>
        {at ? (
          <div
            role="status"
            className="pointer-events-none absolute top-2 left-20 rounded-lg border border-hairline bg-canvas px-3 py-2 text-caption shadow-level-1"
          >
            <p className="tnum text-ink">{at.label}</p>
            {series.map((s, index) => (
              <p key={s.key} className="tnum flex items-center gap-2 text-ink-secondary">
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 rounded-sm"
                  style={{ backgroundColor: CHART_COLORS[toneAt(index)] }}
                />
                {s.label}: {formatValue(at.values[s.key] ?? 0)}
              </p>
            ))}
            {netLabel ? (
              <p className="tnum border-t border-hairline pt-1 text-ink">
                {netLabel}: {formatValue(Object.values(at.values).reduce((a, b) => a + b, 0))}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
