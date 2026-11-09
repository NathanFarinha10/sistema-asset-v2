'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import { listOperations } from '../services/trading.service';
import { STATUS_FILTERS, type StatusFilter } from '../utils/tradingView';

const load = (key: string) => listOperations(key);

/**
 * Operação › Trading › Esteira: onde está cada operação, com quem e até quando. A linha abre
 * a operação.
 */
export function PipelineBoard() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get('situacao');
  const filter: StatusFilter = STATUS_FILTERS.some((f) => f.id === raw)
    ? (raw as StatusFilter)
    : 'em_andamento';
  const query = filter === 'todas' ? '' : new URLSearchParams({ situacao: filter }).toString();
  const remote = useRemote(query, load);

  const setFilter = (id: StatusFilter) => {
    const next = new URLSearchParams(params.toString());
    next.set('situacao', id);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  const rows = remote?.status === 'ready' ? remote.data.operacoes : null;

  return (
    <section className="flex flex-col gap-4" aria-label="Esteira de operações">
      <FilterChips
        label="Situação"
        options={STATUS_FILTERS.map((f) => ({ id: f.id, label: f.label }))}
        value={filter}
        onChange={setFilter}
      />
      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {rows ? (
        rows.length === 0 ? (
          <EmptyState title="Nenhuma operação nesta situação">
            Abra uma operação em Nova operação.
          </EmptyState>
        ) : (
          <DataTable
            caption="Operações"
            rows={rows}
            getRowKey={(row) => row.id}
            onRowClick={(row) => router.push(`/operacao/trading/operacoes/${row.id}`)}
            columns={[
              {
                key: 'operacao',
                header: 'Operação',
                render: (row) => (
                  <span className="flex flex-col">
                    <span>
                      {row.lado_nome} {row.ativo}
                    </span>
                    <span className="text-caption text-ink-mute">
                      {row.fundo_nome}
                      {row.credito_privado ? ' · crédito privado' : ''}
                    </span>
                  </span>
                ),
              },
              {
                key: 'valor',
                header: 'Valor',
                numeric: true,
                render: (row) => (
                  <span className="flex flex-col items-end">
                    <span>{formatCurrency(row.valor)}</span>
                    <span className="text-caption text-ink-mute">
                      {row.alcada.pct_pl === null
                        ? 'sem PL'
                        : `${formatNumber(row.alcada.pct_pl, 2)}% do PL`}
                      {row.alcada.exige_comite ? ' · comitê' : ''}
                    </span>
                  </span>
                ),
              },
              {
                key: 'etapa',
                header: 'Etapa',
                render: (row) => (
                  <span className="flex flex-col">
                    <span>
                      {row.situacao === 'em_andamento'
                        ? (row.etapa_atual_nome ?? row.situacao_nome)
                        : row.situacao_nome}
                    </span>
                    {row.ressalvas.length > 0 ? (
                      <span className="text-caption text-ink-mute">
                        {formatNumber(row.ressalvas.length)} ressalva(s)
                      </span>
                    ) : null}
                  </span>
                ),
              },
              {
                key: 'com',
                header: 'Com quem',
                render: (row) =>
                  row.atividade ? (
                    <span className="flex flex-col">
                      <span>{row.atividade.responsavel?.nome ?? 'Na fila'}</span>
                      <span className="text-caption text-ink-mute">{row.atividade.area_nome}</span>
                    </span>
                  ) : (
                    '—'
                  ),
              },
              {
                key: 'prazo',
                header: 'Prazo',
                numeric: true,
                render: (row) =>
                  row.atividade?.prazo ? (
                    <span className={row.atividade.atrasada ? 'text-overdue' : undefined}>
                      {formatDate(row.atividade.prazo)}
                    </span>
                  ) : (
                    '—'
                  ),
              },
              {
                key: 'aberta',
                header: 'Aberta em',
                numeric: true,
                render: (row) => formatDate(row.solicitada_em.slice(0, 10)),
              },
            ]}
          />
        )
      ) : null}
    </section>
  );
}
