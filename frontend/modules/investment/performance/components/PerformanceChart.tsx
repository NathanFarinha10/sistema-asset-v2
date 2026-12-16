'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { formatDate, formatNumber, formatPercent } from '@/shared/utils/format';

import type { SeriesPoint } from '../schemas/performance.schemas';
import { buildChartPoints, comparableStart, type ChartMode } from '../utils/performance';
import {
  CHART_SERIES,
  MAX_DRAWN_POINTS,
  chartGeometry,
  nearestIndex,
  sampleSeries,
  type ChartKey,
  type Frame,
} from '../utils/performanceChart';

/** Duas séries comparadas: azul e dourado (DESIGN.md › Gráficos). */
const COLORS: Record<ChartKey, string> = {
  fundo: 'var(--color-primary)',
  benchmark: 'var(--color-gold)',
};
/** A moldura acompanha a largura real do quadro, para o texto sair no tamanho certo. */
const FRAME_BASE = { height: 300, left: 52, right: 12, top: 12, bottom: 28 };
const FALLBACK_WIDTH = 720;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(FALLBACK_WIDTH);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const read = () => setWidth(Math.max(320, Math.round(node.clientWidth)));
    read();
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

function anchorFor(index: number, total: number): 'start' | 'middle' | 'end' {
  if (index === 0) return 'start';
  return index === total - 1 ? 'end' : 'middle';
}

export interface PerformanceChartProps {
  /** A série inteira da subclasse, em ordem crescente de data. */
  points: SeriesPoint[];
  benchmarkName: string | null;
}

/** Retorno acumulado da subclasse contra o do benchmark, num eixo só. */
export function PerformanceChart({ points, benchmarkName }: PerformanceChartProps) {
  const { ref, width } = useWidth();
  const FRAME: Frame = useMemo(() => ({ ...FRAME_BASE, width }), [width]);
  const start = comparableStart(points);
  const [mode, setMode] = useState<ChartMode>(start > 0 ? 'trecho' : 'inteira');
  const [hover, setHover] = useState<number | null>(null);
  const drawn = useMemo(
    () => sampleSeries(buildChartPoints(points, mode), MAX_DRAWN_POINTS),
    [points, mode]
  );
  const g = useMemo(() => chartGeometry(drawn, FRAME), [drawn, FRAME]);
  const innerW = FRAME.width - FRAME.left - FRAME.right;
  const at = hover === null ? null : (drawn[hover] ?? null);
  const labels: Record<ChartKey, string> = {
    fundo: 'Subclasse',
    benchmark: benchmarkName ?? 'Benchmark',
  };

  const onMove = (event: React.PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const target = FRAME.left + ((event.clientX - box.left) / box.width) * innerW;
    const index = nearestIndex(g.xs, target);
    setHover(index < 0 ? null : index);
  };

  const first = drawn[0];
  const last = drawn[drawn.length - 1];
  const period = first && last ? `, de ${formatDate(first.data)} a ${formatDate(last.data)}` : '';
  const description = `Retorno acumulado da subclasse e de ${labels.benchmark}${period}`;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ul className="flex flex-wrap gap-4 text-caption text-ink-secondary" aria-label="Legenda">
          {CHART_SERIES.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-0.5 w-5"
                style={{ background: COLORS[s.key] }}
              />
              {labels[s.key]}
            </li>
          ))}
        </ul>
        {start >= 0 ? (
          <div role="group" aria-label="Trecho do gráfico" className="flex gap-1">
            <Button
              size="sm"
              variant={mode === 'trecho' ? 'secondary' : 'ghost'}
              aria-pressed={mode === 'trecho'}
              onClick={() => setMode('trecho')}
            >
              Trecho comparável
            </Button>
            <Button
              size="sm"
              variant={mode === 'inteira' ? 'secondary' : 'ghost'}
              aria-pressed={mode === 'inteira'}
              onClick={() => setMode('inteira')}
            >
              Série inteira
            </Button>
          </div>
        ) : null}
      </div>

      <div ref={ref} className="relative">
        <svg
          viewBox={`0 0 ${FRAME.width} ${FRAME.height}`}
          width={FRAME.width}
          height={FRAME.height}
          className="block max-w-full"
          role="img"
          aria-label={description}
        >
          {g.yScale.ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={FRAME.left}
                x2={FRAME.width - FRAME.right}
                y1={g.y(tick / 100)}
                y2={g.y(tick / 100)}
                stroke="var(--color-hairline)"
                strokeWidth={1}
              />
              <text
                x={FRAME.left - 6}
                y={g.y(tick / 100) + 4}
                textAnchor="end"
                className="tnum fill-ink-mute text-caption"
              >
                {`${formatNumber(tick, g.yScale.decimals)}%`}
              </text>
            </g>
          ))}
          {g.xTicks.map((tick, index) => (
            <text
              key={`${tick.label}-${index}`}
              x={tick.x}
              y={FRAME.height - 8}
              textAnchor={anchorFor(index, g.xTicks.length)}
              className="tnum fill-ink-mute text-caption"
            >
              {tick.label}
            </text>
          ))}
          {CHART_SERIES.map((s) => (
            <path
              key={s.key}
              d={g.path(s.key)}
              fill="none"
              stroke={COLORS[s.key]}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          ))}
          {at && hover !== null ? (
            <g>
              <line
                x1={g.xs[hover]}
                x2={g.xs[hover]}
                y1={FRAME.top}
                y2={FRAME.height - FRAME.bottom}
                stroke="var(--color-ink-mute)"
                strokeWidth={1}
              />
              {CHART_SERIES.map((s) => {
                const value = at[s.key];
                return value === null ? null : (
                  <circle
                    key={s.key}
                    cx={g.xs[hover]}
                    cy={g.y(value)}
                    r={4}
                    fill={COLORS[s.key]}
                    stroke="var(--color-canvas)"
                    strokeWidth={2}
                  />
                );
              })}
            </g>
          ) : null}
          <rect
            x={FRAME.left}
            y={FRAME.top}
            width={innerW}
            height={FRAME.height - FRAME.top - FRAME.bottom}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {at ? (
          <div
            role="status"
            className="pointer-events-none absolute top-2 left-14 rounded-lg border border-hairline bg-canvas px-3 py-2 text-caption shadow-level-1"
          >
            <p className="tnum text-ink">{formatDate(at.data)}</p>
            <p className="tnum text-ink-secondary">
              {labels.fundo}: {formatPercent(at.fundo, 2, true)}
            </p>
            <p className="tnum text-ink-secondary">
              {labels.benchmark}: {formatPercent(at.benchmark, 2, true)}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
