'use client';

import { useId, useMemo, useState, type PointerEvent } from 'react';

import { nearestIndex, sampleSeries, seriesGeometry, type Frame } from '@/shared/utils/chartScale';
import { formatDate } from '@/shared/utils/format';

import { useChartFrame } from './useChartFrame';

export interface DualAxisPoint {
  data: string;
  /** A série da esquerda (área, escala a partir do zero): o PL, o volume. */
  left: number;
  /** A série da direita (linha): a cota, o preço. */
  right: number;
}

export interface DualAxisSide {
  /** O nome na legenda e na dica. */
  label: string;
  formatTick: (value: number, decimals: number) => string;
  formatValue: (value: number) => string;
}

export interface DualAxisChartProps {
  /** Os pontos em ordem crescente de data, com as duas séries nas mesmas datas. */
  points: DualAxisPoint[];
  /** O que o gráfico mostra, para o leitor de tela. */
  label: string;
  left: DualAxisSide;
  right: DualAxisSide;
  /** Pontos desenhados no máximo; a série é amostrada, sempre com o primeiro e o último. */
  maxPoints?: number;
}

const BASE_FRAME: Frame = { width: 640, height: 260, left: 64, right: 64, top: 12, bottom: 32 };

function anchorFor(index: number, total: number): 'start' | 'middle' | 'end' {
  if (index === 0) return 'start';
  return index === total - 1 ? 'end' : 'middle';
}

/**
 * Duas séries do mesmo tempo, cada uma no seu eixo: a da esquerda em área azul (escala do zero) e
 * a da direita em linha dourada (DESIGN.md › Gráficos: duas séries comparadas são azul e dourado).
 * Ao passar o cursor numa data, a dica mostra as duas. Os valores vêm prontos da API.
 */
export function DualAxisChart({ points, label, left, right, maxPoints = 400 }: DualAxisChartProps) {
  const gradientId = useId();
  const [hover, setHover] = useState<number | null>(null);
  const { ref, frame } = useChartFrame(BASE_FRAME);
  const drawn = useMemo(() => sampleSeries(points, maxPoints), [points, maxPoints]);
  const a = useMemo(
    () =>
      seriesGeometry(
        drawn.map((p) => ({ data: p.data, value: p.left })),
        frame,
        { fromZero: true }
      ),
    [drawn, frame]
  );
  const b = useMemo(
    () =>
      seriesGeometry(
        drawn.map((p) => ({ data: p.data, value: p.right })),
        frame
      ),
    [drawn, frame]
  );
  const innerW = frame.width - frame.left - frame.right;
  const at = hover === null ? null : (drawn[hover] ?? null);

  const onMove = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const target = frame.left + ((event.clientX - box.left) / box.width) * innerW;
    const index = nearestIndex(a.xs, target);
    setHover(index < 0 ? null : index);
  };

  return (
    <div className="flex flex-col gap-3">
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-secondary"
        aria-label="Legenda"
      >
        <li className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-sm"
            style={{ backgroundColor: 'var(--color-primary)' }}
          />
          {left.label} (eixo da esquerda)
        </li>
        <li className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-sm"
            style={{ backgroundColor: 'var(--color-gold)' }}
          />
          {right.label} (eixo da direita)
        </li>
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
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.18} />
              <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          {a.yScale.ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={frame.left}
                x2={frame.width - frame.right}
                y1={a.y(tick)}
                y2={a.y(tick)}
                stroke="var(--color-hairline)"
                strokeWidth={1}
                strokeDasharray={tick === a.yScale.min ? undefined : '3 4'}
              />
              <text
                x={frame.left - 8}
                y={a.y(tick) + 4}
                textAnchor="end"
                className="tnum fill-ink-mute text-caption"
              >
                {left.formatTick(tick, a.yScale.decimals)}
              </text>
            </g>
          ))}
          {b.yScale.ticks.map((tick) => (
            <text
              key={tick}
              x={frame.width - frame.right + 8}
              y={b.y(tick) + 4}
              textAnchor="start"
              className="tnum fill-ink-mute text-caption"
            >
              {right.formatTick(tick, b.yScale.decimals)}
            </text>
          ))}
          {a.xTicks.map((tick, index) => (
            <text
              key={`${tick.label}-${index}`}
              x={tick.x}
              y={frame.height - 8}
              textAnchor={anchorFor(index, a.xTicks.length)}
              className="tnum fill-ink-mute text-caption"
            >
              {tick.label}
            </text>
          ))}
          <path d={a.area} fill={`url(#${gradientId})`} stroke="none" />
          <path
            d={a.line}
            fill="none"
            stroke="var(--color-primary)"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <path
            d={b.line}
            fill="none"
            stroke="var(--color-gold)"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {at && hover !== null ? (
            <g>
              <line
                x1={a.xs[hover]}
                x2={a.xs[hover]}
                y1={frame.top}
                y2={frame.height - frame.bottom}
                stroke="var(--color-ink-mute)"
                strokeWidth={1}
              />
              <circle
                cx={a.xs[hover]}
                cy={a.y(at.left)}
                r={4}
                fill="var(--color-primary)"
                stroke="var(--color-canvas)"
                strokeWidth={2}
              />
              <circle
                cx={b.xs[hover]}
                cy={b.y(at.right)}
                r={4}
                fill="var(--color-gold)"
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
            <p className="tnum flex items-center gap-2 text-ink-secondary">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 rounded-sm"
                style={{ backgroundColor: 'var(--color-primary)' }}
              />
              {left.label}: {left.formatValue(at.left)}
            </p>
            <p className="tnum flex items-center gap-2 text-ink-secondary">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 rounded-sm"
                style={{ backgroundColor: 'var(--color-gold)' }}
              />
              {right.label}: {right.formatValue(at.right)}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
