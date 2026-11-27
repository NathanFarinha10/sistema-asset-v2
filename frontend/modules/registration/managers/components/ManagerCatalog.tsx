'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatNumber } from '@/shared/utils/format';

import { listManagers } from '../services/manager.service';
import { CATEGORY_LABELS, ISSUE_LABELS, STATUS_LABELS, label } from '../utils/managerLabels';
import {
  parseManagerListState,
  toManagerApiQuery,
  withManagerListState,
  type ManagerListState,
} from '../utils/managerQuery';

import { ManagerDetailPanel } from './ManagerDetailPanel';

/** A chave leva a versão (`query#n`): escrever muda a versão e recarrega. */
const loadList = (key: string) => listManagers(new URLSearchParams(key.split('#')[0]));

export interface ManagerCatalogProps {
  /** Editar a ficha, os responsáveis e os documentos (`editar_cadastro`). */
  canEdit: boolean;
}

/**
 * Cadastro › Gestoras: as gestoras dos fundos internos do grupo, com o que a CVM e a ANBIMA
 * pedem em cada ficha (código, categoria, responsáveis e documentos) e o que ainda falta. A
 * gestora nasce e se renomeia em Gestão › Organização; aqui vive o cadastro dela.
 */
export function ManagerCatalog({ canEdit }: ManagerCatalogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseManagerListState(params);
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${toManagerApiQuery(state).toString()}#${version}`, loadList);

  const go = (change: Partial<ManagerListState>) => {
    const next = withManagerListState(new URLSearchParams(params.toString()), change);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const reload = () => setVersion((v) => v + 1);

  const data = remote?.status === 'ready' ? remote.data : null;
  const open = data?.gestoras.find((row) => row.id === state.openId);
  const filtered = state.search !== '' || state.status !== 'todas' || state.issue !== 'todos';
  const counts = data?.contagem_pendencias ?? {};

  return (
    <section className="flex flex-col gap-4" aria-label="Gestoras">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SearchBox
          key={state.search}
          initial={state.search}
          onSubmit={(search) => go({ search })}
          hint="Nome, razão social, CNPJ ou código CVM"
          placeholder="Ex.: HIGH, 45.036.300"
        />
        <p className="text-caption text-ink-mute">
          Para criar ou renomear uma gestora, use{' '}
          <Link
            href="/gestao/organizacao"
            className="text-primary underline-offset-2 hover:underline"
          >
            Gestão › Organização
          </Link>
          .
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <FilterChips<ManagerListState['status']>
          label="Filtrar por situação"
          value={state.status}
          onChange={(status) => go({ status })}
          options={[
            { id: 'todas', label: 'Todas' },
            { id: 'ativa', label: STATUS_LABELS.ativa },
            { id: 'suspensa', label: STATUS_LABELS.suspensa },
            { id: 'encerrada', label: STATUS_LABELS.encerrada },
          ]}
        />
        <FilterChips<ManagerListState['issue']>
          label="Filtrar por pendência"
          value={state.issue}
          onChange={(issue) => go({ issue })}
          options={[
            { id: 'todos', label: 'Todas' },
            { id: 'com_pendencia', label: 'Com pendência', count: data?.com_pendencia ?? null },
            ...(
              [
                'sem_codigo_cvm',
                'sem_diretor_gestao',
                'sem_diretor_compliance',
                'sem_diretor_risco',
                'documento_vencido',
                'documento_a_vencer',
              ] as const
            ).map((issue) => ({
              id: issue,
              label: ISSUE_LABELS[issue],
              count: data ? (counts[issue] ?? 0) : null,
            })),
          ]}
        />
      </div>

      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={3} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {data ? (
        data.gestoras.length === 0 ? (
          filtered ? (
            <EmptyState title="Nenhuma gestora neste filtro">
              Mude a busca, a situação ou a pendência.
            </EmptyState>
          ) : (
            <EmptyState title="Nenhuma gestora cadastrada">
              As gestoras do grupo são criadas em Gestão › Organização e aparecem aqui.
            </EmptyState>
          )
        ) : (
          <DataTable
            caption="Gestoras do grupo"
            rows={data.gestoras}
            getRowKey={(row) => row.id}
            selectedKey={state.openId ?? undefined}
            onRowClick={(row) => go({ openId: row.id })}
            columns={[
              {
                key: 'nome',
                header: 'Gestora',
                render: (row) => (
                  <span className="flex flex-col py-1">
                    <span>{row.nome}</span>
                    {row.razao_social ? (
                      <span className="text-caption text-ink-mute">{row.razao_social}</span>
                    ) : null}
                  </span>
                ),
              },
              {
                key: 'cnpj',
                header: 'CNPJ',
                numeric: true,
                render: (row) => formatCnpj(row.cnpj),
              },
              {
                key: 'categoria',
                header: 'Categoria na CVM',
                render: (row) =>
                  row.categoria_cvm ? label(CATEGORY_LABELS, row.categoria_cvm) : null,
              },
              {
                key: 'cvm',
                header: 'Código CVM',
                numeric: true,
                render: (row) => row.codigo_cvm,
              },
              {
                key: 'diretor',
                header: 'Diretor de gestão',
                render: (row) => row.diretor_gestao,
              },
              {
                key: 'fundos',
                header: 'Fundos',
                numeric: true,
                render: (row) => (
                  <span>
                    {formatNumber(row.fundos)}
                    <span className="text-ink-mute"> · {formatNumber(row.classes_ativas)} cl.</span>
                  </span>
                ),
              },
              {
                key: 'situacao',
                header: 'Situação',
                render: (row) => label(STATUS_LABELS, row.situacao),
              },
              {
                key: 'pendencias',
                header: 'Pendências',
                render: (row) => (
                  <PendencyTags labels={row.pendencias.map((code) => label(ISSUE_LABELS, code))} />
                ),
              },
            ]}
          />
        )
      ) : null}

      <ManagerDetailPanel
        id={state.openId}
        fallbackTitle={open?.nome}
        canEdit={canEdit}
        tab={state.tab}
        tabHref={(tab) => {
          const next = withManagerListState(new URLSearchParams(params.toString()), { tab });
          const query = next.toString();
          return query ? `${pathname}?${query}` : pathname;
        }}
        onClose={() => go({ openId: null })}
        onChanged={reload}
      />
    </section>
  );
}
