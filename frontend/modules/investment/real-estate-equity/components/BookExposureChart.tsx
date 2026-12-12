'use client';

import { useMemo, useState, type PointerEvent } from 'react';

import { useChartFrame } from '@/shared/components/ui/useChartFrame';
import { niceScale, type Frame } from '@/shared/utils/chartScale';
import { formatCurrency, formatNumber } from '@/shared/utils/format';

import type { Timeline } from '../schemas/equity.schemas';
import {
  activeAt,
  bookSpan,
  cycleBands,
  formatMonthName,
  formatQuarter,
  GANTT_LABELS,
  ganttOf,
  monthFromIndex,
  monthIndex,
  sortedByStart,
  type GanttKind,
  type CreditKind,
} from '../utils/bookView';

/** Só a largura vale (medida no contêiner); as margens são do desenho abaixo. */
const BASE_FRAME: Frame = { width: 760, height: 480, left: 0, right: 0, top: 0, bottom: 0 };

const LEFT = 124;
const RIGHT = 16;
const TOP = 30;
const PLOT_H = 220;
const AXIS_H = 28;
const HEAD_H = 28;
const ROW_H = 26;

const FILLS: Record<GanttKind | CreditKind, string> = {
  launch: 'var(--color-chart-neutral)',
  works: 'var(--color-primary)',
  delivery: 'var(--color-gold)',
  drawdown: 'var(--color-gold-ink)',
  repayment: 'var(--color-gold-ink)',
};

const shorten = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

export interface ExposurePoint {
  mes: string;
  acumulado: number;
}

export interface BookExposureChartProps {
  /** O caixa acumulado do book, mês a mês, no cenário mostrado. */
  points: ExposurePoint[];
  /** O mês de máxima exposição (o pior ponto da curva somada). */
  peakMonth: string | null;
  /** O mês em que o caixa acumulado volta a ser positivo. */
  paybackMonth: string | null;
  timelines: Timeline[];
}

/**
 * O caixa acumulado do book e o cronograma dos empreendimentos no MESMO eixo de tempo: a curva de
 * exposição em cima, e abaixo a obra, a entrega e o crédito de cada projeto. As faixas (ciclo de
 * obras, entregas) atravessam os dois, e o cursor mostra, em cada mês, o caixa e quem está em obra.
 * Só desenha: pico, payback e cronograma vêm da API (ADR 0008).
 */
export function BookExposureChart({
  points,
  peakMonth,
  paybackMonth,
  timelines,
}: BookExposureChartProps) {
  const { ref, frame } = useChartFrame(BASE_FRAME);
  const [hover, setHover] = useState<number | null>(null);

  const rows = useMemo(() => sortedByStart(timelines), [timelines]);
  const span = useMemo(
    () =>
      bookSpan(
        points.map((p) => p.mes),
        timelines
      ),
    [points, timelines]
  );
  const bands = useMemo(() => cycleBands(timelines), [timelines]);

  if (!span || points.length === 0) return null;

  const first = monthIndex(span.from);
  const months = monthIndex(span.to) - first + 1;
  const innerW = frame.width - LEFT - RIGHT;
  const monthW = innerW / months;
  const xStart = (month: string) => LEFT + (monthIndex(month) - first) * monthW;
  const xEnd = (month: string) => xStart(month) + monthW;
  const xMid = (month: string) => xStart(month) + monthW / 2;

  const values = points.map((p) => p.acumulado);
  const scale = niceScale(Math.min(0, ...values), Math.max(0, ...values), 4);
  const plotBottom = TOP + PLOT_H;
  const y = (value: number) =>
    TOP + PLOT_H - ((value - scale.min) / (scale.max - scale.min || 1)) * PLOT_H;
  const zeroY = y(0);

  const ganttTop = plotBottom + AXIS_H + HEAD_H;
  const ganttBottom = ganttTop + rows.length * ROW_H;
  const height = ganttBottom + 52;

  const line = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xMid(p.mes).toFixed(1)},${y(p.acumulado).toFixed(1)}`)
    .join(' ');
  const area = `${line} L${xMid(points[points.length - 1].mes).toFixed(1)},${zeroY.toFixed(1)} L${xMid(points[0].mes).toFixed(1)},${zeroY.toFixed(1)} Z`;

  // Um rótulo por ano, no meio da parte do ano que está no desenho; a grade vai em cada janeiro.
  const firstYear = Number(span.from.slice(0, 4));
  const lastYear = Number(span.to.slice(0, 4));
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i);

  const hoverMonth = hover === null ? null : monthFromIndex(first + hover);
  const hoverPoint = hoverMonth ? points.find((p) => p.mes === hoverMonth) : undefined;
  const hoverActive = hoverMonth ? activeAt(hoverMonth, timelines) : null;

  const onMove = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const ratio = (event.clientX - box.left) / box.width;
    setHover(Math.min(months - 1, Math.max(0, Math.floor(ratio * months))));
  };

  const peakX = peakMonth ? xMid(peakMonth) : null;
  const peakAnchor =
    peakX === null
      ? 'middle'
      : peakX < LEFT + 120
        ? 'start'
        : peakX > frame.width - 120
          ? 'end'
          : 'middle';
  const labelPeak = `PICO DE EXPOSIÇÃO · ${formatMonthName(peakMonth, true)}`;

  return (
    <div ref={ref} className="relative w-full">
      <svg
        width={frame.width}
        height={height}
        viewBox={`0 0 ${frame.width} ${height}`}
        className="block max-w-full"
        role="img"
        aria-label="Caixa acumulado do book, mês a mês, e cronograma dos empreendimentos no mesmo eixo de tempo"
      >
        <text x={LEFT - 12} y={14} textAnchor="end" className="micro-cap fill-ink-mute">
          R$ MILHÕES
        </text>

        {/* As faixas do ciclo, atravessando a curva e o cronograma. */}
        {bands.works ? (
          <rect
            x={xStart(bands.works.from)}
            y={TOP}
            width={xEnd(bands.works.to) - xStart(bands.works.from)}
            height={ganttBottom - TOP}
            fill="var(--color-primary)"
            opacity={0.07}
          />
        ) : null}
        {bands.deliveries ? (
          <rect
            x={xStart(bands.deliveries.from)}
            y={TOP}
            width={xEnd(bands.deliveries.to) - xStart(bands.deliveries.from)}
            height={ganttBottom - TOP}
            fill="var(--color-gold)"
            opacity={0.12}
          />
        ) : null}

        {/* Grade e eixo Y. */}
        {scale.ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={LEFT}
              x2={frame.width - RIGHT}
              y1={y(tick)}
              y2={y(tick)}
              stroke="var(--color-hairline)"
              strokeWidth={tick === 0 ? 1.5 : 1}
              strokeDasharray={tick === 0 ? undefined : '3 4'}
            />
            <text
              x={LEFT - 8}
              y={y(tick) + 4}
              textAnchor="end"
              className="tnum fill-ink-mute text-caption"
            >
              {tick === 0 ? 'R$ 0' : `R$ ${formatNumber(tick / 1_000_000, scale.decimals)}`}
            </text>
          </g>
        ))}
        {years.map((year) => {
          const jan = `${year}-01`;
          const visibleFrom = Math.max(monthIndex(jan), first);
          const visibleTo = Math.min(monthIndex(`${year}-12`), first + months - 1);
          const center = LEFT + ((visibleFrom - first + (visibleTo - first + 1)) / 2) * monthW;
          return (
            <g key={year}>
              {monthIndex(jan) > first ? (
                <line
                  x1={xStart(jan)}
                  x2={xStart(jan)}
                  y1={TOP}
                  y2={ganttBottom}
                  stroke="var(--color-hairline)"
                  strokeWidth={1}
                  opacity={0.7}
                />
              ) : null}
              {(visibleTo - visibleFrom + 1) * monthW >= 34 ? (
                <text
                  x={center}
                  y={plotBottom + 18}
                  textAnchor="middle"
                  className="tnum fill-ink-mute text-caption"
                >
                  {year}
                </text>
              ) : null}
            </g>
          );
        })}

        {/* A curva de exposição. */}
        <path d={area} fill="var(--color-primary)" opacity={0.22} stroke="none" />
        <path
          d={line}
          fill="none"
          stroke="var(--color-primary)"
          strokeWidth={1.75}
          strokeLinejoin="round"
        />

        {/* Pico e payback. */}
        {peakX !== null ? (
          <g>
            <line
              x1={peakX}
              x2={peakX}
              y1={TOP - 6}
              y2={ganttBottom}
              stroke="var(--color-gold-ink)"
              strokeWidth={1.25}
              strokeDasharray="4 3"
            />
            <text
              x={peakX}
              y={TOP - 12}
              textAnchor={peakAnchor}
              className="micro-cap fill-gold-ink"
            >
              {labelPeak}
            </text>
          </g>
        ) : null}
        {paybackMonth &&
        monthIndex(paybackMonth) >= first &&
        monthIndex(paybackMonth) < first + months ? (
          <g>
            <circle
              cx={xMid(paybackMonth)}
              cy={zeroY}
              r={5}
              fill="var(--color-gold)"
              stroke="var(--color-canvas)"
              strokeWidth={2}
            />
            <text
              x={xMid(paybackMonth) + 10}
              y={zeroY - 10}
              className="tnum fill-gold-ink text-caption font-medium"
              stroke="var(--color-canvas)"
              strokeWidth={3}
              paintOrder="stroke"
            >
              {`Payback · ${formatQuarter(paybackMonth)}`}
            </text>
          </g>
        ) : null}

        {/* O cronograma dos empreendimentos, no mesmo eixo. */}
        <text
          x={LEFT - 12}
          y={plotBottom + AXIS_H + 16}
          textAnchor="end"
          className="micro-cap fill-ink-mute"
        >
          CRONOGRAMA
        </text>
        <g transform={`translate(${LEFT + 4}, ${plotBottom + AXIS_H + 6})`}>
          {(['launch', 'works', 'delivery'] as const).map((kind, i) => (
            <g key={kind} transform={`translate(${i * 96}, 0)`}>
              <rect width={10} height={10} rx={2} y={0} fill={FILLS[kind]} />
              <text x={15} y={9} className="fill-ink-secondary text-caption">
                {GANTT_LABELS[kind]}
              </text>
            </g>
          ))}
        </g>
        {rows.map((timeline, index) => {
          const top = ganttTop + index * ROW_H;
          const { segments, credit } = ganttOf(timeline);
          return (
            <g key={timeline.empreendimento_id}>
              <text
                x={LEFT - 12}
                y={top + 14}
                textAnchor="end"
                className="fill-ink-secondary text-caption font-medium"
              >
                <title>{timeline.nome}</title>
                {shorten(timeline.nome, 17)}
              </text>
              {segments.map((segment) => {
                const x = xStart(segment.from);
                const width = Math.max(xEnd(segment.to) - x, 5);
                return (
                  <rect
                    key={segment.kind}
                    x={x}
                    y={top + 3}
                    width={width}
                    height={12}
                    rx={2}
                    fill={FILLS[segment.kind]}
                  >
                    <title>
                      {`${timeline.nome} · ${GANTT_LABELS[segment.kind]}: ${formatMonthName(segment.from)}${segment.to === segment.from ? '' : ` a ${formatMonthName(segment.to)}`}`}
                    </title>
                  </rect>
                );
              })}
              {credit.map((segment) => {
                const x = xStart(segment.from);
                return (
                  <rect
                    key={segment.kind}
                    x={x}
                    y={top + 18}
                    width={Math.max(xEnd(segment.to) - x, 5)}
                    height={3}
                    rx={1.5}
                    fill={FILLS[segment.kind]}
                    opacity={segment.kind === 'repayment' ? 0.45 : 1}
                  >
                    <title>
                      {`${timeline.nome} · ${GANTT_LABELS[segment.kind]}: ${formatMonthName(segment.from)} a ${formatMonthName(segment.to)}`}
                    </title>
                  </rect>
                );
              })}
            </g>
          );
        })}

        {/* Legenda do crédito e nomes das faixas. */}
        <g transform={`translate(${LEFT + 4}, ${ganttBottom + 8})`}>
          <rect width={16} height={3} y={4} rx={1.5} fill={FILLS.drawdown} />
          <text x={22} y={9} className="fill-ink-secondary text-caption">
            {GANTT_LABELS.drawdown}
          </text>
          <g transform="translate(148, 0)">
            <rect width={16} height={3} y={4} rx={1.5} fill={FILLS.repayment} opacity={0.45} />
            <text x={22} y={9} className="fill-ink-secondary text-caption">
              {GANTT_LABELS.repayment}
            </text>
          </g>
        </g>
        {bands.works ? (
          <text
            x={(xStart(bands.works.from) + xEnd(bands.works.to)) / 2}
            y={ganttBottom + 40}
            textAnchor="middle"
            className="micro-cap fill-primary"
          >
            CICLO DE OBRAS
          </text>
        ) : null}
        {bands.deliveries ? (
          <text
            x={(xStart(bands.deliveries.from) + xEnd(bands.deliveries.to)) / 2}
            y={ganttBottom + 40}
            textAnchor="middle"
            className="micro-cap fill-gold-ink"
          >
            ENTREGAS
          </text>
        ) : null}

        {/* O cursor atravessa a curva e o cronograma. */}
        {hover !== null ? (
          <line
            x1={LEFT + (hover + 0.5) * monthW}
            x2={LEFT + (hover + 0.5) * monthW}
            y1={TOP}
            y2={ganttBottom}
            stroke="var(--color-ink-mute)"
            strokeWidth={1}
          />
        ) : null}
        {hoverPoint ? (
          <circle
            cx={xMid(hoverPoint.mes)}
            cy={y(hoverPoint.acumulado)}
            r={4}
            fill="var(--color-primary)"
            stroke="var(--color-canvas)"
            strokeWidth={2}
          />
        ) : null}
        <rect
          x={LEFT}
          y={TOP}
          width={innerW}
          height={ganttBottom - TOP}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {hoverMonth ? (
        <div
          role="status"
          className="pointer-events-none absolute top-9 rounded-lg border border-hairline bg-canvas px-3 py-2 text-caption shadow-level-1"
          style={{
            left: Math.min(
              Math.max(LEFT + (hover ?? 0) * monthW + 14, LEFT),
              Math.max(frame.width - 250, LEFT)
            ),
            maxWidth: 240,
          }}
        >
          <p className="tnum font-medium text-ink">{formatMonthName(hoverMonth)}</p>
          <p className="tnum text-ink-secondary">
            Caixa acumulado: {hoverPoint ? formatCurrency(hoverPoint.acumulado) : '—'}
          </p>
          {hoverActive && hoverActive.works.length > 0 ? (
            <p className="text-ink-secondary">
              Em obra ({hoverActive.works.length}): {hoverActive.works.slice(0, 4).join(', ')}
              {hoverActive.works.length > 4 ? '…' : ''}
            </p>
          ) : null}
          {hoverActive && hoverActive.deliveries.length > 0 ? (
            <p className="text-ink-secondary">Entrega: {hoverActive.deliveries.join(', ')}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
