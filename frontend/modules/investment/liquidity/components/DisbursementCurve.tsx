'use client';

import { useMemo, useState } from 'react';

import { useChartFrame } from '@/shared/components/ui/useChartFrame';
import { formatCurrency } from '@/shared/utils/format';

import type { CurvePoint } from '../schemas/liquidity.schemas';
import { formatPct, stepLabel } from '../utils/liquidity';
import { activeIndex, chartGeometry, type Frame } from '../utils/liquidityChart';

/** A largura é a do quadro (medida); aqui só ficam a altura e as margens. */
const FRAME_BASE: Frame = { width: 720, height: 280, left: 56, right: 16, top: 12, bottom: 36 };

function anchorFor(index: number, total: number): 'start' | 'middle' | 'end' {
  if (index === 0) return 'start';
  return index === total - 1 ? 'end' : 'middle';
}

export interface DisbursementCurveProps {
  points: CurvePoint[];
  horizon: number;
  /** Os degraus de prazo que viram tiques do eixo dos dias. */
  tickDays: number[];
  fundName: string;
}

/**
 * Curva de desmonte: quanto dos ativos vira caixa até cada dia. Uma série só, então sem
 * legenda: o título da seção a nomeia. A tabela dos degraus ao lado é o equivalente em texto.
 * O SVG é desenhado em pixels, na largura do quadro, para o texto sair do tamanho do projeto.
 */
export function DisbursementCurve({ points, horizon, tickDays, fundName }: DisbursementCurveProps) {
  const [hover, setHover] = useState<number | null>(null);
  const { ref, frame } = useChartFrame(FRAME_BASE);
  const g = useMemo(
    () => chartGeometry(points, horizon, frame, tickDays),
    [points, horizon, frame, tickDays]
  );
  const innerW = frame.width - frame.left - frame.right;
  const at = hover === null ? null : (g.points[hover] ?? null);
  const last = g.points[g.points.length - 1];

  const onMove = (event: React.PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const target = frame.left + ((event.clientX - box.left) / box.width) * innerW;
    const index = activeIndex(g.xs, target);
    setHover(index < 0 ? null : index);
  };

  const description = `Curva de desmonte de ${fundName}: ${
    last
      ? `${formatPct(last.pct_ativos)} dos ativos viram caixa até ${stepLabel(last.dia)}`
      : 'sem pontos'
  }. A tabela dos degraus traz os mesmos números.`;

  return (
    <div ref={ref} className="relative">
      <svg
        viewBox={`0 0 ${frame.width} ${frame.height}`}
        width={frame.width}
        height={frame.height}
        className="block max-w-full"
        role="img"
        aria-label={description}
      >
        {g.yTicks.map((tick) => (
          <g key={tick.label}>
            <line
              x1={frame.left}
              x2={frame.width - frame.right}
              y1={tick.y}
              y2={tick.y}
              stroke="var(--color-hairline)"
              strokeWidth={1}
            />
            <text
              x={frame.left - 6}
              y={tick.y + 4}
              textAnchor="end"
              className="tnum fill-ink-mute text-caption"
            >
              {tick.label}
            </text>
          </g>
        ))}
        {g.xTicks.map((tick, index) => (
          <text
            key={`${tick.label}-${index}`}
            x={tick.x}
            y={frame.height - 10}
            textAnchor={anchorFor(index, g.xTicks.length)}
            className="tnum fill-ink-mute text-caption"
          >
            {tick.label}
          </text>
        ))}
        <path
          d={g.path}
          fill="none"
          stroke="var(--color-primary)"
          strokeWidth={2}
          strokeLinejoin="round"
        />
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
              cy={g.ys[hover]}
              r={4}
              fill="var(--color-primary)"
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
          className="pointer-events-none absolute top-2 left-16 rounded-lg border border-hairline bg-canvas px-3 py-2 text-caption shadow-level-1"
        >
          <p className="tnum text-ink">{stepLabel(at.dia)}</p>
          <p className="tnum text-ink-secondary">{formatCurrency(at.caixa)}</p>
          <p className="tnum text-ink-secondary">{formatPct(at.pct_ativos)} dos ativos</p>
        </div>
      ) : null}
    </div>
  );
}
