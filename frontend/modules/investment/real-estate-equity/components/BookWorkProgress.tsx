'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { useChartFrame } from '@/shared/components/ui/useChartFrame';
import type { Frame } from '@/shared/utils/chartScale';

import type { Timeline } from '../schemas/equity.schemas';
import {
  formatDeviation,
  formatMonthName,
  lastAtOrBefore,
  monthFromIndex,
  monthIndex,
  sortedByStart,
} from '../utils/bookView';
import { formatPoints } from '../utils/equityView';

import { projectHref } from './TrackRecordTable';

const BASE_FRAME: Frame = { width: 760, height: 320, left: 0, right: 0, top: 0, bottom: 0 };

const LEFT = 150;
const RIGHT = 214;
const TOP = 26;
const ROW_H = 76;
const PLOT_PAD = 8;

const shorten = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

export interface BookWorkProgressProps {
  timelines: Timeline[];
  /** O mês de referência da tela (`AAAA-MM`): o "hoje" do desenho. */
  referenceMonth: string;
  /** A obra do book, prevista mês a mês (a soma das curvas na fatia alocada); sem ela, a linha some. */
  bookPlanned?: { mes: string; pct: number }[];
  /** Projetos cuja curva saiu do custo cheio, por falta das parcelas de obra. */
  fullCostProjects: string[];
}

/**
 * A obra de cada empreendimento do book, prevista e realizada, no mesmo eixo de tempo: a área é o
 * previsto (a curva de custo da planilha), os pontos são as medições físicas lançadas. Um cursor de
 * mês (com "tocar") percorre o calendário e mostra, em cada projeto, onde a obra deveria estar e onde
 * estava de fato. O desvio é o que a API calculou na última medição; a tela não subtrai nada.
 */
export function BookWorkProgress({
  timelines,
  referenceMonth,
  bookPlanned,
  fullCostProjects,
}: BookWorkProgressProps) {
  const { ref, frame } = useChartFrame(BASE_FRAME);
  const rows = useMemo(
    () => sortedByStart(timelines).filter((t) => t.obra_prevista.length > 0),
    [timelines]
  );
  const domain = useMemo(() => {
    const months = rows.flatMap((t) => [
      t.obra_prevista[0].mes,
      t.obra_prevista[t.obra_prevista.length - 1].mes,
      ...t.obra_medida.map((m) => m.mes),
    ]);
    if (months.length === 0) return null;
    const sorted = months.sort();
    return { from: sorted[0], to: sorted[sorted.length - 1] };
  }, [rows]);

  const [chosen, setChosen] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  const first = domain ? monthIndex(domain.from) : 0;
  const last = domain ? monthIndex(domain.to) : 0;
  const clamp = (month: string) =>
    monthFromIndex(Math.min(last, Math.max(first, monthIndex(month))));
  const month = domain ? clamp(chosen ?? referenceMonth) : referenceMonth;
  const monthPosition = monthIndex(month) - first;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setChosen((current) => {
        const next = monthIndex(current ?? referenceMonth) + 1;
        if (next > last) {
          setPlaying(false);
          return monthFromIndex(last);
        }
        return monthFromIndex(next);
      });
    }, 320);
    return () => clearInterval(timer);
  }, [playing, last, referenceMonth]);

  if (!domain || rows.length === 0) return null;

  const months = last - first + 1;
  const innerW = frame.width - LEFT - RIGHT;
  const monthW = innerW / months;
  const xStart = (m: string) => LEFT + (monthIndex(m) - first) * monthW;
  const xMid = (m: string) => xStart(m) + monthW / 2;
  const height = TOP + rows.length * ROW_H + 8;
  const referenceInside = monthIndex(referenceMonth) >= first && monthIndex(referenceMonth) <= last;
  const years = Array.from(
    { length: Number(domain.to.slice(0, 4)) - Number(domain.from.slice(0, 4)) + 1 },
    (_, i) => Number(domain.from.slice(0, 4)) + i
  );
  const bookNow = bookPlanned ? lastAtOrBefore(bookPlanned, month) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button
          size="sm"
          variant="secondary"
          aria-pressed={playing}
          onClick={() => {
            if (!playing && monthIndex(month) >= last) setChosen(monthFromIndex(first));
            setPlaying((p) => !p);
          }}
        >
          {playing ? 'Pausar' : 'Tocar'}
        </Button>
        <label className="flex min-w-[14rem] flex-1 items-center gap-3 text-body-md text-ink-secondary">
          <span className="micro-cap shrink-0 text-ink-mute">Mês</span>
          <input
            type="range"
            min={0}
            max={months - 1}
            value={monthPosition}
            aria-label="Mês do calendário de obras"
            aria-valuetext={formatMonthName(month)}
            onChange={(event) => {
              setPlaying(false);
              setChosen(monthFromIndex(first + Number(event.target.value)));
            }}
            className="h-2 flex-1 cursor-pointer accent-primary"
          />
          <span className="tnum w-20 shrink-0 font-medium text-ink-heading">
            {formatMonthName(month)}
          </span>
        </label>
        {referenceInside && month !== referenceMonth ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setPlaying(false);
              setChosen(null);
            }}
          >
            Voltar para hoje
          </Button>
        ) : null}
        {bookPlanned ? (
          <p className="tnum text-body-md text-ink-secondary">
            Obra do book, prevista:{' '}
            <span className="font-medium text-ink-heading">{formatPoints(bookNow?.pct ?? 0)}</span>
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-caption text-ink-secondary">
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden
            className="inline-block h-2.5 w-5 rounded-sm"
            style={{ background: 'var(--color-primary)', opacity: 0.3 }}
          />
          Previsto: curva de custo da planilha
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden
            className="inline-block h-2.5 w-2.5 rounded-full"
            style={{ background: 'var(--color-gold-ink)' }}
          />
          Realizado: medição física lançada
        </span>
      </div>

      <div ref={ref} className="w-full">
        <svg
          width={frame.width}
          height={height}
          viewBox={`0 0 ${frame.width} ${height}`}
          className="block max-w-full"
          role="img"
          aria-label={`Obra prevista e realizada de cada empreendimento do book, em ${formatMonthName(month)}`}
        >
          {years.map((year) => {
            const jan = `${year}-01`;
            const from = Math.max(monthIndex(jan), first);
            const to = Math.min(monthIndex(`${year}-12`), last);
            return (
              <g key={year}>
                {monthIndex(jan) > first ? (
                  <line
                    x1={xStart(jan)}
                    x2={xStart(jan)}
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

          {rows.map((timeline, index) => {
            const top = TOP + index * ROW_H;
            const base = top + ROW_H - PLOT_PAD;
            const ceiling = top + PLOT_PAD;
            const y = (pct: number) =>
              base - (Math.min(100, Math.max(0, pct)) / 100) * (base - ceiling);
            const planned = timeline.obra_prevista;
            const startPlanned = planned[0].mes;
            const endPlanned = planned[planned.length - 1];
            // O previsto: 0 até o primeiro mês de obra, a curva, e o último valor até o fim do eixo.
            const curve = [
              `M${xStart(startPlanned).toFixed(1)},${y(0).toFixed(1)}`,
              ...planned.map((p) => `L${xMid(p.mes).toFixed(1)},${y(p.pct).toFixed(1)}`),
              `L${(LEFT + innerW).toFixed(1)},${y(endPlanned.pct).toFixed(1)}`,
            ];
            const area = `${curve.join(' ')} L${(LEFT + innerW).toFixed(1)},${y(0).toFixed(1)} L${xStart(startPlanned).toFixed(1)},${y(0).toFixed(1)} Z`;
            const measuredNow = lastAtOrBefore(timeline.obra_medida, month);
            const plannedNow = lastAtOrBefore(planned, month);
            const upTo = timeline.obra_medida.filter((m) => m.mes <= month);
            const after = timeline.obra_medida.filter((m) => m.mes > month);
            const deviation = timeline.desvio_da_obra;
            const lastMeasured = timeline.obra_medida[timeline.obra_medida.length - 1];
            return (
              <g key={timeline.empreendimento_id}>
                <line
                  x1={LEFT}
                  x2={LEFT + innerW}
                  y1={y(0)}
                  y2={y(0)}
                  stroke="var(--color-hairline)"
                  strokeWidth={1}
                />
                <path d={area} fill="var(--color-primary)" opacity={0.14} />
                <path
                  d={curve.join(' ')}
                  fill="none"
                  stroke="var(--color-primary)"
                  strokeWidth={1.5}
                  strokeLinejoin="round"
                />
                {upTo.length > 1 ? (
                  <path
                    d={upTo
                      .map(
                        (m, i) =>
                          `${i === 0 ? 'M' : 'L'}${xMid(m.mes).toFixed(1)},${y(m.pct).toFixed(1)}`
                      )
                      .join(' ')}
                    fill="none"
                    stroke="var(--color-gold-ink)"
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                ) : null}
                {upTo.map((m) => (
                  <circle
                    key={m.mes}
                    cx={xMid(m.mes)}
                    cy={y(m.pct)}
                    r={2.75}
                    fill="var(--color-gold-ink)"
                  >
                    <title>{`${timeline.nome} · medição de ${formatMonthName(m.mes)}: ${formatPoints(m.pct)}`}</title>
                  </circle>
                ))}
                {after.map((m) => (
                  <circle
                    key={m.mes}
                    cx={xMid(m.mes)}
                    cy={y(m.pct)}
                    r={2.5}
                    fill="var(--color-gold-ink)"
                    opacity={0.25}
                  >
                    <title>{`${timeline.nome} · medição de ${formatMonthName(m.mes)}: ${formatPoints(m.pct)}`}</title>
                  </circle>
                ))}

                <Link href={projectHref(timeline.empreendimento_id)}>
                  <text
                    x={LEFT - 12}
                    y={top + 24}
                    textAnchor="end"
                    className="fill-primary text-caption font-medium hover:underline"
                  >
                    <title>{timeline.nome}</title>
                    {shorten(timeline.nome, 20)}
                  </text>
                </Link>

                <text x={LEFT + innerW + 14} y={top + 17} className="tnum text-caption">
                  <tspan className="fill-ink-mute">Previsto </tspan>
                  <tspan className="fill-primary font-medium">
                    {formatPoints(plannedNow?.pct ?? 0)}
                  </tspan>
                </text>
                <text x={LEFT + innerW + 14} y={top + 31} className="tnum text-caption">
                  <tspan className="fill-ink-mute">Realizado </tspan>
                  {measuredNow ? (
                    <>
                      <tspan className="fill-gold-ink font-medium">
                        {formatPoints(measuredNow.pct)}
                      </tspan>
                      <tspan className="fill-ink-mute">{` · ${formatMonthName(measuredNow.mes, true)}`}</tspan>
                    </>
                  ) : (
                    <tspan className="fill-ink-mute">sem medição</tspan>
                  )}
                </text>
                {deviation !== null ? (
                  <text x={LEFT + innerW + 14} y={top + 45} className="tnum text-caption">
                    <title>
                      {`Realizado menos previsto, no mês da última medição (${formatMonthName(lastMeasured?.mes)})`}
                    </title>
                    <tspan className="fill-ink-mute">Desvio na medição </tspan>
                    <tspan
                      className={`font-medium ${
                        Math.abs(deviation) < 0.05
                          ? 'fill-ink-secondary'
                          : deviation < 0
                            ? 'fill-overdue'
                            : 'fill-success'
                      }`}
                    >
                      {formatDeviation(deviation)}
                    </tspan>
                  </text>
                ) : null}
              </g>
            );
          })}

          {referenceInside ? (
            <g>
              <line
                x1={xMid(referenceMonth)}
                x2={xMid(referenceMonth)}
                y1={TOP - 6}
                y2={height - 8}
                stroke="var(--color-gold)"
                strokeWidth={1.25}
                strokeDasharray="4 3"
              />
              <text
                x={xMid(referenceMonth)}
                y={TOP - 12}
                textAnchor="middle"
                className="micro-cap fill-gold-ink"
              >
                HOJE
              </text>
            </g>
          ) : null}
          <line
            x1={xMid(month)}
            x2={xMid(month)}
            y1={TOP - 6}
            y2={height - 8}
            stroke="var(--color-ink-heading)"
            strokeWidth={1.5}
          />
          <circle cx={xMid(month)} cy={TOP - 6} r={3.5} fill="var(--color-ink-heading)" />
        </svg>
      </div>

      {fullCostProjects.length > 0 ? (
        <p className="text-caption text-ink-mute">
          Pelo custo cheio (sem as parcelas de obra lançadas): {fullCostProjects.join(', ')}.
        </p>
      ) : null}
    </div>
  );
}
