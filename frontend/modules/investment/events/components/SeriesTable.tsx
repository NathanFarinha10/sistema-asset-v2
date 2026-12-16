'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { SeriesPoint } from '../schemas/events.schemas';
import { TABLE_MAX, TABLE_RECENT, formatPrecise, seriesTableRows } from '../utils/events';

/** A alternativa em tabela do gráfico: os últimos 60 dias, ou até 400 com "mostrar tudo". */
export function SeriesTable({ series }: { series: SeriesPoint[] }) {
  const [showAll, setShowAll] = useState(false);
  const { rows, total, truncated } = seriesTableRows(series, showAll);

  return (
    <div className="flex flex-col gap-3">
      <DataTable<SeriesPoint>
        caption="Cota do arquivo e cota ajustada por dia, da mais recente à mais antiga"
        rows={rows}
        getRowKey={(row) => row.data}
        maxHeight={360}
        emptyMessage="Esta subclasse ainda não tem série de cotas."
        columns={[
          { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
          {
            key: 'cota',
            header: 'Cota do arquivo',
            numeric: true,
            render: (row) => formatPrecise(row.cota),
          },
          {
            key: 'ajustada',
            header: 'Cota ajustada',
            numeric: true,
            render: (row) => formatPrecise(row.cota_ajustada),
          },
          {
            key: 'cotas',
            header: 'Cotas',
            numeric: true,
            render: (row) => formatPrecise(row.cotas),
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
