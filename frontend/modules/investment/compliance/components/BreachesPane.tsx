'use client';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import type { Breach } from '../schemas/compliance.schemas';
import { listBreaches } from '../services/compliance.service';
import {
  BREACH_FILTER_LABELS,
  BREACH_FILTERS,
  baseLabel,
  buildBreachesQuery,
  formatLimit,
  formatPct,
  sortBreaches,
  type BreachFilter,
} from '../utils/compliance';

import { ToneBadge } from './ToneBadge';

/** A chave leva a consulta e a versão: `<consulta>#<n>`. */
const loadBreaches = (key: string) => listBreaches(new URLSearchParams(key.split('#')[0]));

export interface BreachesPaneProps {
  filter: BreachFilter;
  selectedId: string;
  version: number;
  seal: DataStatus;
  go: (change: Record<string, string | null>) => void;
}

/** Os rompimentos gravados: quem está (ou esteve) fora de uma regra. */
export function BreachesPane({ filter, selectedId, version, seal, go }: BreachesPaneProps) {
  const query = buildBreachesQuery(filter);
  const remote = useRemote(`${query.toString()}#${version}`, loadBreaches);
  const isOpenFilter = filter === 'aberto';
  const emptyTitle = isOpenFilter ? 'Nenhum rompimento aberto' : 'Nenhum rompimento neste filtro';
  const emptyHint = isOpenFilter
    ? 'Nenhuma base está fora de uma regra na última avaliação.'
    : 'Mude o filtro de situação para ver os outros.';

  return (
    <div className="flex flex-col gap-4">
      <FilterChips<BreachFilter>
        label="Situação do rompimento"
        value={filter}
        onChange={(next) => go({ situacao: next === 'aberto' ? null : next, rompimento: null })}
        options={BREACH_FILTERS.map((id) => ({ id, label: BREACH_FILTER_LABELS[id] }))}
      />

      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {remote?.status === 'ready' ? (
        remote.data.length === 0 ? (
          <EmptyState title={emptyTitle}>{emptyHint}</EmptyState>
        ) : (
          <DataTable<Breach>
            caption="Rompimentos de regras de enquadramento"
            rows={sortBreaches(remote.data)}
            getRowKey={(row) => row.id}
            selectedKey={selectedId}
            onRowClick={(row) => go({ rompimento: row.id })}
            columns={[
              {
                key: 'base',
                header: 'Fundo › classe',
                render: (row) => baseLabel(row.fundo, row.classe),
              },
              { key: 'regra', header: 'Regra', render: (row) => row.regra },
              { key: 'fonte', header: 'Fonte', render: (row) => row.fonte_nome },
              {
                key: 'limite',
                header: 'Limite',
                numeric: true,
                render: (row) => formatLimit(row.direcao, row.limite),
              },
              {
                key: 'valor',
                header: 'Valor',
                numeric: true,
                render: (row) => (
                  <span className="inline-flex items-center gap-2">
                    {formatPct(row.valor)}
                    <StatusSeal status={seal} compact />
                  </span>
                ),
              },
              {
                key: 'desde',
                header: 'Fora desde',
                numeric: true,
                render: (row) => formatDate(row.desde),
              },
              {
                key: 'ate',
                header: 'Última vez',
                numeric: true,
                render: (row) => formatDate(row.ate),
              },
              {
                key: 'situacao',
                header: 'Situação',
                render: (row) => (
                  <span className="flex flex-wrap items-center gap-2">
                    {row.situacao_nome}
                    {row.pedido_de_excecao_id ? (
                      <Pill tone="gold">aguardando aprovação</Pill>
                    ) : null}
                  </span>
                ),
              },
              {
                key: 'severidade',
                header: 'Severidade',
                render: (row) => (
                  <ToneBadge tone={row.severidade === 'bloqueante' ? 'blocking' : 'alert'}>
                    {row.severidade}
                  </ToneBadge>
                ),
              },
            ]}
          />
        )
      ) : null}
    </div>
  );
}
