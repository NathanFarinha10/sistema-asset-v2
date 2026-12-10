'use client';

import { useId, useMemo, useState, type PointerEvent } from 'react';

import { nearestIndex, sampleSeries, seriesGeometry, type Frame } from '@/shared/utils/chartScale';
import { formatDate } from '@/shared/utils/format';

import { useChartFrame } from './useChartFrame';

/** O papel de cada cor: azul para a série principal, dourado como acento (DESIGN.md › Gráficos). */
export type TimeSeriesTone = 'primary' | 'gold';

const COLORS: Record<TimeSeriesTone, string> = {
  primary: 'var(--color-primary)',
  gold: 'var(--color-gold)',
};

export interface TimeSeriesPoint {
  data: string;
  value: number;
  /** Um segundo valor da mesma data, só para a dica (a cota junto do PL); não é desenhado. */
  extra?: number;
}

export interface TimeSeriesChartProps {
  /** A série em ordem crescente de data. */
  points: TimeSeriesPoint[];
  /** O que o gráfico mostra, para o leitor de tela ("PL de … a …"). */
  label: string;
  tone?: TimeSeriesTone;
  /** Área preenchida até a base, com a escala começando no zero (PL, volume). */
  area?: boolean;
  /** Rótulo dos tiques do eixo Y. */
  formatTick: (value: number, decimals: number) => string;
  /** Valor da dica, ao passar o cursor. */
  formatValue: (value: number) => string;
  /** Nome do valor na dica ("PL", "Cota patrimonial"). */
  valueLabel: string;
  /** Nome e formato do extra de cada ponto, mostrado na dica abaixo do valor. */
  extraLabel?: string;
  formatExtra?: (value: number) => string;
  /** Pontos desenhados no máximo; a série é amostrada, sempre com o primeiro e o último. */
  maxPoints?: number;
}

const BASE_FRAME: Frame = { width: 640, height: 260, left: 64, right: 16, top: 12, bottom: 32 };

/** O primeiro e o último rótulo do eixo X se alinham às bordas, para não sair do desenho. */
function anchorFor(index: number, total: number): 'start' | 'middle' | 'end' {
  if (index === 0) return 'start';
  return index === total - 1 ? 'end' : 'middle';
}

/**
 * Uma série no tempo, com eixo único, grade discreta e dica ao passar o cursor (data e valor).
 * Uma série só não tem legenda: o título do cartão a nomeia. Quando outra grandeza anda junto da
 * série (a cota com o PL), ela entra como extra e aparece só na dica, sem segundo eixo.
 */
export function TimeSeriesChart({
  points,
  label,
  tone = 'primary',
  area = false,
  formatTick,
  formatValue,
  valueLabel,
  extraLabel,
  formatExtra,
  maxPoints = 400,
}: TimeSeriesChartProps) {
  const gradientId = useId();
  const [hover, setHover] = useState<number | null>(null);
  const { ref, frame } = useChartFrame(BASE_FRAME);
  const drawn = useMemo(() => sampleSeries(points, maxPoints), [points, maxPoints]);
  const g = useMemo(() => seriesGeometry(drawn, frame, { fromZero: area }), [drawn, area, frame]);
  const innerW = frame.width - frame.left - frame.right;
  const at = hover === null ? null : (drawn[hover] ?? null);
  const color = COLORS[tone];

  const onMove = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const target = frame.left + ((event.clientX - box.left) / box.width) * innerW;
    const index = nearestIndex(g.xs, target);
    setHover(index < 0 ? null : index);
  };

  return (
    <div ref={ref} className="relative w-full">
      <svg
        width={frame.width}
        height={frame.height}
        viewBox={`0 0 ${frame.width} ${frame.height}`}
        className="block max-w-full"
        role="img"
        aria-label={label}
      >
        {area ? (
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.18} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
        ) : null}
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
            key={`${tick.label}-${index}`}
            x={tick.x}
            y={frame.height - 8}
            textAnchor={anchorFor(index, g.xTicks.length)}
            className="tnum fill-ink-mute text-caption"
          >
            {tick.label}
          </text>
        ))}
        {area ? <path d={g.area} fill={`url(#${gradientId})`} stroke="none" /> : null}
        <path d={g.line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
        {at && hover !== null ? (
          <g>
            <line
              x1={g.xs[hover]}
              x2={g.xs[hover]}
              y1={frame.top}
              y2={frame.height - frame.bottom}
              stroke="var(--color-ink-mute)"
              strokeWidth={1}
            />
            <circle
              cx={g.xs[hover]}
              cy={g.y(at.value)}
              r={4}
              fill={color}
              stroke="var(--color-canvas)"
              strokeWidth={2}
            />
          </g>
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
          <p className="tnum text-ink">{formatDate(at.data)}</p>
          <p className="tnum text-ink-secondary">
            {valueLabel}: {formatValue(at.value)}
          </p>
          {extraLabel && formatExtra && at.extra !== undefined ? (
            <p className="tnum text-ink-secondary">
              {extraLabel}: {formatExtra(at.extra)}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
