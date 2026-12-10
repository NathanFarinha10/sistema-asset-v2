'use client';

import { useState } from 'react';

import { Card } from '@/shared/components/ui/Card';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatNumber } from '@/shared/utils/format';
import { isNegativeNumber } from '@/shared/utils/negativeNumber';

import { getMarketMonthly } from '../services/market.service';
import { MONTH_LABELS, monthlyRows, partialNote } from '../utils/monthlyView';

const load = (key: string) =>
  getMarketMonthly(key ? new URLSearchParams({ data: key }) : new URLSearchParams());

/** A variação com o sinal, em %, com o menos tipográfico (o negativo também sai em `text-negative`). */
const signed = (value: number) => `${value < 0 ? '−' : ''}${formatNumber(Math.abs(value), 2)}`;

const chip = (active: boolean) =>
  `cursor-pointer rounded-full border px-3 py-1 text-caption ${active ? 'border-primary text-primary' : 'border-hairline text-ink-secondary'}`;

/**
 * Dashboard Geral › Mercado › variação mensal: um quadro de CDI, INCC, IPCA ou IGP-M, com um ano
 * por linha, um mês por coluna e o acumulado do ano. As variações vêm prontas da API; o mês sem
 * ponto fica vazio, e o CDI do mês em andamento leva um asterisco.
 */
export function MarketMonthlyTable({ date }: { date: string }) {
  const [code, setCode] = useState('CDI');
  const remote = useRemote(date, load);

  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={4} />;

  const indices = remote.data.indices;
  const index = indices.find((i) => i.codigo === code) ?? indices[0];
  if (!index) return null;
  const rows = monthlyRows(index);
  const note = partialNote(index);

  return (
    <Card title="Variação mensal">
      <div className="mb-3 flex flex-wrap gap-1" role="group" aria-label="Índice">
        {indices.map((i) => (
          <button
            key={i.codigo}
            type="button"
            aria-pressed={i.codigo === index.codigo}
            onClick={() => setCode(i.codigo)}
            className={chip(i.codigo === index.codigo)}
          >
            {i.nome}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-body-md">
          <caption className="sr-only">Variação mensal do {index.nome}, em %</caption>
          <thead>
            <tr className="border-b border-hairline text-caption text-ink-mute">
              <th scope="col" className="py-1 text-left font-normal">
                Ano
              </th>
              {MONTH_LABELS.map((label) => (
                <th key={label} scope="col" className="py-1 text-right font-normal">
                  {label}
                </th>
              ))}
              <th scope="col" className="py-1 pl-3 text-right font-normal">
                No ano
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.year} className="border-b border-hairline/60">
                <th scope="row" className="tnum py-1 text-left font-normal">
                  {row.year}
                </th>
                {row.cells.map((cell, i) => (
                  <td
                    key={MONTH_LABELS[i]}
                    className={cn(
                      'tnum py-1 text-right',
                      cell && isNegativeNumber(signed(cell.value)) && 'text-negative'
                    )}
                  >
                    {cell ? `${signed(cell.value)}${cell.partial ? '*' : ''}` : '—'}
                  </td>
                ))}
                <td
                  className={cn(
                    'tnum py-1 pl-3 text-right',
                    row.total && isNegativeNumber(signed(row.total.value))
                      ? 'text-negative'
                      : 'text-ink'
                  )}
                >
                  {row.total ? `${signed(row.total.value)}${row.total.partial ? '*' : ''}` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note ? <p className="mt-3 text-caption text-ink-mute">* {note}</p> : null}
    </Card>
  );
}
