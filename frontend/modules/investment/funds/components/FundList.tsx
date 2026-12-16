'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { ContextDateControl } from '@/shared/components/ui/ContextDateControl';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FieldAction } from '@/shared/components/ui/Field';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { entityHref } from '@/shared/config/navigation';
import { parseUrlContext, withContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { FundOverview } from '../schemas/funds.schemas';
import { listFunds } from '../services/funds.service';
import { GAP_LABELS, isLate } from '../utils/fundView';

const loadList = (key: string) => listFunds(new URLSearchParams(key));

/** A carteira mais atrasada das subclasses vivas: é ela que diz se o fundo está em dia. */
function oldest(fund: FundOverview) {
  return fund.classes
    .filter((c) => !c.encerrada && c.ultima_carteira)
    .sort((a, b) => (b.dias_desde ?? 0) - (a.dias_desde ?? 0))[0];
}

/**
 * Gestão › Fundos: como está cada fundo no dia (PL e data da última carteira, em vermelho
 * quando atrasada). A linha abre a página do fundo.
 */
export function FundList() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const search = (params.get('busca') ?? '').trim().slice(0, 120);

  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  if (search) query.set('busca', search);
  const remote = useRemote(query.toString(), loadList);

  const setSearch = (value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value.trim()) next.set('busca', value.trim());
    else next.delete('busca');
    router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname, {
      scroll: false,
    });
  };

  const funds = remote?.status === 'ready' ? remote.data : null;

  return (
    <section className="flex flex-col gap-4" aria-label="Fundos">
      {/* A data fica na linha da busca, na altura do campo. */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SearchBox
          key={search}
          initial={search}
          onSubmit={setSearch}
          hint="Nome ou CNPJ"
          placeholder="Ex.: DAMA, 53.866.872"
        />
        <FieldAction>
          <ContextDateControl />
        </FieldAction>
      </div>
      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {funds ? (
        funds.length === 0 ? (
          <EmptyState title="Nenhum fundo nesta busca">Mude a busca.</EmptyState>
        ) : (
          <>
            <DataTable
              caption="Fundos"
              rows={funds}
              getRowKey={(row) => row.id}
              onRowClick={(row) =>
                router.push(withContext(entityHref({ entityType: 'fundo', id: row.id }), context))
              }
              columns={[
                {
                  key: 'fundo',
                  header: 'Fundo',
                  render: (row) => row.nome.toLocaleUpperCase('pt-BR'),
                },
                {
                  key: 'cnpj',
                  header: 'CNPJ',
                  render: (row) => <span className="tnum">{formatCnpj(row.cnpj)}</span>,
                },
                {
                  key: 'gestora',
                  header: 'Gestora',
                  render: (row) => row.gestora ?? '—',
                },
                {
                  key: 'pl',
                  header: 'PL',
                  numeric: true,
                  render: (row) =>
                    row.pl === null ? (
                      <span className="text-caption text-ink-mute">
                        {row.pl_ausente ? GAP_LABELS[row.pl_ausente] : '—'}
                      </span>
                    ) : (
                      formatCurrency(row.pl)
                    ),
                },
                {
                  key: 'data',
                  header: 'Última carteira',
                  numeric: true,
                  render: (row) => {
                    const late = oldest(row);
                    if (!late?.ultima_carteira) return '—';
                    return (
                      <span className={isLate(late.dias_desde) ? 'text-overdue' : undefined}>
                        {formatDate(late.ultima_carteira.data)}
                      </span>
                    );
                  },
                },
                {
                  key: 'classes',
                  header: 'Subclasses',
                  numeric: true,
                  render: (row) => formatNumber(row.classes.filter((c) => !c.encerrada).length),
                },
              ]}
            />
            <p className="tnum text-body-md text-ink-secondary">
              {formatNumber(funds.length)} fundos
            </p>
          </>
        )
      ) : null}
    </section>
  );
}
