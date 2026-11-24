'use client';

import Link from 'next/link';
import { useState } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { formatCurrency, formatNumber, formatPercent } from '@/shared/utils/format';

import type { TrackRecordRow } from '../schemas/equity.schemas';
import { formatMonth, PHASE_LABELS, phaseLabel } from '../utils/equityView';

export const projectHref = (id: string, tab?: string): string =>
  `/operacao/real-estate-equity/empreendimentos/${id}${tab ? `/${tab}` : ''}`;

const FILTERS = [
  { id: 'todas', label: 'Todas' },
  ...Object.entries(PHASE_LABELS).map(([id, label]) => ({ id, label })),
];

/**
 * A lista de empreendimentos do Equity, uma linha por projeto, com o filtro por fase. O nome abre
 * a página do empreendimento. Sem fluxo importado, os números ficam vazios (nunca zero).
 */
export function TrackRecordTable({ rows }: { rows: TrackRecordRow[] }) {
  const [phase, setPhase] = useState('todas');
  const phases = new Set(rows.map((r) => r.fase));
  const shown = phase === 'todas' ? rows : rows.filter((r) => r.fase === phase);
  return (
    <div className="flex flex-col gap-3">
      <FilterChips
        label="Filtrar por fase"
        options={FILTERS.filter((f) => f.id === 'todas' || phases.has(f.id))}
        value={phase}
        onChange={setPhase}
      />
      <DataTable
        caption="Empreendimentos do Real Estate Equity"
        rows={shown}
        getRowKey={(row) => row.id}
        maxHeight={520}
        emptyMessage="Nenhum empreendimento nesta fase."
        columns={[
          {
            key: 'nome',
            header: 'Empreendimento',
            render: (row) => (
              <Link
                href={projectHref(row.id)}
                className="text-primary underline-offset-2 hover:underline"
              >
                {row.nome}
              </Link>
            ),
          },
          {
            key: 'fase',
            header: 'Fase',
            render: (row) => (
              <Pill tone={row.entregue ? 'gold' : 'neutral'}>{phaseLabel(row.fase)}</Pill>
            ),
          },
          { key: 'vgv', header: 'VGV', numeric: true, render: (row) => formatCurrency(row.vgv) },
          {
            key: 'unidades',
            header: 'Unidades',
            numeric: true,
            render: (row) => formatNumber(row.unidades),
          },
          {
            key: 'resultado',
            header: 'Resultado projetado',
            numeric: true,
            render: (row) => formatCurrency(row.resultado),
          },
          {
            key: 'capital',
            header: 'Capital exigido',
            numeric: true,
            render: (row) => formatCurrency(row.capital_exigido),
          },
          {
            key: 'tir',
            header: 'TIR',
            numeric: true,
            render: (row) => formatPercent(row.tir, 1),
          },
          {
            key: 'payback',
            header: 'Payback',
            numeric: true,
            render: (row) => formatMonth(row.payback),
          },
        ]}
      />
    </div>
  );
}
