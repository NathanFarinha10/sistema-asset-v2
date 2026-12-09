'use client';

import { useMemo, useState, type PointerEvent } from 'react';

import { nearestIndex, stackedGeometry, type Frame } from '@/shared/utils/chartScale';
import { formatDate } from '@/shared/utils/format';

import { CHART_COLORS, toneAt } from './chartTones';
import { useChartFrame } from './useChartFrame';

export interface StackedAreaSeries {
  key: string;
  /** O nome na legenda e na dica. */
  label: string;
}

export interface StackedAreaPoint {
  data: string;
  /** O valor de cada série (pela chave) na data; a ausente vale zero. */
  values: Record<string, number>;
}

export interface StackedAreaChartProps {
  /** As séries, da camada de baixo para a de cima; a cor segue a ordem fixa dos gráficos. */
  series: StackedAreaSeries[];
  /** Os pontos em ordem crescente de data. */
  points: StackedAreaPoint[];
  /** O que o gráfico mostra, para o leitor de tela. */
  label: string;
  formatTick: (value: number, decimals: number) => string;
  formatValue: (value: number) => string;
  /** A série é mensal: o eixo X e a dica mostram mês e ano. */
  monthly?: boolean;
  /** Mostrar o total na dica (a composição soma o AUM; a exposição, não). */
  showTotal?: boolean;
  totalLabel?: string;
}

const BASE_FRAME: Frame = { width: 640, height: 260, left: 64, right: 16, top: 12, bottom: 32 };

const monthYear = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function anchorFor(index: number, total: number): 'start' | 'middle' | 'end' {
  if (index === 0) return 'start';
  return index === total - 1 ? 'end' : 'middle';
}

/**
 * Área empilhada no tempo: cada camada é uma série (gestora, classe de ativo), com legenda no
 * alto, grade discreta e dica com o valor de cada série na data sob o cursor. Os pontos vêm
 * prontos da API; a tela só desenha.
 */
export function StackedAreaChart({
  series,
  points,
  label,
  formatTick,
  formatValue,
  monthly = false,
  showTotal = false,
  totalLabel = 'Total',
}: StackedAreaChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const { ref, frame } = useChartFrame(BASE_FRAME);
  const g = useMemo(
    () =>
      stackedGeometry(
        points.map((point) => ({
          data: point.data,
          values: series.map((s) => point.values[s.key] ?? 0),
        })),
        frame
      ),
    [points, series, frame]
  );
  const innerW = frame.width - frame.left - frame.right;
  const dateLabel = monthly ? monthYear : formatDate;
  const at = hover === null ? null : (points[hover] ?? null);

  if (points.length === 0) {
    return <p className="text-body-md text-ink-mute">Sem pontos guardados neste período.</p>;
  }

  const onMove = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const target = frame.left + ((event.clientX - box.left) / box.width) * innerW;
    const index = nearestIndex(g.xs, target);
    setHover(index < 0 ? null : index);
  };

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
                stroke="var(--color-hairline)"
                strokeWidth={1}
                strokeDasharray={tick === g.yScale.min ? undefined : '3 4'}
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
          {g.xTicks.map((tick, index) => (
            <text
              key={`${tick.iso}-${index}`}
              x={tick.x}
              y={frame.height - 8}
              textAnchor={anchorFor(index, g.xTicks.length)}
              className="tnum fill-ink-mute text-caption"
            >
              {dateLabel(tick.iso)}
            </text>
          ))}
          {g.layers.map((path, index) => (
            <path
              key={series[index]?.key ?? index}
              d={path}
              fill={CHART_COLORS[toneAt(index)]}
              fillOpacity={0.85}
              stroke="var(--color-canvas)"
              strokeWidth={1}
              strokeLinejoin="round"
            />
          ))}
          {at && hover !== null ? (
            <line
              x1={g.xs[hover]}
              x2={g.xs[hover]}
              y1={frame.top}
              y2={frame.height - frame.bottom}
              stroke="var(--color-ink-mute)"
              strokeWidth={1}
            />
          ) : null}
          <rect
            x={frame.left}
            y={frame.top}
            width={innerW}
            height={frame.height - frame.top - frame.bottom}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {at ? (
          <div
            role="status"
            className="pointer-events-none absolute top-2 left-20 rounded-lg border border-hairline bg-canvas px-3 py-2 text-caption shadow-level-1"
          >
            <p className="tnum text-ink">{dateLabel(at.data)}</p>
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
            {showTotal ? (
              <p className="tnum border-t border-hairline pt-1 text-ink">
                {totalLabel}: {formatValue(Object.values(at.values).reduce((a, b) => a + b, 0))}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
