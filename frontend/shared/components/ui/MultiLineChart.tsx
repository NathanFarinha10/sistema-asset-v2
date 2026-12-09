'use client';

import { useMemo, useState, type PointerEvent } from 'react';

import {
  isoFromDay,
  multiSeriesGeometry,
  nearestWithin,
  sampleSeries,
  valueAtDay,
  type Frame,
} from '@/shared/utils/chartScale';
import { formatDate } from '@/shared/utils/format';

import { useChartFrame } from './useChartFrame';

/**
 * A ordem das séries segue o DESIGN.md › Gráficos: azul institucional, dourado, azul suave. A
 * projeção usa o mesmo tom da série realizada, tracejada.
 */
export type LineTone = 'primary' | 'gold' | 'soft';

const COLORS: Record<LineTone, string> = {
  primary: 'var(--color-primary)',
  gold: 'var(--color-gold)',
  soft: 'var(--color-primary-soft)',
};

export interface LineSeries {
  key: string;
  /** O nome na legenda e na dica. */
  label: string;
  tone: LineTone;
  /** A série em ordem crescente de data. */
  points: { data: string; value: number }[];
  /** Nível em degraus (a Selic meta). */
  step?: boolean;
  /** Projeção: tracejada, com um ponto em cada data (o Focus de fim de ano). */
  projection?: boolean;
  /**
   * Quantos dias depois do último ponto o valor ainda vale na dica. Padrão: 4 (fim de semana e
   * feriado numa série diária) ou 31 (o mês seguinte, numa série mensal). Uma série mensal num
   * gráfico diário define o seu.
   */
  reachDays?: number;
}

export interface MultiLineChartProps {
  series: LineSeries[];
  /** O que o gráfico mostra, para o leitor de tela. */
  label: string;
  /** Rótulo dos tiques do eixo Y. */
  formatTick: (value: number, decimals: number) => string;
  /** Valor da dica. */
  formatValue: (value: number) => string;
  /** A série é mensal: o eixo X e a dica mostram mês e ano, e o valor vale o mês inteiro. */
  monthly?: boolean;
  /** Pontos desenhados no máximo por série; a série é amostrada, sempre com o primeiro e o último. */
  maxPoints?: number;
}

const BASE_FRAME: Frame = { width: 640, height: 260, left: 56, right: 16, top: 12, bottom: 32 };
/** A projeção aparece na dica quando o cursor está a até este tanto de dias do ponto. */
const PROJECTION_REACH_DAYS = 60;
/** O valor mensal vale até este tanto de dias depois da data do mês (o mês seguinte). */
const MONTH_REACH_DAYS = 31;
/** O valor diário vale até este tanto de dias depois do último ponto (fim de semana, feriado). */
const DAILY_REACH_DAYS = 4;

const monthYear = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function anchorFor(index: number, total: number): 'start' | 'middle' | 'end' {
  if (index === 0) return 'start';
  return index === total - 1 ? 'end' : 'middle';
}

/**
 * Várias séries no mesmo eixo do tempo: linha, degrau ou projeção tracejada, com legenda no alto,
 * grade discreta e dica com o valor de cada série na data sob o cursor. A tela não calcula nada: os
 * pontos vêm prontos.
 */
export function MultiLineChart({
  series,
  label,
  formatTick,
  formatValue,
  monthly = false,
  maxPoints = 300,
}: MultiLineChartProps) {
  const [hoverDay, setHoverDay] = useState<number | null>(null);
  const { ref, frame } = useChartFrame(BASE_FRAME);
  const drawn = useMemo(
    () =>
      series.map((s) => ({
        ...s,
        points: s.projection || s.step ? s.points : sampleSeries(s.points, maxPoints),
      })),
    [series, maxPoints]
  );
  const g = useMemo(
    () =>
      multiSeriesGeometry(
        drawn.map((s) => ({ points: s.points, step: s.step })),
        frame
      ),
    [drawn, frame]
  );
  const innerW = frame.width - frame.left - frame.right;
  const dateLabel = monthly ? monthYear : formatDate;

  const onMove = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const ratio = (event.clientX - box.left) / box.width;
    setHoverDay(g.firstDay + Math.max(0, Math.min(1, ratio)) * (g.lastDay - g.firstDay));
  };

  const readings =
    hoverDay === null
      ? []
      : drawn.flatMap((s) => {
          const hit = s.projection
            ? nearestWithin(s.points, hoverDay, PROJECTION_REACH_DAYS)
            : valueAtDay(
                s.points,
                hoverDay,
                s.reachDays ?? (monthly ? MONTH_REACH_DAYS : DAILY_REACH_DAYS)
              );
          return hit ? [{ series: s, point: hit }] : [];
        });
  const hoverX = hoverDay === null ? null : g.x(isoFromDay(hoverDay));

  if (g.xTicks.length === 0) {
    return <p className="text-body-md text-ink-mute">Sem pontos guardados neste período.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-secondary"
        aria-label="Legenda"
      >
        {drawn.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <svg width="22" height="6" aria-hidden="true">
              <line
                x1="0"
                x2="22"
                y1="3"
                y2="3"
                stroke={COLORS[s.tone]}
                strokeWidth="2"
                strokeDasharray={s.projection ? '4 3' : undefined}
              />
            </svg>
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
          {drawn.map((s, index) => (
            <g key={s.key}>
              <path
                d={g.paths[index]}
                fill="none"
                stroke={COLORS[s.tone]}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeDasharray={s.projection ? '5 4' : undefined}
              />
              {s.projection
                ? (g.dots[index] ?? []).map((dot) => (
                    <circle
                      key={`${dot.x}-${dot.y}`}
                      cx={dot.x}
                      cy={dot.y}
                      r={3.5}
                      fill="var(--color-canvas)"
                      stroke={COLORS[s.tone]}
                      strokeWidth={2}
                    />
                  ))
                : null}
            </g>
          ))}
          {hoverX !== null && readings.length > 0 ? (
            <g>
              <line
                x1={hoverX}
                x2={hoverX}
                y1={frame.top}
                y2={frame.height - frame.bottom}
                stroke="var(--color-ink-mute)"
                strokeWidth={1}
              />
              {readings.map((r) => (
                <circle
                  key={r.series.key}
                  cx={g.x(r.point.data)}
                  cy={g.y(r.point.value)}
                  r={4}
                  fill={COLORS[r.series.tone]}
                  stroke="var(--color-canvas)"
                  strokeWidth={2}
                />
              ))}
            </g>
          ) : null}
          <rect
            x={frame.left}
            y={frame.top}
            width={innerW}
            height={frame.height - frame.top - frame.bottom}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHoverDay(null)}
          />
        </svg>
        {hoverDay !== null && readings.length > 0 ? (
          <div
            role="status"
            className="pointer-events-none absolute top-2 left-16 rounded-lg border border-hairline bg-canvas px-3 py-2 text-caption shadow-level-1"
          >
            <p className="tnum text-ink">{dateLabel(isoFromDay(hoverDay))}</p>
            {readings.map((r) => (
              <p key={r.series.key} className="tnum text-ink-secondary">
                {r.series.label}: {formatValue(r.point.value)}
                {r.series.projection ? ` (${dateLabel(r.point.data)})` : ''}
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
