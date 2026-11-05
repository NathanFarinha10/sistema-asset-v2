'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { DataTable } from '@/shared/components/ui/DataTable';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { entityHref } from '@/shared/config/navigation';
import { parseUrlContext, withContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { FundOverview } from '../schemas/funds.schemas';
import { listFunds } from '../services/funds.service';
import { fundStatus, GAP_LABELS, isLate, SOURCE_LABELS } from '../utils/fundView';

const loadList = (key: string) => listFunds(new URLSearchParams(key));

/** A carteira mais atrasada das classes vivas: é ela que diz se o fundo está em dia. */
function oldest(fund: FundOverview) {
  return fund.classes
    .filter((c) => !c.encerrada && c.ultima_carteira)
    .sort((a, b) => (b.dias_desde ?? 0) - (a.dias_desde ?? 0))[0];
}

/**
 * Operação › Fundos: como está cada fundo no dia (PL, data e fonte da última carteira, se está
 * atrasado, se o livro está aberto). A linha abre a página do fundo.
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
      <SearchBox
        key={search}
        initial={search}
        onSubmit={setSearch}
        hint="Nome ou CNPJ"
        placeholder="Ex.: DAMA, 53.866.872"
      />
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
                  render: (row) => (
                    <span className="flex flex-col">
                      <span>{row.nome}</span>
                      <span className="tnum text-caption text-ink-mute">
                        {formatCnpj(row.cnpj)}
                        {row.gestora ? ` · ${row.gestora}` : ''}
                      </span>
                    </span>
                  ),
                },
                {
                  key: 'pl',
                  header: 'PL',
                  numeric: true,
                  render: (row) => {
                    const status = fundStatus(row);
                    return row.pl === null ? (
                      <span className="text-caption text-ink-mute">
                        {row.pl_ausente ? GAP_LABELS[row.pl_ausente] : '—'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        {formatCurrency(row.pl)}
                        {status ? <StatusSeal status={status} compact /> : null}
                      </span>
                    );
                  },
                },
                {
                  key: 'data',
                  header: 'Última carteira',
                  numeric: true,
                  render: (row) => {
                    const late = oldest(row);
                    if (!late?.ultima_carteira) return '—';
                    return (
                      <span className="flex flex-col items-end">
                        <span className={isLate(late.dias_desde) ? 'text-overdue' : undefined}>
                          {formatDate(late.ultima_carteira.data)}
                        </span>
                        <span className="text-caption text-ink-mute">
                          {SOURCE_LABELS[late.ultima_carteira.fonte] ?? late.ultima_carteira.fonte}
                          {late.dias_desde ? ` · ${formatNumber(late.dias_desde)} dias` : ''}
                        </span>
                      </span>
                    );
                  },
                },
                {
                  key: 'classes',
                  header: 'Classes',
                  numeric: true,
                  render: (row) => formatNumber(row.classes.filter((c) => !c.encerrada).length),
                },
                {
                  key: 'livro',
                  header: 'Livro',
                  render: (row) =>
                    row.classes.some((c) => c.livro)
                      ? `Aberto em ${formatDate(row.classes.find((c) => c.livro)?.livro?.corte)}`
                      : '—',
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
