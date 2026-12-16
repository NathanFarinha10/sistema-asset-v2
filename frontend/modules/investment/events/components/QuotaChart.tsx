'use client';

import { useMemo, useState } from 'react';

import { useChartFrame } from '@/shared/components/ui/useChartFrame';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { SeriesPoint } from '../schemas/events.schemas';
import { formatPrecise } from '../utils/events';
import {
  CHART_SERIES,
  MAX_DRAWN_POINTS,
  chartGeometry,
  nearestIndex,
  sampleSeries,
  type Frame,
} from '../utils/quotaChart';

/** Duas séries comparadas: azul e dourado (DESIGN.md › Gráficos). */
const COLORS = { cota: 'var(--color-primary)', cota_ajustada: 'var(--color-gold)' } as const;
const BASE_FRAME: Frame = { width: 720, height: 300, left: 64, right: 16, top: 12, bottom: 36 };

/** O primeiro e o último rótulo do eixo X se alinham às bordas, para não sair do desenho. */
function anchorFor(index: number, total: number): 'start' | 'middle' | 'end' {
  if (index === 0) return 'start';
  return index === total - 1 ? 'end' : 'middle';
}

export interface QuotaChartProps {
  /** A série inteira da subclasse, em ordem crescente de data. */
  series: SeriesPoint[];
  /** Dias da série em que um evento entrou no ajuste. */
  eventDates: string[];
}

/**
 * A cota do arquivo e a cota ajustada por eventos, num eixo só. A série é amostrada para o
 * desenho (sempre com o primeiro, o último e os dias de evento); a tabela traz os dados.
 */
export function QuotaChart({ series, eventDates }: QuotaChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const { ref, frame: FRAME } = useChartFrame(BASE_FRAME);
  const drawn = useMemo(
    () => sampleSeries(series, MAX_DRAWN_POINTS, eventDates),
    [series, eventDates]
  );
  const g = useMemo(() => chartGeometry(drawn, FRAME, eventDates), [drawn, FRAME, eventDates]);
  const innerW = FRAME.width - FRAME.left - FRAME.right;
  const at = hover === null ? null : (drawn[hover] ?? null);

  const onMove = (event: React.PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const target = FRAME.left + ((event.clientX - box.left) / box.width) * innerW;
    const index = nearestIndex(g.xs, target);
    setHover(index < 0 ? null : index);
  };

  const first = series[0];
  const last = series[series.length - 1];
  const period = first && last ? `, de ${formatDate(first.data)} a ${formatDate(last.data)}` : '';
  const description = `Cota do arquivo e cota ajustada${period}, com ${g.markers.length} dias de evento marcados`;

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-wrap gap-4 text-caption text-ink-secondary" aria-label="Legenda">
        {CHART_SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block h-0.5 w-5"
              style={{ background: COLORS[s.key] }}
            />
            {s.label}
          </li>
        ))}
        {g.markers.length > 0 ? (
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-2 w-0.5 bg-ink-secondary" />
            Dia de evento
          </li>
        ) : null}
      </ul>

      <div className="relative" ref={ref}>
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
                y1={g.y(tick)}
                y2={g.y(tick)}
                stroke="var(--color-hairline)"
                strokeWidth={1}
              />
              <text
                x={FRAME.left - 6}
                y={g.y(tick) + 4}
                textAnchor="end"
                className="tnum fill-ink-mute text-caption"
              >
                {formatNumber(tick, g.yScale.decimals)}
              </text>
            </g>
          ))}
          {g.xTicks.map((tick, index) => (
            <text
              key={`${tick.label}-${index}`}
              x={tick.x}
              y={FRAME.height - 10}
              textAnchor={anchorFor(index, g.xTicks.length)}
              className="tnum fill-ink-mute text-caption"
            >
              {tick.label}
            </text>
          ))}
          {g.markers.map((marker) => (
            <line
              key={marker.date}
              x1={marker.x}
              x2={marker.x}
              y1={FRAME.height - FRAME.bottom}
              y2={FRAME.height - FRAME.bottom - 7}
              stroke="var(--color-ink-secondary)"
              strokeWidth={2}
            >
              <title>{`Evento em ${formatDate(marker.date)}`}</title>
            </line>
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
              {CHART_SERIES.map((s) => (
                <circle
                  key={s.key}
                  cx={g.xs[hover]}
                  cy={g.y(at[s.key])}
                  r={4}
                  fill={COLORS[s.key]}
                  stroke="var(--color-canvas)"
                  strokeWidth={2}
                />
              ))}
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
            className="pointer-events-none absolute top-2 left-16 rounded-lg border border-hairline bg-canvas px-3 py-2 text-caption shadow-level-1"
          >
            <p className="tnum text-ink">{formatDate(at.data)}</p>
            <p className="tnum text-ink-secondary">Cota do arquivo: {formatPrecise(at.cota)}</p>
            <p className="tnum text-ink-secondary">
              Cota ajustada: {formatPrecise(at.cota_ajustada)}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
