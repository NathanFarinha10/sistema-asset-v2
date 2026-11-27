'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatNumber } from '@/shared/utils/format';

import { listManagers } from '../services/manager.service';
import { CATEGORY_LABELS, ISSUE_LABELS, STATUS_LABELS, label } from '../utils/managerLabels';
import {
  parseManagerListState,
  withManagerListState,
  type ManagerListState,
} from '../utils/managerQuery';

import { ManagerDetailPanel } from './ManagerDetailPanel';

/** A chave é a versão: escrever muda a versão e recarrega. São poucas gestoras: a lista vem inteira. */
const loadList = () => listManagers(new URLSearchParams());

export interface ManagerCatalogProps {
  /** Editar a ficha, os responsáveis e os documentos (`editar_cadastro`). */
  canEdit: boolean;
}

/**
 * Cadastro › Gestoras: as gestoras dos fundos internos do grupo, com o que a CVM e a ANBIMA
 * pedem em cada ficha (código, categoria, responsáveis e documentos) e o que ainda falta. São
 * sempre poucas: a lista não tem busca nem filtro (pedido de 27/11/2026). A gestora nasce e se
 * renomeia em Gestão › Organização; aqui vive o cadastro dela.
 */
export function ManagerCatalog({ canEdit }: ManagerCatalogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = parseManagerListState(params);
  const [version, setVersion] = useState(0);
  const remote = useRemote(`lista#${version}`, loadList);

  const go = (change: Partial<ManagerListState>) => {
    const next = withManagerListState(new URLSearchParams(params.toString()), change);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const reload = () => setVersion((v) => v + 1);

  const data = remote?.status === 'ready' ? remote.data : null;
  const open = data?.gestoras.find((row) => row.id === state.openId);

  return (
    <section className="flex flex-col gap-4" aria-label="Gestoras">
      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={3} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {data ? (
        data.gestoras.length === 0 ? (
          <EmptyState title="Nenhuma gestora cadastrada">
            As gestoras do grupo são criadas em Gestão › Organização e aparecem aqui.
          </EmptyState>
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
