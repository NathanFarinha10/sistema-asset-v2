'use client';

import { useState } from 'react';

import { Card } from '@/shared/components/ui/Card';
import { MultiLineChart } from '@/shared/components/ui/MultiLineChart';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatNumber } from '@/shared/utils/format';

import { getMarketHistory } from '../services/market.service';
import {
  DEFAULT_HISTORY_MONTHS,
  HISTORY_PERIODS,
  INFLATION_OPTIONAL,
  inflationSeries,
  lastPoint,
  ratesSeries,
  type HistoryMonths,
  type InflationOptional,
} from '../utils/historyView';

const load = (key: string) => {
  const [date, months] = key.split('|');
  const query = new URLSearchParams({ meses: months ?? String(DEFAULT_HISTORY_MONTHS) });
  if (date) query.set('data', date);
  return getMarketHistory(query);
};

const percent = (value: number) => `${formatNumber(value, 2)}%`;
const tick = (value: number, decimals: number) => `${formatNumber(value, decimals)}%`;

const chip = (active: boolean) =>
  `cursor-pointer rounded-full border px-3 py-1 text-caption ${active ? 'border-primary text-primary' : 'border-hairline text-ink-secondary'}`;

/**
 * Dashboard Geral › Mercado: os juros e a inflação no tempo. A Selic meta em degraus, o CDI e as
 * inflações acumulados em 12 meses e as projeções do Focus para o fim do ano. As contas vêm
 * prontas da API; aqui só se escolhe o período e o que aparece.
 */
export function MarketHistoryCharts({ date }: { date: string }) {
  const [months, setMonths] = useState<HistoryMonths>(DEFAULT_HISTORY_MONTHS);
  const [shown, setShown] = useState<InflationOptional[]>(['igpm']);
  const remote = useRemote(`${date}|${months}`, load);

  const toggle = (key: InflationOptional) =>
    setShown((current) =>
      current.includes(key) ? current.filter((k) => k !== key) : [...current, key]
    );

  const h = remote?.status === 'ready' ? remote.data : null;
  const selic = h ? lastPoint(h.juros.selic_meta) : null;
  const cdi = h ? lastPoint(h.juros.cdi_12m) : null;
  const ipca = h ? lastPoint(h.inflacao.ipca_12m) : null;

  return (
    <section className="flex flex-col gap-4" aria-label="Juros e inflação no tempo">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-heading-md text-ink-heading">Juros e inflação no tempo</h2>
        <div className="flex gap-1" role="group" aria-label="Período">
          {HISTORY_PERIODS.map((p) => (
            <button
              key={p.months}
              type="button"
              aria-pressed={months === p.months}
              onClick={() => setMonths(p.months)}
              className={chip(months === p.months)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : !h ? (
        <LoadingSkeleton variant="table" rows={4} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card
            title="Juros"
            description={
              selic
                ? `Selic meta em ${percent(selic.valor)} a.a.${cdi ? `; CDI em 12 meses, ${percent(cdi.valor)}` : ''}.`
                : undefined
            }
          >
            <MultiLineChart
              series={ratesSeries(h)}
              label="Selic meta, CDI acumulado em 12 meses e a Selic projetada pelo Focus"
              formatTick={tick}
              formatValue={percent}
            />
          </Card>

          <Card
            title="Inflação"
            description={
              ipca ? `IPCA em 12 meses, ${percent(ipca.valor)}. Meses fechados.` : undefined
            }
          >
            <div className="mb-3 flex flex-wrap gap-1" role="group" aria-label="Índices no gráfico">
              {INFLATION_OPTIONAL.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  aria-pressed={shown.includes(o.key)}
                  onClick={() => toggle(o.key)}
                  className={chip(shown.includes(o.key))}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <MultiLineChart
              series={inflationSeries(h, shown)}
              label="Inflação acumulada em 12 meses e a projeção do Focus"
              formatTick={tick}
              formatValue={percent}
              monthly
            />
          </Card>
        </div>
      )}
    </section>
  );
}
