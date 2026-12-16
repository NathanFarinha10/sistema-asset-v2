'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { formatDate, formatNumber, formatPercent } from '@/shared/utils/format';

import type { SeriesPoint } from '../schemas/performance.schemas';
import { TABLE_MAX, TABLE_RECENT, seriesTableRows } from '../utils/performance';

const quota = (value: number | null) =>
  value === null
    ? null
    : value.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 8 });

/** A alternativa em tabela do gráfico: os últimos 60 dias, ou até 400 com "mostrar tudo". */
export function SeriesTable({ points }: { points: SeriesPoint[] }) {
  const [showAll, setShowAll] = useState(false);
  const { rows, total, truncated } = seriesTableRows(points, showAll);

  return (
    <div className="flex flex-col gap-3">
      <DataTable<SeriesPoint>
        caption="Série diária da subclasse, da mais recente à mais antiga"
        rows={rows}
        getRowKey={(row) => row.data}
        maxHeight={360}
        emptyMessage="Esta subclasse ainda não tem série de cotas."
        columns={[
          { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
          {
            key: 'ajustada',
            header: 'Cota ajustada',
            numeric: true,
            render: (row) => quota(row.cota_ajustada),
          },
          {
            key: 'arquivo',
            header: 'Cota do arquivo',
            numeric: true,
            render: (row) => quota(row.cota_do_arquivo),
          },
          {
            key: 'dia',
            header: 'Retorno no dia',
            numeric: true,
            render: (row) => formatPercent(row.retorno_no_dia, 2, true),
          },
          {
            key: 'acumulado',
            header: 'Acumulado',
            numeric: true,
            render: (row) => formatPercent(row.acumulado, 2, true),
          },
          {
            key: 'drawdown',
            header: 'Drawdown',
            numeric: true,
            render: (row) => formatPercent(row.drawdown, 2),
          },
          {
            key: 'benchmark',
            header: 'Benchmark acumulado',
            numeric: true,
            render: (row) => formatPercent(row.benchmark_acumulado, 2, true),
          },
        ]}
      />
      <div className="flex flex-wrap items-center gap-3 text-caption text-ink-mute">
        <span className="tnum">
          Mostrando {formatNumber(rows.length)} de {formatNumber(total)} dias, os mais recentes.
        </span>
        {showAll || total <= TABLE_RECENT ? null : (
          <Button size="sm" variant="ghost" onClick={() => setShowAll(true)}>
            Mostrar tudo
          </Button>
        )}
        {showAll ? (
          <Button size="sm" variant="ghost" onClick={() => setShowAll(false)}>
            Mostrar só os últimos {TABLE_RECENT}
          </Button>
        ) : null}
        {showAll && truncated ? (
          <span className="tnum">
            A tabela traz no máximo {TABLE_MAX} dias; o gráfico cobre a série inteira.
          </span>
        ) : null}
      </div>
    </div>
  );
}
