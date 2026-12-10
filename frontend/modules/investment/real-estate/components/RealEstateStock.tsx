'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { formatCurrency, formatDate, formatNumber, formatPercent } from '@/shared/utils/format';

import {
  filterProperties,
  registrationLabel,
  STATE_LABELS,
  type StockFilter,
} from '../utils/realEstateView';

import { useRealEstate } from './RealEstateDashboard';
import { PropertyPanel } from './PropertyPanel';

/** Abre o imóvel pela URL (`?imovel=`): o link de um pedido de aprovação cai aqui. */
export function useOpenProperty() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const open = params.get('imovel');
  const set = (id: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (id) next.set('imovel', id);
    else next.delete('imovel');
    next.delete('aba');
    router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname, {
      scroll: false,
    });
  };
  return { open, set };
}

/**
 * Operação › Monitoramento › Imóveis › Estoque: os imóveis, um por linha, com o valor que a
 * carteira conta e o estado comercial dos fatos. A linha abre o imóvel, onde se edita o que não é
 * cadastro.
 */
export function RealEstateStock({
  canManage,
  canEditRegistry,
}: {
  canManage: boolean;
  canEditRegistry: boolean;
}) {
  const [version, setVersion] = useState(0);
  const remote = useRealEstate(version);
  const { open, set } = useOpenProperty();
  const [filter, setFilter] = useState<StockFilter>('todos');
  const [search, setSearch] = useState('');

  if (remote?.status === 'loading') return <LoadingSkeleton variant="table" rows={8} />;
  if (remote?.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  if (remote?.status !== 'ready') return null;
  const { resumo, imoveis } = remote.data;
  const rows = filterProperties(imoveis, filter, search);
  const count = (key: string) => resumo.por_estado[key] ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <SearchBox
        key={search}
        initial={search}
        onSubmit={setSearch}
        hint="Nome, empreendimento, matrícula ou fundo"
        placeholder="Ex.: Bella Aurora, 29.520"
      />
      <FilterChips<StockFilter>
        label="Filtrar por estado"
        value={filter}
        onChange={setFilter}
        options={[
          { id: 'todos', label: 'Todos', count: resumo.imoveis },
          { id: 'disponivel', label: STATE_LABELS.disponivel, count: count('disponivel') },
          { id: 'em_negociacao', label: STATE_LABELS.em_negociacao, count: count('em_negociacao') },
          { id: 'vendido', label: STATE_LABELS.vendido, count: count('vendido') },
          { id: 'bloqueado', label: STATE_LABELS.bloqueado, count: count('bloqueado') },
          {
            id: 'fora_da_carteira',
            label: STATE_LABELS.fora_da_carteira,
            count: count('fora_da_carteira'),
          },
        ]}
      />
      {rows.length === 0 ? (
        <EmptyState title="Nenhum imóvel nesta busca">Mude a busca ou o estado.</EmptyState>
      ) : (
        <DataTable
          caption="Imóveis"
          rows={rows}
          getRowKey={(row) => row.id}
          density="dense"
          selectedKey={open ?? undefined}
          onRowClick={(row) => set(row.id)}
          columns={[
            { key: 'nome', header: 'Imóvel', render: (row) => row.nome },
            {
              key: 'empreendimento',
              header: 'Empreendimento',
              render: (row) => [row.empreendimento, row.torre].filter(Boolean).join(' · ') || '—',
            },
            {
              key: 'matricula',
              header: 'Matrícula',
              render: (row) => <span className="tnum">{registrationLabel(row.matricula)}</span>,
            },
            { key: 'fundo', header: 'Fundo', render: (row) => row.fundo_nome ?? '—' },
            {
              key: 'estado',
              header: 'Estado',
              render: (row) => (
                <span className="inline-flex items-center gap-1.5">
                  <Pill tone={row.estado === 'disponivel' ? 'neutral' : 'gold'}>
                    {STATE_LABELS[row.estado]}
                  </Pill>
                  {row.propostas_abertas > 0 ? (
                    <span className="tnum text-caption text-ink-mute">
                      {formatNumber(row.propostas_abertas)}{' '}
                      {row.propostas_abertas === 1 ? 'proposta' : 'propostas'}
                    </span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'ultima',
              header: 'Última carteira',
              numeric: true,
              render: (row) => formatDate(row.ultima_carteira),
            },
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (row) => (row.valor_atual === null ? '—' : formatCurrency(row.valor_atual)),
            },
            {
              key: 'variacao',
              header: 'Variação',
              numeric: true,
              render: (row) =>
                row.variacao_pct === null ? (
                  '—'
                ) : (
                  <span className="flex flex-col items-end">
                    <span>{formatPercent(row.variacao_pct, 1, true)}</span>
                    <span className="text-caption text-ink-mute">
                      {formatCurrency(row.variacao)}
                    </span>
                  </span>
                ),
            },
          ]}
        />
      )}
      <p className="tnum text-body-md text-ink-secondary">
        {formatNumber(rows.length)} de {formatNumber(resumo.imoveis)} imóveis.{' '}
        <Link
          href="/cadastro/instrumentos?categoria=imovel"
          className="text-primary underline-offset-2 hover:underline"
        >
          Cadastro dos imóveis
        </Link>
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
