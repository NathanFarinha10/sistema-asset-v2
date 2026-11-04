'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { parseUrlContext, toSearchParams } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatNumber } from '@/shared/utils/format';

import { listIssuers } from '../services/issuer.service';
import {
  parseIssuerListState,
  toIssuerApiQuery,
  withIssuerListState,
  type IssuerListState,
} from '../utils/issuerQuery';

import { IssuerDetailPanel } from './IssuerDetailPanel';

const loadList = (key: string) => listIssuers(new URLSearchParams(key));

/**
 * Cadastro › Emissores e grupos: quem deve o quê. Cada emissor com o CNPJ, o nome (quando já
 * se sabe) e quantos papéis aponta; a linha abre o emissor com a lista dos papéis.
 */
export function IssuerCatalog() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseIssuerListState(params);
  const context = parseUrlContext(params);
  const remote = useRemote(toIssuerApiQuery(state, context).toString(), loadList);

  const go = (change: Partial<IssuerListState>) => {
    const query = withIssuerListState(new URLSearchParams(params.toString()), change).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const data = remote?.status === 'ready' ? remote.data : null;
  const contextQuery = toSearchParams({
    referenceDate: context.referenceDate,
    knownAt: context.knownAt,
  }).toString();
  const open = data?.emissores.find((row) => row.id === state.openId);

  return (
    <section className="flex flex-col gap-4" aria-label="Emissores">
      <SearchBox
        key={state.search}
        initial={state.search}
        onSubmit={(search) => go({ search })}
        hint="Nome ou CNPJ, com ou sem pontuação"
        placeholder="Ex.: 32.402.502/0001-35"
      />
      <FilterChips<IssuerListState['issue']>
        label="Filtrar por pendência"
        value={state.issue}
        onChange={(issue) => go({ issue })}
        options={[
          { id: 'todos', label: 'Todos' },
          { id: 'sem_nome', label: 'Sem nome', count: data?.pendencias.sem_nome ?? null },
        ]}
      />

      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {data ? (
        data.emissores.length === 0 ? (
          <EmptyState title="Nenhum emissor neste filtro">Mude a busca ou a pendência.</EmptyState>
        ) : (
          <>
            <DataTable
              caption="Emissores do cadastro"
              rows={data.emissores}
              getRowKey={(row) => row.id}
              selectedKey={state.openId ?? undefined}
              onRowClick={(row) => go({ openId: row.id })}
              columns={[
                {
                  key: 'nome',
                  header: 'Emissor',
                  render: (row) =>
                    row.nome ? (
                      <span className="flex items-center gap-2">
                        {row.nome}
                        {row.fundo_da_casa_id ? <Pill tone="gold">fundo da casa</Pill> : null}
                      </span>
                    ) : null,
                },
                {
                  key: 'cnpj',
                  header: 'CNPJ',
                  numeric: true,
                  render: (row) => formatCnpj(row.cnpj),
                },
                {
                  key: 'papeis',
                  header: 'Papéis',
                  numeric: true,
                  render: (row) => formatNumber(row.instrumentos),
                },
                {
                  key: 'pendencias',
                  header: 'Pendências',
                  render: (row) => <PendencyTags labels={row.pendencias.map(() => 'Sem nome')} />,
                },
              ]}
            />
            <p className="text-body-md text-ink-secondary">
              <span className="tnum">{formatNumber(data.emissores.length)}</span> emissores. Grupo
              econômico ainda não existe: o sistema anterior não tinha esse dado.
            </p>
          </>
        )
      ) : null}

      <IssuerDetailPanel
        id={state.openId}
        contextQuery={contextQuery}
        fallbackTitle={open?.nome ?? formatCnpj(open?.cnpj) ?? undefined}
        onClose={() => go({ openId: null })}
      />
    </section>
  );
}
