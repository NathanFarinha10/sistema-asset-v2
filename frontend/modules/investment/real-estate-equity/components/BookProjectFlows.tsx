'use client';

import Link from 'next/link';
import { useMemo, useState, type PointerEvent } from 'react';

import { useChartFrame } from '@/shared/components/ui/useChartFrame';
import type { Frame } from '@/shared/utils/chartScale';
import { formatCurrency, formatMillions } from '@/shared/utils/format';

import { formatMonthName, monthFromIndex, monthIndex } from '../utils/bookView';

import { projectHref } from './TrackRecordTable';

const BASE_FRAME: Frame = { width: 760, height: 320, left: 0, right: 0, top: 0, bottom: 0 };

const LEFT = 150;
const RIGHT = 190;
const TOP = 24;
const ROW_H = 80;
const TOTAL_H = 104;
const GAP = 14;
const PAD = 6;

const shorten = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

/** Um empreendimento no quadro: o fluxo do mês na fatia alocada e os dois números ao lado. */
export interface FlowRow {
  id: string;
  name: string;
  flow: { mes: string; apos: number }[];
  result: number | null;
  capital: number | null;
}

export interface BookProjectFlowsProps {
  items: FlowRow[];
  /** O fluxo do book: a soma dos itens, mês a mês; sem ele (um projeto só), não há linha de total. */
  total?: { mes: string; apos: number }[];
}

/**
 * O fluxo financeiro mensal de cada empreendimento do book, na fatia alocada e com o financiamento,
 * e embaixo o fluxo do book, que é a soma deles: dá para ver de onde vem cada vale e cada pico do
 * caixa consolidado. Entradas em azul, saídas em dourado; todos os projetos na MESMA escala, o book na
 * sua. Só desenha: o fluxo de cada projeto vem da API (ADR 0008).
 */
export function BookProjectFlows({ items, total = [] }: BookProjectFlowsProps) {
  const { ref, frame } = useChartFrame(BASE_FRAME);
  const [hover, setHover] = useState<number | null>(null);

  const rows = useMemo(() => items.filter((item) => item.flow.length > 0), [items]);
  const span = useMemo(() => {
    const months = [...total.map((p) => p.mes), ...rows.flatMap((r) => r.flow.map((p) => p.mes))];
    if (months.length === 0) return null;
    const sorted = months.sort();
    return { from: sorted[0], to: sorted[sorted.length - 1] };
  }, [rows, total]);

  if (!span || rows.length === 0) return null;

  const first = monthIndex(span.from);
  const months = monthIndex(span.to) - first + 1;
  const innerW = frame.width - LEFT - RIGHT;
  const monthW = innerW / months;
  const barW = Math.max(Math.min(monthW * 0.8, 12), 1);
  const x = (month: string) => LEFT + (monthIndex(month) - first) * monthW + (monthW - barW) / 2;

  const projectMax = Math.max(1, ...rows.flatMap((r) => r.flow.map((p) => Math.abs(p.apos))));
  const totalMax = Math.max(1, ...total.map((p) => Math.abs(p.apos)));
  const hasTotal = total.length > 0;
  const height = TOP + rows.length * ROW_H + (hasTotal ? GAP + TOTAL_H : 0) + 8;
  const totalTop = TOP + rows.length * ROW_H + GAP;

  const years = Array.from(
    { length: Number(span.to.slice(0, 4)) - Number(span.from.slice(0, 4)) + 1 },
    (_, i) => Number(span.from.slice(0, 4)) + i
  );
  const hoverMonth = hover === null ? null : monthFromIndex(first + hover);

  const onMove = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const ratio = (event.clientX - box.left) / box.width;
    setHover(Math.min(months - 1, Math.max(0, Math.floor(ratio * months))));
  };

  /** As barras de uma série mensal numa faixa: entradas acima da linha, saídas abaixo. */
  const bars = (
    key: string,
    points: { mes: string; apos: number }[],
    base: number,
    half: number,
    max: number
  ) =>
    points.map((p) => {
      const h = (Math.abs(p.apos) / max) * half;
      if (h < 0.4) return null;
      const up = p.apos >= 0;
      return (
        <rect
          key={`${key}${p.mes}`}
          x={x(p.mes)}
          y={up ? base - h : base}
          width={barW}
          height={h}
          fill={up ? 'var(--color-primary)' : 'var(--color-gold)'}
          opacity={hoverMonth === p.mes ? 1 : 0.85}
        />
      );
    });

  const valueAt = (points: { mes: string; apos: number }[], month: string | null) =>
    month ? points.find((p) => p.mes === month)?.apos : undefined;

  return (
    <div ref={ref} className="w-full">
      <svg
        width={frame.width}
        height={height}
        viewBox={`0 0 ${frame.width} ${height}`}
        className="block max-w-full"
        role="img"
        aria-label="Fluxo financeiro mensal de cada empreendimento do book e o fluxo do book, que é a soma deles"
      >
        {years.map((year) => {
          const jan = `${year}-01`;
          const from = Math.max(monthIndex(jan), first);
          const to = Math.min(monthIndex(`${year}-12`), first + months - 1);
          return (
            <g key={year}>
              {monthIndex(jan) > first ? (
                <line
                  x1={LEFT + (monthIndex(jan) - first) * monthW}
                  x2={LEFT + (monthIndex(jan) - first) * monthW}
                  y1={TOP - 6}
                  y2={height - 8}
                  stroke="var(--color-hairline)"
                  strokeWidth={1}
                />
              ) : null}
              {(to - from + 1) * monthW >= 34 ? (
                <text
                  x={LEFT + ((from - first + (to - first + 1)) / 2) * monthW}
                  y={12}
                  textAnchor="middle"
                  className="tnum fill-ink-mute text-caption"
                >
                  {year}
                </text>
              ) : null}
            </g>
          );
        })}

        {rows.map((item, index) => {
          const top = TOP + index * ROW_H;
          const base = top + ROW_H / 2;
          const half = ROW_H / 2 - PAD;
          const flowNow = valueAt(item.flow, hoverMonth);
          return (
            <g key={item.id}>
              <line
                x1={LEFT}
                x2={LEFT + innerW}
                y1={base}
                y2={base}
                stroke="var(--color-hairline)"
                strokeWidth={1}
              />
              {bars(item.id, item.flow, base, half, projectMax)}
              <Link href={projectHref(item.id)}>
                <text
                  x={LEFT - 12}
                  y={base + 4}
                  textAnchor="end"
                  className="fill-primary text-caption font-medium hover:underline"
                >
                  <title>{item.name}</title>
                  {shorten(item.name, 20)}
                </text>
              </Link>
              <text x={LEFT + innerW + 14} y={base - 4} className="tnum text-caption">
                <tspan className="fill-ink-mute">Resultado </tspan>
                <tspan className="fill-ink-heading font-medium">
                  {item.result === null ? '—' : formatMillions(item.result)}
                </tspan>
              </text>
              <text x={LEFT + innerW + 14} y={base + 11} className="tnum text-caption">
                {hoverMonth ? (
                  <>
                    <tspan className="fill-ink-mute">{formatMonthName(hoverMonth, true)} </tspan>
                    <tspan className="fill-ink-heading font-medium">
                      {flowNow === undefined ? '—' : formatMillions(flowNow)}
                    </tspan>
                  </>
                ) : (
                  <>
                    <tspan className="fill-ink-mute">Capital </tspan>
                    <tspan className="fill-ink-heading font-medium">
                      {item.capital === null ? '—' : formatMillions(item.capital)}
                    </tspan>
                  </>
                )}
              </text>
            </g>
          );
        })}

        {/* O fluxo do book, a soma dos projetos, na própria escala. */}
        {hasTotal ? (
          <g>
            <rect
              x={0}
              y={totalTop - 6}
              width={frame.width}
              height={TOTAL_H + 4}
              fill="var(--color-canvas-soft)"
              opacity={0.7}
            />
            <line
              x1={LEFT}
              x2={LEFT + innerW}
              y1={totalTop + TOTAL_H / 2}
              y2={totalTop + TOTAL_H / 2}
              stroke="var(--color-hairline)"
              strokeWidth={1}
            />
            {bars('total', total, totalTop + TOTAL_H / 2, TOTAL_H / 2 - PAD, totalMax)}
            <text
              x={LEFT - 12}
              y={totalTop + TOTAL_H / 2 + 4}
              textAnchor="end"
              className="fill-ink-heading text-caption font-medium"
            >
              Fluxo do book
            </text>
            <text
              x={LEFT + innerW + 14}
              y={totalTop + TOTAL_H / 2 - 4}
              className="tnum text-caption"
            >
              <tspan className="fill-ink-mute">
                {hoverMonth ? `${formatMonthName(hoverMonth, true)} ` : 'Soma dos projetos'}
              </tspan>
            </text>
            <text
              x={LEFT + innerW + 14}
              y={totalTop + TOTAL_H / 2 + 11}
              className="tnum text-caption"
            >
              <tspan className="fill-ink-heading font-medium">
                {hoverMonth
                  ? valueAt(total, hoverMonth) === undefined
                    ? '—'
                    : formatCurrency(valueAt(total, hoverMonth) ?? 0)
                  : ''}
              </tspan>
            </text>
          </g>
        ) : null}

        {hover !== null ? (
          <line
            x1={LEFT + (hover + 0.5) * monthW}
            x2={LEFT + (hover + 0.5) * monthW}
            y1={TOP - 6}
            y2={height - 8}
            stroke="var(--color-ink-mute)"
            strokeWidth={1}
          />
        ) : null}
        <rect
          x={LEFT}
          y={TOP - 6}
          width={innerW}
          height={height - TOP - 2}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1 text-caption text-ink-secondary">
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden
            className="inline-block h-2.5 w-2.5 rounded-sm"
            style={{ background: 'var(--color-primary)' }}
          />
          Entradas
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden
            className="inline-block h-2.5 w-2.5 rounded-sm"
            style={{ background: 'var(--color-gold)' }}
          />
          Saídas
        </span>
        {hasTotal ? (
          <span className="text-ink-mute">
            Os projetos dividem a mesma escala; o fluxo do book tem a sua.
          </span>
        ) : null}
      </div>
    </div>
  );
}
