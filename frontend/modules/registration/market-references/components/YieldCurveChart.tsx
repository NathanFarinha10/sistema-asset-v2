'use client';

import { useEffect, useRef, useState } from 'react';

import { formatDate, formatNumber } from '@/shared/utils/format';

import type { Curve } from '../schemas/market.schemas';
import { CURVE_SERIES, curveGeometry, nearestVertex } from '../utils/curveChart';

/** Duas séries comparadas: azul e dourado (DESIGN.md › Gráficos). */
const COLORS = { prefixada: 'var(--color-primary)', real: 'var(--color-gold)' } as const;
/**
 * A moldura em pixels de tela: a largura acompanha o cartão, para o texto do eixo e o rótulo
 * ficarem no tamanho da legenda (12 px) em qualquer largura, sem o SVG esticar a fonte.
 */
const BASE_FRAME = { width: 720, height: 280, left: 44, right: 96, top: 12, bottom: 28 };
const TICK_FONT = 12;
const SHORT: Record<string, string> = { prefixada: 'Pré', real: 'Real' };
const HORIZONS = [10, 35] as const;

const rate = (v: number | null) => (v === null ? '—' : `${formatNumber(v, 2)}%`);

/**
 * A curva de juros (ETTJ ANBIMA): prefixada e real por prazo, com a data comparada em
 * tracejado. Rótulo direto no fim de cada linha, legenda, tooltip por vértice e a tabela.
 */
export function YieldCurveChart({ curve, compared }: { curve: Curve; compared: Curve | null }) {
  const [horizon, setHorizon] = useState<(typeof HORIZONS)[number]>(10);
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(BASE_FRAME.width);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next > 0) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const FRAME = { ...BASE_FRAME, width };
  const g = curveGeometry([curve, compared], horizon, FRAME);
  const at = hover === null ? null : nearestVertex(curve, hover, horizon);
  const atCompared = hover === null ? null : nearestVertex(compared, hover, horizon);

  const onMove = (event: React.PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * (FRAME.width - FRAME.left - FRAME.right);
    setHover(Math.max(0, (px / (FRAME.width - FRAME.left - FRAME.right)) * horizon));
  };

  const lastOf = (key: 'prefixada' | 'real') =>
    [...curve.vertices].reverse().find((v) => v.anos <= horizon && v[key] !== null);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 text-caption text-ink-secondary">
        <ul className="flex flex-wrap gap-4" aria-label="Legenda">
          {CURVE_SERIES.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-0.5 w-5"
                style={{ background: COLORS[s.key] }}
              />
              {s.label}
            </li>
          ))}
          {compared ? (
            <li className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block w-5 border-t-2 border-dashed border-ink-mute"
              />
              Tracejado: {formatDate(compared.data)}
            </li>
          ) : null}
        </ul>
        <div className="flex gap-1" role="group" aria-label="Horizonte">
          {HORIZONS.map((h) => (
            <button
              key={h}
              type="button"
              aria-pressed={horizon === h}
              onClick={() => setHorizon(h)}
              className={`cursor-pointer rounded-full border px-3 py-1 ${horizon === h ? 'border-primary text-primary' : 'border-hairline text-ink-secondary'}`}
            >
              Até {h} anos
            </button>
          ))}
        </div>
      </div>

      <div className="relative" ref={box}>
        <svg
          viewBox={`0 0 ${FRAME.width} ${FRAME.height}`}
          width={FRAME.width}
          height={FRAME.height}
          className="block max-w-full"
          fontSize={TICK_FONT}
          role="img"
          aria-label={`Curva de juros de ${formatDate(curve.data)}${compared ? ` comparada com ${formatDate(compared.data)}` : ''}`}
        >
          {g.yTicks.map((t) => (
            <g key={t}>
              <line
                x1={FRAME.left}
                x2={FRAME.width - FRAME.right}
                y1={g.y(t)}
                y2={g.y(t)}
                stroke="var(--color-hairline)"
                strokeWidth={1}
              />
              <text
                x={FRAME.left - 6}
                y={g.y(t) + 4}
                textAnchor="end"
                className="tnum fill-ink-mute text-caption"
              >
                {formatNumber(t, 1)}%
              </text>
            </g>
          ))}
          {g.xTicks.map((t) => (
            <text
              key={t}
              x={g.x(t)}
              y={FRAME.height - 10}
              textAnchor="middle"
              className="tnum fill-ink-mute text-caption"
            >
              {t}a
            </text>
          ))}
          {compared
            ? CURVE_SERIES.map((s) => (
                <path
                  key={`c-${s.key}`}
                  d={g.path(compared, s.key)}
                  fill="none"
                  stroke={COLORS[s.key]}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  opacity={0.7}
                />
              ))
            : null}
          {CURVE_SERIES.map((s) => (
            <path
              key={s.key}
              d={g.path(curve, s.key)}
              fill="none"
              stroke={COLORS[s.key]}
              strokeWidth={2}
            />
          ))}
          {CURVE_SERIES.map((s) => {
            const last = lastOf(s.key);
            return last ? (
              <text
                key={`l-${s.key}`}
                x={g.x(last.anos) + 6}
                y={g.y(last[s.key] as number) + 4}
                className="tnum fill-ink-secondary text-caption"
              >
                {SHORT[s.key]} {rate(last[s.key])}
              </text>
            ) : null;
          })}
          {at ? (
            <g>
              <line
                x1={g.x(at.anos)}
                x2={g.x(at.anos)}
                y1={FRAME.top}
                y2={FRAME.height - FRAME.bottom}
                stroke="var(--color-ink-mute)"
                strokeWidth={1}
              />
              {CURVE_SERIES.map((s) =>
                at[s.key] !== null ? (
                  <circle
                    key={`d-${s.key}`}
                    cx={g.x(at.anos)}
                    cy={g.y(at[s.key] as number)}
                    r={4}
                    fill={COLORS[s.key]}
                    stroke="var(--color-canvas)"
                    strokeWidth={2}
                  />
                ) : null
              )}
            </g>
          ) : null}
          <rect
            x={FRAME.left}
            y={FRAME.top}
            width={FRAME.width - FRAME.left - FRAME.right}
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
            <p className="tnum text-ink">
              {formatNumber(at.anos, 2)} anos ({formatNumber(at.dias_uteis)} dias úteis)
            </p>
            <p className="tnum text-ink-secondary">
              Prefixada {rate(at.prefixada)} · Real {rate(at.real)} · Implícita {rate(at.implicita)}
            </p>
            {atCompared ? (
              <p className="tnum text-ink-mute">
                Em {formatDate(compared?.data)}: {rate(atCompared.prefixada)} ·{' '}
                {rate(atCompared.real)}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <details className="text-body-md">
        <summary className="cursor-pointer text-ink-secondary">Ver a tabela dos vértices</summary>
        <table className="mt-2 w-full">
          <caption className="sr-only">Vértices da curva</caption>
          <thead>
            <tr className="border-b border-hairline text-left text-caption text-ink-mute">
              <th className="py-1 font-normal">Prazo</th>
              <th className="py-1 text-right font-normal">Prefixada</th>
              <th className="py-1 text-right font-normal">Real (IPCA +)</th>
              <th className="py-1 text-right font-normal">Inflação implícita</th>
            </tr>
          </thead>
          <tbody>
            {curve.vertices
              .filter((v) => v.anos <= horizon)
              .map((v) => (
                <tr key={v.dias_uteis} className="border-b border-hairline/60">
                  <td className="tnum py-1">
                    {formatNumber(v.anos, 1)} anos ({formatNumber(v.dias_uteis)} du)
                  </td>
                  <td className="tnum py-1 text-right">{rate(v.prefixada)}</td>
                  <td className="tnum py-1 text-right">{rate(v.real)}</td>
                  <td className="tnum py-1 text-right">{rate(v.implicita)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
