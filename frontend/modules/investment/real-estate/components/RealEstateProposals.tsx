'use client';

import { useState } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import { listProposals } from '../services/realEstate.service';
import { isOpenProposal, STAGE_LABELS } from '../utils/realEstateView';

import { PropertyPanel } from './PropertyPanel';
import { useOpenProperty } from './RealEstateStock';

type StageFilter = 'abertas' | 'todas' | 'encerradas';

const load = (key: string) => {
  void key;
  return listProposals();
};

/**
 * Operação › Monitoramento › Imóveis › Propostas: o funil de todos os imóveis. A linha abre o
 * imóvel, onde se avança, recusa ou se pede a venda.
 */
export function RealEstateProposals({
  canManage,
  canEditRegistry,
}: {
  canManage: boolean;
  canEditRegistry: boolean;
}) {
  const [version, setVersion] = useState(0);
  const remote = useRemote(`propostas|${version}`, load);
  const { open, set } = useOpenProperty();
  const [filter, setFilter] = useState<StageFilter>('abertas');

  if (remote?.status === 'loading') return <LoadingSkeleton variant="table" rows={6} />;
  if (remote?.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  if (remote?.status !== 'ready') return null;
  const all = remote.data;
  const opened = all.filter((p) => isOpenProposal(p.etapa, p.vencida));
  const rows =
    filter === 'abertas'
      ? opened
      : filter === 'encerradas'
        ? all.filter((p) => !opened.includes(p))
        : all;

  return (
    <div className="flex flex-col gap-4">
      <FilterChips<StageFilter>
        label="Filtrar propostas"
        value={filter}
        onChange={setFilter}
        options={[
          { id: 'abertas', label: 'Em curso', count: opened.length },
          { id: 'encerradas', label: 'Encerradas', count: all.length - opened.length },
          { id: 'todas', label: 'Todas', count: all.length },
        ]}
      />
      {rows.length === 0 ? (
        <EmptyState title="Nenhuma proposta aqui">
          As propostas se registram no imóvel, em Estoque.
        </EmptyState>
      ) : (
        <DataTable
          caption="Propostas"
          rows={rows}
          getRowKey={(row) => row.id}
          density="dense"
          onRowClick={(row) => set(row.imovel_id)}
          columns={[
            { key: 'imovel', header: 'Imóvel', render: (row) => row.imovel_nome },
            { key: 'cliente', header: 'Cliente', render: (row) => row.cliente },
            { key: 'corretor', header: 'Corretor', render: (row) => row.corretor ?? '—' },
            {
              key: 'etapa',
              header: 'Etapa',
              render: (row) => (
                <Pill tone={row.etapa === 'recusada' ? 'neutral' : 'gold'}>
                  {row.vencida ? 'Vencida' : STAGE_LABELS[row.etapa]}
                </Pill>
              ),
            },
            {
              key: 'validade',
              header: 'Validade',
              numeric: true,
              render: (row) => formatDate(row.validade),
            },
            {
              key: 'criada',
              header: 'Recebida em',
              numeric: true,
              render: (row) => formatDate(row.criada_em),
            },
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (row) => formatCurrency(row.valor),
            },
          ]}
        />
      )}
      <p className="tnum text-body-md text-ink-secondary">
        {formatNumber(rows.length)} de {formatNumber(all.length)} propostas.
      </p>
      {open ? (
        <PropertyPanel
          id={open}
          canManage={canManage}
          canEditRegistry={canEditRegistry}
          onClose={() => set(null)}
          onChanged={() => setVersion((value) => value + 1)}
        />
      ) : null}
    </div>
  );
}
