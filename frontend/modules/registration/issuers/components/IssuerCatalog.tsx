'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { parseUrlContext, toSearchParams } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatNumber } from '@/shared/utils/format';

import { getIssuerOptions, listIssuers } from '../services/issuer.service';
import {
  parseIssuerListState,
  toIssuerApiQuery,
  withIssuerListState,
  type IssuerListState,
} from '../utils/issuerQuery';

import { GroupsView } from './GroupsView';
import { IssuerDetailPanel } from './IssuerDetailPanel';
import { IssuerFormModal } from './IssuerFormModal';

/** A chave leva a versão (`query#n`): escrever muda a versão e recarrega. */
const loadList = (key: string) => listIssuers(new URLSearchParams(key.split('#')[0]));
const loadOptions = () => getIssuerOptions();

type View = 'emissores' | 'grupos';

export interface IssuerCatalogProps {
  /** Criar e editar emissor e grupo econômico (`editar_cadastro`). */
  canEdit: boolean;
}

/**
 * Cadastro › Emissores e grupos: quem deve o quê, e a que grupo pertence. Cada emissor com o
 * CNPJ, o nome, o grupo, o setor, o rating público e quantos papéis aponta; a visão Grupos
 * mostra os grupos econômicos com os emissores de cada um.
 */
export function IssuerCatalog({ canEdit }: IssuerCatalogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseIssuerListState(params);
  const view: View = params.get('visao') === 'grupos' ? 'grupos' : 'emissores';
  const context = parseUrlContext(params);
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const remote = useRemote(`${toIssuerApiQuery(state, context).toString()}#${version}`, loadList);
  const options = useRemote(`opcoes#${version}`, loadOptions);

  const go = (change: Partial<IssuerListState>, nextView?: View) => {
    const next = withIssuerListState(new URLSearchParams(params.toString()), change);
    if (nextView) {
      if (nextView === 'grupos') next.set('visao', 'grupos');
      else next.delete('visao');
    }
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const reload = () => setVersion((v) => v + 1);

  const data = remote?.status === 'ready' ? remote.data : null;
  const ready = options?.status === 'ready' ? options.data : null;
  const contextQuery = toSearchParams({
    referenceDate: context.referenceDate,
    knownAt: context.knownAt,
  }).toString();
  const open = data?.emissores.find((row) => row.id === state.openId);

  return (
    <section className="flex flex-col gap-4" aria-label="Entidades e emissores">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <FilterChips<View>
          label="Mostrar"
          value={view}
          onChange={(next) => go({}, next)}
          options={[
            { id: 'emissores', label: 'Emissores', count: data?.emissores.length ?? null },
            { id: 'grupos', label: 'Grupos econômicos', count: ready?.grupos.length ?? null },
          ]}
        />
        {canEdit && view === 'emissores' ? (
          <Button variant="primary" disabled={!ready} onClick={() => setCreating(true)}>
            Novo emissor
          </Button>
        ) : null}
      </div>

      {view === 'grupos' ? (
        <>
          {options?.status === 'loading' ? <LoadingSkeleton variant="table" rows={4} /> : null}
          {options?.status === 'error' ? (
            <ErrorState code={options.code}>{options.message}</ErrorState>
          ) : null}
          {ready ? (
            <GroupsView
              groups={ready.grupos}
              canEdit={canEdit}
              onOpenIssuer={(id) => go({ openId: id })}
              onChanged={reload}
            />
          ) : null}
        </>
      ) : (
        <>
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
              <EmptyState title="Nenhum emissor neste filtro">
                Mude a busca ou a pendência.
              </EmptyState>
            ) : (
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
                  { key: 'grupo', header: 'Grupo', render: (row) => row.grupo?.nome ?? null },
                  { key: 'setor', header: 'Setor', render: (row) => row.setor?.nome ?? null },
                  {
                    key: 'rating',
                    header: 'Rating público',
                    numeric: true,
                    render: (row) => row.rating_publico,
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
            )
          ) : null}
        </>
      )}

      <IssuerDetailPanel
        id={state.openId}
        contextQuery={contextQuery}
        fallbackTitle={open?.nome ?? formatCnpj(open?.cnpj) ?? undefined}
        canEdit={canEdit}
        options={ready}
        onClose={() => go({ openId: null })}
        onChanged={reload}
      />
      {creating && ready ? (
        <IssuerFormModal
          options={ready}
          onClose={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false);
            reload();
            go({ openId: id, issue: 'todos' });
          }}
        />
      ) : null}
    </section>
  );
}
